/** Keep UTF-8 windows on code point boundaries, including a split four-byte character. */
export function takeStringFromEnd(value: string, maxBytes: number): string {
  if (maxBytes <= 0) return '';
  const tail = value.slice(-maxBytes);
  const bytes = Buffer.byteLength(tail);
  if (bytes <= maxBytes) return tail;
  const buffer = Buffer.from(tail);
  let start = bytes - maxBytes;
  while ((buffer[start]! & 0xc0) === 0x80) start++;
  return buffer.toString('utf8', start);
}

export function previousCharacterStart(value: string, end: number): number {
  const code = value.charCodeAt(end - 1);
  return end - (code >= 0xdc00 && code <= 0xdfff ? 2 : 1);
}
