import { describe, expect, it } from 'vitest';

import {
  MAX_SHARING_OUTPUT_HISTORY_BYTES,
  MAX_SHARING_OUTPUT_PAGE_BYTES,
  SharingOutputHistory,
} from './sharing-output-history.js';

describe('SharingOutputHistory', () => {
  it('wraps the retention window on whole UTF-8 characters across writes and redraws', () => {
    const history = new SharingOutputHistory({ sessionId: 'wrap', maxBytes: 10 });
    const original = history.cursor;
    history.append('x🚀中文');
    history.append('y');
    expect(history.read({ afterCursor: original })).toMatchObject({
      output: '中文y',
      historyTruncated: true,
    });
    history.append('\b😀');
    expect(history.read({ tail: true, maxBytes: 7 }).output).toBe('文😀');
    const page = history.read({ maxBytes: 6 });
    expect(page.output).toBe('中文');
    expect(history.read({ afterCursor: page.nextCursor }).output).toBe('😀');
    history.append('longer than window\n🚀');
    expect(history.read().output).toBe('indow\n🚀');
  });

  it('shows complete prompt labels without releasing a following value', () => {
    const history = new SharingOutputHistory({ sessionId: 'prompt' });
    history.append('token\r\nthe secret\r\nPassword: ');
    const page = history.read();
    expect(page.output).toBe('token\r\nthe secret\r\nPassword: ');
    expect(history.read()).toEqual(page);
    history.append('sample-value\r\n');
    const next = history.read({ afterCursor: page.nextCursor });
    expect(next.output).not.toContain('sample-value');
    expect(next.redacted).toBe(true);
  });

  it('reads a bounded history repeatedly without consuming it', () => {
    const history = new SharingOutputHistory({
      sessionId: 'session-1',
      maxBytes: 32,
      maxPageBytes: 5,
    });
    history.append('abcdef');
    history.append('ghijkl');

    const first = history.read();
    expect(first).toMatchObject({
      output: 'abcde',
      hasMore: true,
      historyTruncated: false,
    });
    expect(first.nextCursor).toBeTypeOf('string');
    expect(first.earliestCursor).toBeTypeOf('string');
    expect(history.read({ afterCursor: first.nextCursor })).toMatchObject({
      output: 'fghij',
      hasMore: true,
    });
    expect(history.read()).toEqual(first);
  });

  it.each(['a', 'é', '中', '😀'])(
    'paginates whole %s characters or explains the budget',
    (char) => {
      const history = new SharingOutputHistory({ sessionId: 'session-1' });
      const boundary = history.read({ maxBytes: 1 });
      expect(boundary).toMatchObject({ output: '', hasMore: false });
      expect(history.read({ tail: true, maxBytes: 1 })).toEqual(boundary);
      history.append(char.repeat(2));
      for (let maxBytes = 1; maxBytes <= 4; maxBytes++) {
        const forward = () => history.read({ maxBytes, afterCursor: boundary.nextCursor });
        const tail = () => history.read({ maxBytes, tail: true });
        if (maxBytes < Buffer.byteLength(char)) {
          expect(forward).toThrow(/调大 maxBytes/);
          expect(tail).toThrow(/调大 maxBytes/);
          continue;
        }
        const page = forward();
        expect(page.nextCursor).not.toBe(boundary.nextCursor);
        expect(page.output).toBe(tail().output);
        expect(Buffer.byteLength(page.output)).toBeLessThanOrEqual(maxBytes);
        const next = history.read({ maxBytes, afterCursor: page.nextCursor });
        expect(page.output + next.output).toBe(char.repeat(2));
        expect(page.hasMore).toBe(next.output.length > 0);
        expect(next.hasMore).toBe(false);
      }
    },
  );

  it('reports a truncated cursor and provides the earliest retained position', () => {
    const history = new SharingOutputHistory({
      sessionId: 'session-1',
      maxBytes: 6,
      maxPageBytes: 16,
    });
    const boundary = history.read().nextCursor;
    history.append('0123456789');

    const page = history.read({ afterCursor: boundary });
    expect(page).toMatchObject({
      sessionId: 'session-1',
      output: '456789',
      redacted: false,
      hasMore: false,
      historyTruncated: true,
    });
    expect(page.nextCursor).toBeTypeOf('string');
    expect(page.earliestCursor).toBeTypeOf('string');
  });

  it('supports a tail read and rejects a mixed cursor request', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1', maxPageBytes: 6 });
    history.append('一二三四五');
    const cursor = history.read().nextCursor;

    expect(history.read({ tail: true })).toMatchObject({ output: '四五', hasMore: false });
    expect(() => history.read({ tail: true, afterCursor: cursor })).toThrow(RangeError);
  });

  it('cleans terminal controls and retains the Session scope', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1' });
    history.append('before\x1b[31mred\x1b[0mafter\x1b]777;TA;secret;0\x07');

    expect(history.read().output).toBe('beforeredafter');
    expect(history.read().sessionId).toBe('session-1');
  });

  it('uses a Sharing-scoped cursor and rejects a cursor from another history', () => {
    const first = new SharingOutputHistory({ sessionId: 'session-1', sharingId: 'sharing-1' });
    first.append('old output');
    const cursor = first.read().nextCursor;

    const second = new SharingOutputHistory({ sessionId: 'session-1', sharingId: 'sharing-2' });
    second.append('new output');

    expect(cursor).not.toBe(second.read().nextCursor);
    expect(() => second.read({ afterCursor: cursor })).toThrowError(
      expect.objectContaining({ code: 'OUTPUT_CURSOR_STALE' }),
    );
  });

  it('rejects a cursor issued for another Session even when the position matches', () => {
    const first = new SharingOutputHistory({ sessionId: 'session-1', sharingId: 'sharing-1' });
    first.append('same');
    const cursor = first.read().nextCursor;
    const other = new SharingOutputHistory({ sessionId: 'session-2', sharingId: 'sharing-2' });

    expect(() => other.read({ afterCursor: cursor })).toThrowError(
      expect.objectContaining({ code: 'OUTPUT_CURSOR_STALE' }),
    );
  });

  it('redacts continuous text before applying an external page boundary', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1', maxPageBytes: 4 });
    history.append('prefix api_key=super-');
    expect(history.read().output).toBe('pref');
    history.append('secret-value\nnext\n');

    const pages: string[] = [];
    let afterCursor: string | undefined;
    let hasMore = true;
    while (hasMore) {
      const page = history.read({ ...(afterCursor === undefined ? {} : { afterCursor }) });
      pages.push(page.output);
      afterCursor = page.nextCursor;
      hasMore = page.hasMore;
    }

    const output = pages.join('');
    expect(output).toContain('[REDACTED]');
    expect(output).toContain('next');
    expect(output).not.toContain('super-secret-value');
  });

  it('redacts a PEM private key across appends and page boundaries', () => {
    const dashes = '-----';
    const begin = `${dashes}BEGIN OPENSSH PRIVATE KEY${dashes}`;
    const end = `${dashes}END OPENSSH PRIVATE KEY${dashes}`;
    const body = 'ZmFrZS1rZXktbWF0ZXJpYWwtMDEyMzQ1Njc4OQ==';
    const history = new SharingOutputHistory({ sessionId: 'session-1', maxPageBytes: 8 });
    history.append(`prefix\n${begin}\n${body.slice(0, 8)}`);
    history.append(`${body.slice(8)}\n${end}\ntail\n`);

    const pages: string[] = [];
    let afterCursor: string | undefined;
    let hasMore = true;
    while (hasMore) {
      const page = history.read({ ...(afterCursor === undefined ? {} : { afterCursor }) });
      pages.push(page.output);
      afterCursor = page.nextCursor;
      hasMore = page.hasMore;
    }

    const output = pages.join('');
    expect(output).toContain('prefix');
    expect(output).toContain('tail');
    expect(output).toContain('[REDACTED]');
    expect(output).not.toContain(body);
  });

  it('sanitizes split ANSI and OSC sequences before retention', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1' });
    history.append('safe\x1b[3');
    history.append('1mred\x1b[0m\x1b]777;TA;hidden;');
    history.append('0\x07visible\x00\x07\r\n');

    expect(history.read().output).toBe('saferedvisible\r\n');
  });

  it('applies terminal backspace redraws before retaining readable history', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1' });
    history.append('e\becho MCP_OK\r\n');

    expect(history.read().output).toBe('echo MCP_OK\r\n');
  });

  it('applies terminal backspace redraws across output history appends', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1' });
    history.append('e');
    history.append('\becho MCP_OK\r\n');

    expect(history.read().output).toBe('echo MCP_OK\r\n');
  });

  it('preserves a prefix cursor and invalidates the old suffix after a redraw', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1', maxBytes: 6 });
    history.append('abc');
    const prefix = history.read({ maxBytes: 2 });
    const oldEnd = history.read().nextCursor;
    expect(prefix.output).toBe('ab');
    history.append('\bZ');
    expect(history.read({ afterCursor: prefix.nextCursor })).toMatchObject({
      output: 'Z',
      hasMore: false,
      historyTruncated: false,
      earliestCursor: prefix.earliestCursor,
    });
    expect(history.read().output).toBe('abZ');
    expect(() => history.read({ afterCursor: oldEnd })).toThrow(/重新观察/);
    history.append('\b');
    expect(history.read({ afterCursor: prefix.nextCursor })).toMatchObject({
      output: '',
      hasMore: false,
      nextCursor: history.cursor,
    });
    history.append('中x');
    const page = history.read({ afterCursor: prefix.nextCursor, maxBytes: 3 });
    expect(page).toMatchObject({ output: '中', hasMore: true });
    history.append('yz');
    expect(history.read({ afterCursor: prefix.nextCursor })).toMatchObject({
      output: '中xyz',
      historyTruncated: false,
    });
    history.append('1');
    expect(history.read({ afterCursor: prefix.nextCursor })).toMatchObject({
      output: 'xyz1',
      historyTruncated: true,
    });
    expect(history.read({ afterCursor: page.nextCursor }).output).toBe('xyz1');
  });

  it('normalizes carriage-return prompt redraws before retaining output history', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1' });
    history.append(`%${' '.repeat(40)}`);
    history.append('\r \r\ruser@host ~ % \r\r\n');

    expect(history.read().output).toBe('user@host ~ % \r\n');
  });

  it('removes split DCS controls and C1 control characters before retention', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1' });
    history.append('before\x1b_777;hidden');
    history.append('\x1b\\after\u0085visible\u009b31mtext');

    expect(history.read().output).toBe('beforeaftervisibletext');
  });

  it('keeps retention and page sizes bounded even when callers request larger values', () => {
    const history = new SharingOutputHistory({
      sessionId: 'session-1',
      maxBytes: Number.MAX_SAFE_INTEGER,
      maxPageBytes: Number.MAX_SAFE_INTEGER,
    });
    history.append('x'.repeat(MAX_SHARING_OUTPUT_HISTORY_BYTES + 1));

    const page = history.read({ tail: true, maxBytes: Number.MAX_SAFE_INTEGER });
    expect(Buffer.byteLength(page.output, 'utf8')).toBeLessThanOrEqual(
      MAX_SHARING_OUTPUT_PAGE_BYTES,
    );
    expect(Buffer.byteLength(history.read({ tail: true }).output, 'utf8')).toBe(
      MAX_SHARING_OUTPUT_PAGE_BYTES,
    );
    expect(Buffer.byteLength(page.earliestCursor, 'utf8')).toBeGreaterThan(0);
  });

  it('keeps a split surrogate pair intact across PTY chunks', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1' });
    history.append('前😀'.slice(0, 2));
    history.append('前😀'.slice(2));

    expect(history.read().output).toBe('前😀');
  });

  it('does not expose payload from an oversized unfinished control sequence', () => {
    const history = new SharingOutputHistory({ sessionId: 'session-1' });

    history.append(`before\x1b]999;${'secret-control-payload'.repeat(2_000)}`);
    history.append('\x07after');

    expect(history.read().output).toBe('beforeafter');
  });
});
