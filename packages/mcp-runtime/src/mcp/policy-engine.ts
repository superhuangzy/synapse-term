import type { CommandRisk } from '@synapse-term/domain';

import type { RiskReason } from './risk-reasons.js';

export interface PolicyDecision {
  level: CommandRisk;
  risk: CommandRisk;
  confidence: 'high' | 'medium' | 'low';
  reasons: readonly RiskReason[];
  requiresConfirmation: boolean;
}

export interface PolicyHints {
  terminalType?: string | undefined;
}

interface ClassificationContext {
  reasons: RiskReason[];
  /** 参数级写操作即使归为 `mutating`，也不能被 `managed` 当作低危写自动放行。 */
  requiresConfirmation: boolean;
}

const POSIX_READ_ONLY = new Set([
  '[',
  'cat',
  'cut',
  'date',
  'df',
  'diff',
  'du',
  'echo',
  'false',
  'free',
  'grep',
  'head',
  'hostname',
  'id',
  'ls',
  'printf',
  'ps',
  'pwd',
  'rg',
  'sort',
  'stat',
  'tail',
  'test',
  'true',
  'uname',
  'vm_stat',
  'whoami',
]);

const POSIX_MUTATING = new Set(['chmod', 'chown', 'cp', 'mkdir', 'mv', 'touch']);

/** 包管理器的查询类子命令不写盘、不执行项目脚本，可保持只读结论。 */
const PACKAGE_QUERY_SUBCOMMANDS = new Set([
  'info',
  'list',
  'ls',
  'outdated',
  'show',
  'view',
  'why',
]);

/** `env` 自身中需要消费后续参数的选项；`-S` 无法静态展开，交给保守降级。 */
const ENV_OPTIONS_WITH_VALUE = new Set(['-C', '--chdir', '-u', '--unset']);

const MAX_ENV_WRAPPER_DEPTH = 8;

const POWERSHELL_READ_ONLY = new Set([
  'convertfrom-json',
  'convertto-json',
  'get-childitem',
  'get-content',
  'get-location',
  'get-process',
  'out-string',
  'select-object',
  'sort-object',
  'where-object',
  'write-output',
]);

const POWERSHELL_MUTATING = new Set([
  'copy-item',
  'move-item',
  'new-item',
  'set-content',
  'set-location',
]);

const POSIX_CONTROL_KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'fi']);

function higherRisk(left: CommandRisk, right: CommandRisk): CommandRisk {
  const order: CommandRisk[] = ['read_only', 'unknown', 'mutating', 'privileged', 'destructive'];
  return order.indexOf(right) > order.indexOf(left) ? right : left;
}

export class PolicyEngine {
  classify(command: string, hints: PolicyHints = {}): Promise<PolicyDecision> {
    if (command.trim().length === 0) {
      return Promise.resolve(decision('unknown', 'low', [{ code: 'empty-command' }]));
    }
    if (/[$(`]|\b(?:sudo|doas)\b/.test(command)) {
      const dynamic = /\$|`/.test(command);
      return Promise.resolve(
        decision(
          dynamic ? 'unknown' : 'privileged',
          'low',
          dynamic
            ? [{ code: 'command-substitution-unproven' }]
            : [{ code: 'privilege-escalation' }],
        ),
      );
    }

    const context: ClassificationContext = { reasons: [], requiresConfirmation: false };
    const reasons = context.reasons;
    let level: CommandRisk = 'read_only';
    let confidence: PolicyDecision['confidence'] = 'high';
    let hasUnknownSegment = false;
    for (const segment of splitCommandSegments(command)) {
      const classified = this.#classifySegment(segment, hints.terminalType, context);
      level = higherRisk(level, classified);
      if (classified === 'unknown') {
        hasUnknownSegment = true;
        confidence = 'low';
      } else if (
        confidence === 'high' &&
        (command.includes('|') ||
          command.includes('&&') ||
          command.includes('||') ||
          /\b(?:if|then|elif|else|fi)\b/.test(command))
      ) {
        confidence = 'medium';
      }
    }
    if (/[<>]/.test(command)) {
      level = higherRisk(level, 'mutating');
      reasons.push({ code: 'redirection-changes-filesystem' });
      confidence = 'low';
    }
    if (level === 'read_only') reasons.push({ code: 'read-only-rules-matched' });
    if (hasUnresolvedShellStructure(command)) {
      confidence = 'low';
      reasons.push({ code: 'dynamic-shell-structure' });
      level = higherRisk(level, 'unknown');
    }
    if (hasUnknownSegment && level !== 'destructive') level = 'unknown';
    return Promise.resolve(
      decision(level, confidence, unique(reasons), context.requiresConfirmation),
    );
  }

  #classifySegment(
    segment: string,
    terminalType: string | undefined,
    context: ClassificationContext,
  ): CommandRisk {
    return this.#classifyTokens(tokenize(segment), terminalType, context, 0);
  }

  /**
   * 按“基础命令 + 参数/子命令”判定一段命令。
   *
   * 只读结论仅适用于不产生写入、删除、进程控制或外部程序执行的组合；无法解析时落到
   * `unknown`，让 `managed` 档进入审批卡片而不是自动放行。
   */
  #classifyTokens(
    tokens: string[],
    terminalType: string | undefined,
    context: ClassificationContext,
    depth: number,
  ): CommandRisk {
    const reasons = context.reasons;
    const commandToken = tokens.find((token) => !POSIX_CONTROL_KEYWORDS.has(token.toLowerCase()));
    const name = commandToken?.toLowerCase();
    if (name === undefined && POSIX_CONTROL_KEYWORDS.has(tokens[0]?.toLowerCase() ?? '')) {
      return 'read_only';
    }
    if (name === undefined) return 'unknown';
    if (depth > MAX_ENV_WRAPPER_DEPTH) {
      reasons.push({ code: 'unknown-executable', subject: 'env' });
      return 'unknown';
    }
    if (/powershell|pwsh/i.test(terminalType ?? '')) {
      if (name.startsWith('remove-')) {
        reasons.push({ code: 'destructive-command', subject: name });
        return 'destructive';
      }
      if (tokens.some((token) => /[{}]/.test(token))) {
        reasons.push({ code: 'dynamic-shell-structure' });
        return 'unknown';
      }
      if (POWERSHELL_READ_ONLY.has(name)) return 'read_only';
      if (POWERSHELL_MUTATING.has(name)) {
        reasons.push({ code: 'state-changing-command', subject: name });
        return 'mutating';
      }
      reasons.push({ code: 'unknown-powershell-executable', subject: name });
      return 'unknown';
    }

    const hasOption = (pattern: RegExp) =>
      tokens.some((token) => pattern.test(stripSimpleShellQuotes(token)));
    if (
      (name === 'sort' && hasOption(/^--compress-program(?:=|$)/)) ||
      (name === 'rg' && hasOption(/^--pre(?:=|$)/)) ||
      (name === 'git' && hasOption(/^--(?:ext-diff|textconv|exec-path)(?:=|$)/))
    ) {
      reasons.push({ code: 'dynamic-shell-structure' });
      return 'unknown';
    }
    if (name === 'git' && ['status', 'log', 'diff', 'show'].includes(tokens[1] ?? '')) {
      if (hasOption(/^--output(?:=|$)/)) {
        reasons.push({ code: 'state-changing-command', subject: name });
        return 'mutating';
      }
      return 'read_only';
    }
    if (name === 'systemctl' && ['status', 'is-active', 'show'].includes(tokens[1] ?? '')) {
      return 'read_only';
    }
    if (name === 'sysctl') {
      if (hasSysctlWriteOption(tokens)) {
        reasons.push({ code: 'sysctl-kernel-state' });
        return 'privileged';
      }
      return 'read_only';
    }
    if (name === 'sort' && hasSortOutputOption(tokens)) {
      reasons.push({ code: 'sort-output-file' });
      return 'mutating';
    }
    if (name === 'find') {
      const options = tokens.slice(1).map((token) => stripSimpleShellQuotes(token).toLowerCase());
      if (
        options.some(
          (option) =>
            option === '-delete' ||
            option.startsWith('-exec') ||
            option === '-ok' ||
            option === '-okdir',
        )
      ) {
        reasons.push({ code: 'destructive-command', subject: 'find' });
        return 'destructive';
      }
      if (options.some((option) => option.startsWith('-fprint') || option === '-fls')) {
        reasons.push({ code: 'state-changing-command', subject: 'find' });
        return 'mutating';
      }
      return 'read_only';
    }
    if (name === 'sed') {
      if (tokens.slice(1).some(hasSedInPlaceOption)) {
        reasons.push({ code: 'state-changing-command', subject: 'sed' });
        // 原地改写文件不是低危写：`managed` 必须弹卡而不是自动放行。
        context.requiresConfirmation = true;
        return 'mutating';
      }
      // 只认打印行和简单替换，其他 sed 脚本无法证明为只读。
      const script = tokens
        .slice(1)
        .filter((t) => !['-n', '-e', '--quiet', '--silent'].includes(t))[0];
      if (
        !script ||
        !/^(?:(?:\d+(?:,\d+)?)?p|s\/[^/]*\/[^/]*\/[gip0-9]*)$/.test(
          stripSimpleShellQuotes(script),
        ) ||
        tokens.filter((t) => t === '-e').length > 1 ||
        hasOption(/^-(?:[a-zA-Z]*f|-[a-z])/)
      ) {
        reasons.push({ code: 'dynamic-shell-structure' });
        return 'unknown';
      }
      return 'read_only';
    }
    if (name === 'env') {
      const programIndex = findEnvProgramIndex(tokens);
      if (programIndex === undefined) {
        reasons.push({ code: 'unknown-executable', subject: 'env' });
        return 'unknown';
      }
      return this.#classifyTokens(tokens.slice(programIndex), terminalType, context, depth + 1);
    }
    if (name === 'npm' || name === 'pnpm' || name === 'yarn') {
      const subcommand = firstSubcommand(tokens);
      if (subcommand !== undefined && PACKAGE_QUERY_SUBCOMMANDS.has(subcommand)) {
        return 'read_only';
      }
      reasons.push({
        code: 'unknown-executable',
        subject: subcommand === undefined ? name : `${name} ${subcommand}`,
      });
      return 'unknown';
    }
    if (name === 'kill' || name === 'pkill' || name === 'killall' || name === 'truncate') {
      reasons.push({ code: 'destructive-command', subject: name });
      return 'destructive';
    }
    if (name === 'rm') {
      reasons.push({ code: 'irreversible-destructive-command', subject: 'rm' });
      return 'destructive';
    }
    if (['dd', 'mkfs', 'reboot', 'shutdown'].includes(name)) {
      reasons.push({ code: 'destructive-system-command', subject: name });
      return 'destructive';
    }
    if (POSIX_MUTATING.has(name)) {
      reasons.push({ code: 'state-changing-command', subject: name });
      return 'mutating';
    }
    if (POSIX_READ_ONLY.has(name)) return 'read_only';
    reasons.push({ code: 'unknown-executable', subject: name });
    return 'unknown';
  }
}

function hasSortOutputOption(tokens: string[]): boolean {
  return tokens.slice(1).some((token) => {
    const normalized = stripSimpleShellQuotes(token).toLowerCase();
    return (
      normalized === '-o' ||
      /^-[a-z]*o/.test(normalized) ||
      normalized === '--output' ||
      normalized.startsWith('--output=')
    );
  });
}

function hasSedInPlaceOption(token: string): boolean {
  const normalized = stripSimpleShellQuotes(token).toLowerCase();
  return (
    normalized === '--in-place' ||
    normalized.startsWith('--in-place=') ||
    normalized.startsWith('-i') ||
    /^-[a-z]*i[a-z]*$/i.test(normalized)
  );
}

/**
 * 跳过 `env` 自身选项与 `NAME=value` 赋值，返回被包裹程序在 tokens 中的下标。
 * 无法静态解析（`-S`、没有剩余 token）时返回 undefined，由调用方降级为 `unknown`。
 */
function findEnvProgramIndex(tokens: string[]): number | undefined {
  let index = 1;
  while (index < tokens.length) {
    const token = stripSimpleShellQuotes(tokens[index]!);
    if (token === '--') {
      index += 1;
      break;
    }
    if (token === '-S' || token.startsWith('-S') || token.startsWith('--split-string')) {
      return undefined;
    }
    if (ENV_OPTIONS_WITH_VALUE.has(token)) {
      index += 2;
      continue;
    }
    if (token.startsWith('--unset=') || token.startsWith('--chdir=')) {
      index += 1;
      continue;
    }
    if (token.startsWith('-')) {
      index += 1;
      continue;
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) {
      index += 1;
      continue;
    }
    return index;
  }
  return index < tokens.length ? index : undefined;
}

function firstSubcommand(tokens: string[]): string | undefined {
  for (const token of tokens.slice(1)) {
    const normalized = stripSimpleShellQuotes(token).toLowerCase();
    if (normalized.length === 0 || normalized.startsWith('-')) continue;
    return normalized;
  }
  return undefined;
}

function hasSysctlWriteOption(tokens: string[]): boolean {
  return tokens.slice(1).some((token) => {
    const normalized = stripSimpleShellQuotes(token).toLowerCase();
    return (
      normalized === '-w' ||
      normalized.startsWith('-w') ||
      normalized === '--write' ||
      normalized.startsWith('--write=') ||
      normalized === '-p' ||
      normalized.startsWith('-p') ||
      normalized === '--system' ||
      normalized.startsWith('--system=') ||
      normalized.includes('=')
    );
  });
}

function stripSimpleShellQuotes(token: string): string {
  if (token.length >= 2) {
    const first = token[0];
    const last = token[token.length - 1];
    if ((first === "'" || first === '"') && first === last) {
      return token.slice(1, -1);
    }
  }
  return token;
}

function decision(
  level: CommandRisk,
  confidence: PolicyDecision['confidence'],
  reasons: readonly RiskReason[],
  requiresConfirmationOverride = false,
): PolicyDecision {
  return {
    level,
    risk: level,
    confidence,
    reasons,
    requiresConfirmation:
      requiresConfirmationOverride || !['read_only', 'mutating'].includes(level),
  };
}

function tokenize(segment: string): string[] {
  return segment.match(/'(?:[^']|'\\'')*'|"(?:[^"\\]|\\.)*"|\S+/g) ?? [];
}

function splitCommandSegments(command: string): string[] {
  const segments: string[] = [];
  let segment = '';
  let quote: "'" | '"' | undefined;
  let escaped = false;

  const pushSegment = (): void => {
    const value = segment.trim();
    if (value.length > 0) segments.push(value);
    segment = '';
  };

  for (const character of command) {
    if (escaped) {
      segment += character;
      escaped = false;
      continue;
    }
    if (quote !== undefined) {
      segment += character;
      if (character === quote) quote = undefined;
      else if (quote === '"' && character === '\\') escaped = true;
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      segment += character;
      continue;
    }
    if (character === '\\') {
      escaped = true;
      segment += character;
      continue;
    }
    if (
      character === ';' ||
      character === '|' ||
      character === '&' ||
      character === '\n' ||
      character === '\r'
    ) {
      pushSegment();
      continue;
    }
    segment += character;
  }
  pushSegment();
  return segments;
}

/** 按 code 与 subject 去重；同一 code 指名不同可执行文件时是两条不同的理由。 */
function unique(reasons: readonly RiskReason[]): RiskReason[] {
  const seen = new Set<string>();
  return reasons.filter((reason) => {
    const key = 'subject' in reason ? `${reason.code}\u0000${reason.subject}` : reason.code;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function hasUnresolvedShellStructure(command: string): boolean {
  return (
    /(^|[\s;&|])(alias|source|\.)\b/.test(command) ||
    /(^|[\s;&|])(?:eval|exec)\b/.test(command) ||
    /\b(?:function|for|while|until|case)\b/.test(command) ||
    /\$\{?\w+|\$\(/.test(command)
  );
}
