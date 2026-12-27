import { describe, expect, it } from 'vitest';

import { OutputBuffer } from './output-buffer.js';

describe('OutputBuffer', () => {
  it('redraws only the last line and counts multibyte text across frames', () => {
    const buffer = new OutputBuffer();
    const prefix = ('x'.repeat(59) + '\n').repeat(1000);
    buffer.append(1, prefix + '进度🚀');
    buffer.append(2, '\r完成🚀');
    buffer.append(3, '\b!');
    expect(buffer.snapshot()).toMatchObject({ text: prefix + '完成!', totalBytes: 60_007 });
    buffer.append(4, '\n\b下一行');
    expect(buffer.snapshot().text).toBe(prefix + '完成!\n下一行');
  });

  it('keeps whole code points when redrawing truncated output', () => {
    const buffer = new OutputBuffer({ maxBytes: 16 });
    buffer.append(1, '🚀🚀🚀🚀🚀\n进度');
    buffer.append(2, '\r好🚀');
    expect(buffer.snapshot()).toMatchObject({ head: '🚀🚀', tail: '\n好🚀', totalBytes: 28 });
  });

  it('consumes split ESC, charset and alignment controls without printing their suffixes', () => {
    const buffer = new OutputBuffer();
    buffer.append(1, 'A\x1b');
    buffer.append(2, '[31m红\x1b(');
    buffer.append(3, 'B\x1b#8!');
    expect(buffer.snapshot().text).toBe('A红!');
  });

  it('keeps output ordered and reports the latest cursor', () => {
    const buffer = new OutputBuffer({ maxBytes: 1_024 });
    buffer.append(2, 'first ');
    buffer.append(5, 'second');

    expect(buffer.snapshot()).toMatchObject({
      cursor: 5,
      text: 'first second',
      totalBytes: 12,
      truncated: false,
    });
  });

  it('removes terminal control sequences while preserving visible text', () => {
    const buffer = new OutputBuffer();
    buffer.append(1, '\x1b[31mready\x1b[0m');

    expect(buffer.snapshot().text).toBe('ready');
  });

  it('applies backspace redraws without duplicating visible text', () => {
    const buffer = new OutputBuffer();
    buffer.append(1, 'e\becho MCP_OK\r\n');

    expect(buffer.snapshot().text).toBe('echo MCP_OK\r\n');
  });

  it('normalizes carriage-return prompt redraws before exposing output', () => {
    const buffer = new OutputBuffer();
    buffer.append(1, `%${' '.repeat(40)}`);
    buffer.append(2, '\r \r\ruser@host ~ % \r\r\n');

    expect(buffer.snapshot().text).toBe('user@host ~ % \r\n');
  });

  it('bounds long output with head and tail windows', () => {
    const buffer = new OutputBuffer({ maxBytes: 20 });
    buffer.append(1, 'a'.repeat(30));

    const output = buffer.snapshot();
    expect(output.truncated).toBe(true);
    expect(output.text).toContain('...[truncated]...');
    expect(Buffer.byteLength(output.head)).toBeLessThanOrEqual(10);
    expect(Buffer.byteLength(output.tail)).toBeLessThanOrEqual(10);
  });
});
