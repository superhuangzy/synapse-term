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
const PEM_PARTIAL_PATTERN = /-----BEGIN [A-Z0-9 ]*-{0,4}$/;
const PREFIXES = [
  '-----BEGIN ',
  'AKIA',
  'ASIA',
  'ghp_',
  'gho_',
  'ghu_',
  'ghs_',
  'ghr_',
  'github_pat_',
  'sk-',
  'xoxb-',
  'xoxp-',
  'xoxo-',
  'xoxa-',
  'eyJ',
  'bearer',
  'authorization:',
  'api_key',
  'api-key',
  'apikey',
  'token',
  'secret',
  'password',
  'passwd',
  '--password',
  '-p',
];
const PARTIAL_PREFIXES = new Set(
  PREFIXES.flatMap((prefix) =>
    Array.from({ length: prefix.length - 1 }, (_, i) => prefix.slice(0, i + 1).toLowerCase()),
  ),
);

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
  { pattern: /\bBearer[ \t]+[A-Za-z0-9._~+/=-]{8,}/gi, replacement: '[REDACTED]' },
  {
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9._-]{10,}\.[A-Za-z0-9._-]{10,}\b/g,
    replacement: '[REDACTED]',
  },
  {
    pattern: /((?:Proxy-)?Authorization:[ \t]*Basic[ \t]+)[A-Za-z0-9+/=]{4,}/gi,
    replacement: '$1[REDACTED]',
  },
  {
    pattern:
      /(?<=^|[\s&,_?"'])(?:api[_-]?key|token|secret|password|passwd)["']?[ \t]*[:=][ \t]*(?:'[^'\r\n]*'?|"[^"\r\n]*"?|[^\s&;]+)/gi,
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
  #published = 0;
  #discardUntil: RegExp | undefined;
  readonly #redactor: SecretRedactor;

  constructor(redactor: SecretRedactor) {
    this.#redactor = redactor;
  }

  push(value: string): RedactionResult {
    if (value.length === 0) return { text: '', redacted: false };
    let combined = this.#pending + value;
    if (this.#discardUntil) {
      const end = this.#discardUntil.exec(combined);
      if (!end) {
        this.#pending = combined.slice(-128);
        return { text: '', redacted: true };
      }
      combined = combined.slice(end.index + end[0].length);
      this.#discardUntil = undefined;
    }
    const start = findOpenSecretStart(combined) ?? combined.length;
    const prefix = this.#redactor.redact(combined.slice(0, start));
    if (
      this.#published &&
      start > 0 &&
      prefix.text.startsWith(combined.slice(0, this.#published))
    ) {
      prefix.text = prefix.text.slice(this.#published);
    }
    if (start > 0) this.#published = 0;
    this.#pending = combined.slice(start);
    if (Buffer.byteLength(this.#pending) > MAX_STREAM_CARRY_BYTES) {
      this.#discardUntil = this.#pending.startsWith('-----BEGIN ') ? PEM_END_PATTERN : /(?=[\r\n])/;
      this.#pending = this.#pending.slice(-128);
      this.#published = 0;
      return { text: prefix.text + '[REDACTED]', redacted: true };
    }
    if (/^(?:password|passwd):[ \t]*$/i.test(this.#pending)) {
      prefix.text += this.#pending.slice(this.#published);
      this.#published = this.#pending.length;
    }
    return prefix;
  }

  flush(): RedactionResult {
    const result = this.#discardUntil
      ? { text: '', redacted: true }
      : this.#redactor.redact(this.#pending);
    if (!result.redacted) result.text = result.text.slice(this.#published);
    this.#discardUntil = undefined;
    this.#published = 0;
    this.#pending = '';
    return result;
  }

  backspace(): boolean {
    if (this.#discardUntil) return true;
    const previous = [...this.#pending].at(-1);
    if (previous === undefined) return false;
    this.#pending = this.#pending.slice(0, -previous.length);
    if (this.#published <= this.#pending.length) return true;
    this.#published = this.#pending.length;
    return false;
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
    /Bearer[ \t]+[A-Za-z0-9._~+/=-]*$/i,
    /eyJ[A-Za-z0-9_-]*(?:\.[A-Za-z0-9._-]*)?$/,
    /(?:Proxy-)?Authorization:[ \t]*(?:Basic[ \t]+)?[A-Za-z0-9+/=]*$/i,
    /(?:api[_-]?key|token|secret|password|passwd)["']?[ \t]*[:=][ \t]*(?:'[^'\r\n]*|"[^"\r\n]*|[^\s&;"']*)$/i,
    /(?:api[_-]?key|token|secret|password|passwd)["']?[ \t]*$/i,
    /Bearer[ \t]*$/i,
    /(?:^|[\s;|&])(?:-p|--password)(?:(?:=|[ \t]+)(?:'[^'\r\n]*|"[^"\r\n]*|[^\s;|&"']*)|"[^"\r\n]*|'[^'\r\n]*)?$/,
  ];
  let start = value.length;
  for (const candidate of candidates) {
    const match = candidate.exec(value);
    if (match) start = Math.min(start, match.index);
  }
  if (start < value.length) return start;
  for (let i = Math.max(0, value.length - 13); i < value.length; i++) {
    if (i > 0 && !/[\s&,_?"':;|=]/.test(value[i - 1]!) && value[i] !== '-') continue;
    if (PARTIAL_PREFIXES.has(value.slice(i).toLowerCase())) return i;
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
