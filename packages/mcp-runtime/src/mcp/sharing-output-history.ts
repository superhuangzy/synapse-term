import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

import type { OutputCursor } from '@synapse-term/domain';
import { TerminalTextSanitizer } from '@synapse-term/terminal-service';

import { SecretRedactor, type RedactionStream } from './secret-redactor.js';

export interface SharingOutputHistoryOptions {
  sessionId: string;
  sharingId?: string | undefined;
  maxBytes?: number | undefined;
  maxPageBytes?: number | undefined;
  redactor?: SecretRedactor | undefined;
}

export interface OutputHistoryReadInput {
  afterCursor?: OutputCursor | undefined;
  tail?: boolean | undefined;
  maxBytes?: number | undefined;
}

export interface OutputHistoryPage {
  sessionId: string;
  output: string;
  redacted: boolean;
  nextCursor: OutputCursor;
  hasMore: boolean;
  historyTruncated: boolean;
  earliestCursor: OutputCursor;
}

export class OutputCursorError extends Error {
  readonly code = 'OUTPUT_CURSOR_STALE' as const;

  constructor(message = '输出游标不属于当前 Sharing。') {
    super(message);
    this.name = this.code;
  }
}

export const MAX_SHARING_OUTPUT_HISTORY_BYTES = 256 * 1024;
export const MAX_SHARING_OUTPUT_PAGE_BYTES = 64 * 1024;
const DEFAULT_MAX_BYTES = MAX_SHARING_OUTPUT_HISTORY_BYTES;
const DEFAULT_MAX_PAGE_BYTES = MAX_SHARING_OUTPUT_PAGE_BYTES;

/**
 * 当前 Sharing 的短期 PTY 输出历史。
 *
 * 调用方应只追加 SessionActor 的协议隔离输出；这里仍会做第二层终端控制字符清理和
 * 连续脱敏，确保分页读取永远不会看到原始 PTY 字节或半截凭据。
 */
export class SharingOutputHistory {
  readonly #sessionId: string;
  readonly #sharingId: string;
  readonly #cursorSecret = randomBytes(32);
  readonly #maxBytes: number;
  #maxPageBytes: number;
  readonly #redactor: RedactionStream;
  readonly #sanitizer = new TerminalTextSanitizer();
  #text = '';
  #textBytes = 0;
  #cursor = 0;
  #earliestPosition = 0;
  // 只记录保留窗口内的重绘断点。两端对应同一个文本偏移，区间内部的位置已被改写。
  #redraws: Array<{ before: number; after: number }> = [];
  #redacted = false;
  #disposed = false;

  constructor(options: SharingOutputHistoryOptions) {
    this.#sessionId = requireNonEmpty(options.sessionId, 'sessionId');
    this.#sharingId = options.sharingId ?? randomUUID();
    this.#maxBytes = Math.min(
      positiveSafeInteger(options.maxBytes ?? DEFAULT_MAX_BYTES, 'maxBytes'),
      MAX_SHARING_OUTPUT_HISTORY_BYTES,
    );
    this.#maxPageBytes = Math.min(
      positiveSafeInteger(options.maxPageBytes ?? DEFAULT_MAX_PAGE_BYTES, 'maxPageBytes'),
      MAX_SHARING_OUTPUT_PAGE_BYTES,
    );
    if (this.#maxPageBytes > this.#maxBytes) this.#maxPageBytes = this.#maxBytes;
    this.#redactor = (options.redactor ?? new SecretRedactor()).createStream();
  }

  get sessionId(): string {
    return this.#sessionId;
  }

  get sharingId(): string {
    return this.#sharingId;
  }

  get cursor(): OutputCursor {
    return this.#encodeCursor(this.#cursor);
  }

  get earliestCursor(): OutputCursor {
    return this.#encodeCursor(this.#earliestPosition);
  }

  append(data: string): void {
    if (this.#disposed || data.length === 0) return;
    const clean = this.#sanitizer.pushWithEdits(data);
    let remaining = clean.backspaces;
    while (remaining > 0 && this.#redactor.backspace()) remaining--;
    if (remaining > 0) this.#removePreviousVisibleCharacters(remaining);
    if (clean.text.length === 0) return;
    const redacted = this.#redactor.push(clean.text);
    this.#redacted ||= redacted.redacted;
    this.#appendRedacted(redacted.text);
  }

  flush(): void {
    if (this.#disposed) return;
    const clean = this.#sanitizer.flush();
    if (clean.length > 0) {
      const redacted = this.#redactor.push(clean);
      this.#redacted ||= redacted.redacted;
      this.#appendRedacted(redacted.text);
    }
    const redacted = this.#redactor.flush();
    this.#redacted ||= redacted.redacted;
    this.#appendRedacted(redacted.text);
  }

  read(input: OutputHistoryReadInput = {}): OutputHistoryPage {
    if (this.#disposed) {
      return this.#page('', this.#cursor, false, false);
    }
    if (input.tail === true && input.afterCursor !== undefined) {
      throw new RangeError('tail and afterCursor are mutually exclusive');
    }
    const maxBytes = Math.min(
      positiveSafeInteger(input.maxBytes ?? this.#maxPageBytes, 'maxBytes'),
      this.#maxPageBytes,
    );
    const earliestPosition = this.#earliestPosition;
    const requestedPosition =
      input.afterCursor === undefined ? earliestPosition : this.#decodeCursor(input.afterCursor);
    const historyTruncated =
      input.afterCursor !== undefined && requestedPosition < earliestPosition;

    if (input.tail === true) {
      const output = takeFromEnd(this.#text, maxBytes);
      ensureCharacterFits(this.#text, output);
      return this.#page(output, this.#cursor, false, false);
    }

    const offset = this.#byteOffset(Math.max(earliestPosition, requestedPosition));
    const available = sliceByBytes(this.#text, offset);
    const output = takeFromStart(available, maxBytes);
    ensureCharacterFits(available, output);
    const hasMore = output.length < available.length;
    const nextCursor = hasMore
      ? this.#positionAt(offset + Buffer.byteLength(output, 'utf8'))
      : this.#cursor;
    return this.#page(output, nextCursor, hasMore, historyTruncated);
  }

  /** 验证 finish 使用的游标属于当前 Sharing，且不早于指定输入边界。 */
  assertCursorAtOrAfter(cursor: OutputCursor, minimumCursor?: OutputCursor): void {
    const position = this.#decodeCursor(cursor);
    this.#byteOffset(position);
    if (minimumCursor === undefined) return;
    const minimumPosition = this.#decodeCursor(minimumCursor);
    if (position < minimumPosition) {
      throw new OutputCursorError('输出游标早于最近一次交互输入，请先重新观察当前 Session。');
    }
  }

  dispose(): void {
    if (this.#disposed) return;
    this.flush();
    this.#disposed = true;
    this.#text = '';
    this.#redraws = [];
    this.#earliestPosition = this.#cursor;
  }

  #byteOffset(position: number): number {
    let offset = position - this.#earliestPosition;
    for (const { before, after } of this.#redraws) {
      if (position <= before) break;
      if (position < after) {
        throw new OutputCursorError('该位置的输出已重绘，请重新观察当前 Session。');
      }
      offset -= after - before;
    }
    return offset;
  }

  #positionAt(byteOffset: number): number {
    let position = this.#earliestPosition + byteOffset;
    for (const { before, after } of this.#redraws) {
      if (position <= before) break;
      position += after - before;
    }
    return position;
  }

  #appendRedacted(data: string): void {
    if (data.length === 0) return;
    const bytes = Buffer.byteLength(data);
    this.#cursor += bytes;
    this.#textBytes += bytes;
    this.#text += data;
    const overflow = this.#textBytes - this.#maxBytes;
    if (overflow <= 0) return;
    let dropped = 0;
    let start = 0;
    for (const character of this.#text) {
      dropped += Buffer.byteLength(character);
      start += character.length;
      if (dropped >= overflow) break;
    }
    this.#text = this.#text.slice(start);
    this.#textBytes -= dropped;
    this.#earliestPosition = this.#positionAt(dropped);
    if (this.#redraws.length)
      this.#redraws = this.#redraws.filter(({ before }) => before >= this.#earliestPosition);
  }

  #removePreviousVisibleCharacters(count: number): void {
    let end = this.#text.length;
    while (count-- > 0 && end > 0) {
      const last = this.#text.charCodeAt(end - 1);
      if (last === 13 || last === 10) break;
      end--;
      if (last >= 0xdc00 && last <= 0xdfff && end > 0 && this.#text.codePointAt(end - 1)! > 0xffff)
        end--;
    }
    if (end === this.#text.length) return;
    this.#textBytes -= Buffer.byteLength(this.#text.slice(end));
    this.#text = this.#text.slice(0, end);
    const before = this.#positionAt(this.#textBytes);
    while (this.#redraws.length > 0 && this.#redraws.at(-1)!.before >= before) {
      this.#redraws.pop();
    }
    // 即使只有删除也分配新位置，防止旧尾部的游标指向新输出。
    this.#redraws.push({ before, after: ++this.#cursor });
  }

  #page(
    output: string,
    nextPosition: number,
    hasMore: boolean,
    historyTruncated: boolean,
  ): OutputHistoryPage {
    return {
      sessionId: this.#sessionId,
      output,
      redacted: this.#redacted,
      nextCursor: this.#encodeCursor(nextPosition),
      hasMore,
      historyTruncated,
      earliestCursor: this.earliestCursor,
    };
  }

  #encodeCursor(position: number): OutputCursor {
    const payload = Buffer.from(
      JSON.stringify({
        version: 1,
        sessionId: this.#sessionId,
        sharingId: this.#sharingId,
        position,
      }),
      'utf8',
    ).toString('base64url');
    const signature = createHmac('sha256', this.#cursorSecret).update(payload).digest('base64url');
    return `${payload}.${signature}`;
  }

  #decodeCursor(cursor: OutputCursor): number {
    if (typeof cursor !== 'string' || cursor.length === 0 || cursor.length > 2_048) {
      throw new OutputCursorError('输出游标格式无效，请从当前 synapse_observe 响应重新获取游标。');
    }
    const separator = cursor.indexOf('.');
    if (
      separator <= 0 ||
      separator === cursor.length - 1 ||
      cursor.indexOf('.', separator + 1) >= 0
    ) {
      throw new OutputCursorError('输出游标格式无效，请从当前 synapse_observe 响应重新获取游标。');
    }
    const payload = cursor.slice(0, separator);
    const signature = cursor.slice(separator + 1);
    const expectedSignature = createHmac('sha256', this.#cursorSecret)
      .update(payload)
      .digest('base64url');
    const givenBytes = Buffer.from(signature, 'base64url');
    const expectedBytes = Buffer.from(expectedSignature, 'base64url');
    if (givenBytes.length !== expectedBytes.length || !timingSafeEqual(givenBytes, expectedBytes)) {
      throw new OutputCursorError();
    }

    let value: unknown;
    try {
      value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as unknown;
    } catch {
      throw new OutputCursorError();
    }
    if (
      typeof value !== 'object' ||
      value === null ||
      !('version' in value) ||
      !('sessionId' in value) ||
      !('sharingId' in value) ||
      !('position' in value) ||
      value.version !== 1 ||
      value.sessionId !== this.#sessionId ||
      value.sharingId !== this.#sharingId ||
      typeof value.position !== 'number' ||
      !Number.isSafeInteger(value.position) ||
      value.position < 0 ||
      value.position > this.#cursor
    ) {
      throw new OutputCursorError();
    }
    return value.position;
  }
}

function ensureCharacterFits(available: string, output: string): void {
  if (available.length > 0 && output.length === 0) {
    throw new RangeError(
      '分页字节数不足以容纳一个完整的 UTF-8 字符，请调大 maxBytes（建议至少 4 字节）。',
    );
  }
}

function positiveSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`${name} must be positive`);
  return value;
}

function requireNonEmpty(value: string, name: string): string {
  if (value.length === 0) throw new RangeError(`${name} must not be empty`);
  return value;
}

function takeFromStart(value: string, maxBytes: number): string {
  const bytes = Buffer.from(value.slice(0, maxBytes + 1));
  let end = Math.min(maxBytes, bytes.length);
  while (end < bytes.length && (bytes[end]! & 0xc0) === 0x80) end--;
  return bytes.toString('utf8', 0, end);
}

function takeFromEnd(value: string, maxBytes: number): string {
  const bytes = Buffer.from(value.slice(-maxBytes));
  let start = Math.max(0, bytes.length - maxBytes);
  while (start < bytes.length && (bytes[start]! & 0xc0) === 0x80) start++;
  return bytes.toString('utf8', start);
}

function sliceByBytes(value: string, byteOffset: number): string {
  return byteOffset <= 0 ? value : Buffer.from(value).toString('utf8', byteOffset);
}
