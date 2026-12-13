export interface RedactionResult {
  text: string;
  redacted: boolean;
}

export interface RedactionStream {
  push(value: string): RedactionResult;
  flush(): RedactionResult;
  backspace(): boolean;
}

interface RedactionPattern {
  readonly pattern: RegExp;
  readonly replacement: string;
}

const PEM_BEGIN_PATTERN = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----/g;
const PEM_END_PATTERN = /-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----/;
const PEM_PARTIAL_PATTERN = /-{5}(?:B(?:E(?:G(?:I(?:N)?)?)?)?(?: [A-Z0-9]*)?)?$/;

const PATTERNS: readonly RedactionPattern[] = [
  {
    pattern:
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----/g,
    replacement: '[REDACTED]',
  },
  {
    // 未闭合的私钥块在 flush 时也必须整体打码，不能把块体留给后续输出。
    pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*$/g,
    replacement: '[REDACTED]',
  },
  { pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, replacement: '[REDACTED]' },
  { pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, replacement: '[REDACTED]' },
  { pattern: /\bgithub_pat_[A-Za-z0-9_]{8,}\b/g, replacement: '[REDACTED]' },
  { pattern: /\bsk-[A-Za-z0-9_-]{8,}\b/g, replacement: '[REDACTED]' },
  { pattern: /\bxox[bpoa]-[A-Za-z0-9-]{8,}\b/g, replacement: '[REDACTED]' },
  { pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, replacement: '[REDACTED]' },
  {
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9._-]{10,}\.[A-Za-z0-9._-]{10,}\b/g,
    replacement: '[REDACTED]',
  },
  {
    pattern: /((?:Proxy-)?Authorization:\s*Basic\s+)[A-Za-z0-9+/=]{4,}/gi,
    replacement: '$1[REDACTED]',
  },
  {
    pattern: /(?<=^|[\s&,])(?:api[_-]?key|apikey|token|secret|password|passwd)\s*[:=]\s*[^\s&;]+/gi,
    replacement: '[REDACTED]',
  },
  {
    pattern: /(^|[\s;|&])(-p)(?:'[^'\n]*'|"[^"\n]*")/g,
    replacement: '$1$2 [REDACTED]',
  },
  {
    pattern: /(^|[\s;|&])(-p)\s+(?:'[^'\n]*'|"[^"\n]*"|[^\s;|&]+)/g,
    replacement: '$1$2 [REDACTED]',
  },
  {
    pattern: /(--password)(?:=|\s+)(?:'[^'\n]*'|"[^"\n]*"|[^\s;|&]+)/g,
    replacement: '$1 [REDACTED]',
  },
];

const MAX_STREAM_CARRY_BYTES = 16 * 1024;

export class SecretRedactor {
  redact(value: string): RedactionResult {
    return redactValue(value);
  }

  createStream(): RedactionStream {
    return new StreamingRedactor(this);
  }
}

class StreamingRedactor implements RedactionStream {
  #pending = '';
  readonly #redactor: SecretRedactor;

  constructor(redactor: SecretRedactor) {
    this.#redactor = redactor;
  }

  push(value: string): RedactionResult {
    if (value.length === 0) return { text: '', redacted: false };
    const combined = `${this.#pending}${value}`;
    const openStart = findOpenSecretStart(combined);
    if (openStart === undefined) {
      this.#pending = '';
      return this.#redactor.redact(combined);
    }
    const pending = combined.slice(openStart);
    if (Buffer.byteLength(pending, 'utf8') > MAX_STREAM_CARRY_BYTES) {
      this.#pending = '';
      const prefix = this.#redactor.redact(combined.slice(0, openStart));
      return {
        text: `${prefix.text}[REDACTED]`,
        redacted: true,
      };
    }
    this.#pending = pending;
    return this.#redactor.redact(combined.slice(0, openStart));
  }

  flush(): RedactionResult {
    const pending = this.#pending;
    this.#pending = '';
    return this.#redactor.redact(pending);
  }

  backspace(): boolean {
    const previous = [...this.#pending].at(-1);
    if (previous === undefined) return false;
    this.#pending = this.#pending.slice(0, -previous.length);
    return true;
  }
}

function redactValue(value: string): RedactionResult {
  let text = value;
  let redacted = false;
  for (const { pattern, replacement } of PATTERNS) {
    const next = text.replace(pattern, replacement);
    if (next !== text) {
      redacted = true;
      text = next;
    }
  }
  return { text, redacted };
}

function findOpenSecretStart(value: string): number | undefined {
  const openPemStart = findOpenPemStart(value);
  if (openPemStart !== undefined) return openPemStart;
  const candidates = [
    /(?:AKIA|ASIA)[0-9A-Z]*$/,
    /gh[pousr]_[A-Za-z0-9]*$/,
    /github_pat_[A-Za-z0-9_]*$/,
    /sk-[A-Za-z0-9_-]*$/,
    /xox[bpoa]-[A-Za-z0-9-]*$/,
    /Bearer\s+[A-Za-z0-9._~+/=-]*$/i,
    /eyJ[A-Za-z0-9_-]*(?:\.[A-Za-z0-9._-]*){0,2}$/,
    /(?:Proxy-)?Authorization:\s*(?:Basic\s+)?[A-Za-z0-9+/=]*$/i,
    /(?:api[_-]?key|apikey|token|secret|password|passwd)\s*[:=]\s*[^\s&;]*$/i,
    /(?:api[_-]?key|apikey|token|secret|password|passwd)\s*$/i,
    /Bearer\s*$/i,
    /(?:^|[\s;|&])-p\s*$/,
    /(?:^|[\s;|&])-p['"][^'"]*$/,
    /--password(?:=|\s+)[^\s;|&]*$/,
  ];
  for (const candidate of candidates) {
    const match = candidate.exec(value);
    if (match !== null) return match.index;
  }
  return undefined;
}

/** 找到尚未闭合的 PEM 私钥块起点；已闭合的块交给整段正则处理。 */
function findOpenPemStart(value: string): number | undefined {
  let openIndex: number | undefined;
  for (const match of value.matchAll(PEM_BEGIN_PATTERN)) {
    if (!PEM_END_PATTERN.test(value.slice(match.index))) openIndex = match.index;
  }
  if (openIndex !== undefined) return openIndex;
  return PEM_PARTIAL_PATTERN.exec(value)?.index;
}
