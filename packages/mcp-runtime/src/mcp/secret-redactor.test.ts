import { describe, expect, it } from 'vitest';

import { SecretRedactor } from './secret-redactor.js';

const DASHES = '-----';
const FAKE_KEY_BODY = 'ZmFrZS1rZXktbWF0ZXJpYWwtMDEyMzQ1Njc4OQ==';
const BEGIN_OPENSSH_KEY = `${DASHES}BEGIN OPENSSH PRIVATE KEY${DASHES}`;
const END_OPENSSH_KEY = `${DASHES}END OPENSSH PRIVATE KEY${DASHES}`;
const FAKE_PEM = [BEGIN_OPENSSH_KEY, FAKE_KEY_BODY, END_OPENSSH_KEY].join('\n');
const FAKE_UNTERMINATED_PEM = [BEGIN_OPENSSH_KEY, FAKE_KEY_BODY].join('\n');

describe('SecretRedactor', () => {
  it('keeps the same mask at every split point in a credential or its label', () => {
    const redactor = new SecretRedactor();
    for (const example of [
      FAKE_PEM,
      'password=example',
      'Bearer example12345',
      'Authorization: Basic ZmFrZQ==',
      'tool -p example',
      'tool --password example',
      'sk-' + 'a'.repeat(16),
      'xoxb-' + 'b'.repeat(16),
      'ghp_' + 'c'.repeat(24),
      'GITHUB_TOKEN=example',
      '{"api_key":"sample value"}',
    ]) {
      const expected = redactor.redact(example + '\n');
      expect(expected.redacted).toBe(true);
      for (let i = 1; i < example.length; i++) {
        const stream = redactor.createStream();
        const output =
          stream.push(example.slice(0, i)).text +
          stream.push(example.slice(i) + '\n').text +
          stream.flush().text;
        expect(output, 'split at ' + i).toBe(expected.text);
      }
    }
  });

  it('masks the continuation of an oversized block until its terminator', () => {
    const stream = new SecretRedactor().createStream();
    stream.push(BEGIN_OPENSSH_KEY + '\n' + 'x'.repeat(20_000));
    const result = stream.push(FAKE_KEY_BODY + '\n' + END_OPENSSH_KEY + '\nafter\n');
    expect(result.text).toBe('\nafter\n');
  });

  it('masks common credential formats', () => {
    const value = [
      'aws AKIAIOSFODNN7EXAMPLE',
      'github ghp_abcdefghijklmnopqrstuvwxyz012345',
      'api_key=super-secret-value',
      'Bearer abc.def.ghi',
    ].join('\n');
    const result = new SecretRedactor().redact(value);

    expect(result.redacted).toBe(true);
    expect(result.text).not.toContain('AKIAIOSFODNN7EXAMPLE');
    expect(result.text).not.toContain('super-secret-value');
    expect(result.text).toContain('[REDACTED]');
  });

  it('leaves ordinary output unchanged', () => {
    const value = 'tests 12 passed, coverage 91%';
    expect(new SecretRedactor().redact(value)).toEqual({ text: value, redacted: false });
  });

  it('redacts a credential split across output chunks before it can be observed', () => {
    const stream = new SecretRedactor().createStream();
    const first = stream.push('api_key=super-');
    const second = stream.push('secret-value\nnext');
    const last = stream.flush();

    expect(`${first.text}${second.text}${last.text}`).toBe('[REDACTED]\nnext');
    expect(`${first.text}${second.text}${last.text}`).not.toContain('super-secret-value');
  });

  it('bounds an unclosed credential carry without emitting its contents', () => {
    const stream = new SecretRedactor().createStream();
    const result = stream.push(`api_key=${'x'.repeat(20_000)}`);

    expect(result.redacted).toBe(true);
    expect(result.text).toBe('[REDACTED]');
    expect(result.text).not.toContain('x'.repeat(100));
  });

  it('masks a complete PEM private key block', () => {
    const result = new SecretRedactor().redact(`before\n${FAKE_PEM}\nafter`);

    expect(result.redacted).toBe(true);
    expect(result.text).not.toContain(FAKE_KEY_BODY);
    expect(result.text).toContain('before');
    expect(result.text).toContain('after');
    expect(result.text).toContain('[REDACTED]');
  });

  it('masks an unterminated PEM private key block', () => {
    const result = new SecretRedactor().redact(`before\n${FAKE_UNTERMINATED_PEM}`);

    expect(result.redacted).toBe(true);
    expect(result.text).not.toContain(FAKE_KEY_BODY);
    expect(result.text).toContain('before');
    expect(result.text).toContain('[REDACTED]');
  });

  it('masks a PEM block split across output chunks', () => {
    const stream = new SecretRedactor().createStream();
    const first = stream.push(`prefix\n${BEGIN_OPENSSH_KEY}\n${FAKE_KEY_BODY.slice(0, 12)}`);
    const second = stream.push(`${FAKE_KEY_BODY.slice(12)}\n${END_OPENSSH_KEY}\ndone`);
    const last = stream.flush();
    const output = `${first.text}${second.text}${last.text}`;

    expect(output).toContain('prefix');
    expect(output).toContain('done');
    expect(output).toContain('[REDACTED]');
    expect(output).not.toContain(FAKE_KEY_BODY);
  });

  it('masks Basic authorization headers', () => {
    const value = [
      'Authorization: Basic dXNlcjpwYXNz',
      'Proxy-Authorization: Basic cHJveHk6c2VjcmV0',
    ].join('\n');
    const result = new SecretRedactor().redact(value);

    expect(result.redacted).toBe(true);
    expect(result.text).not.toContain('dXNlcjpwYXNz');
    expect(result.text).not.toContain('cHJveHk6c2VjcmV0');
    expect(result.text).toContain('Authorization: Basic [REDACTED]');
    expect(result.text).toContain('Proxy-Authorization: Basic [REDACTED]');
  });

  it('masks bare provider tokens', () => {
    const tokens = [
      'sk-live-abcdefgh1234',
      'sk-ant-api03-abcdefgh1234',
      'xoxb-1234567890-abcdefgh',
      'xoxp-1234567890-abcdefgh',
      'github_pat_11ABCDEFG0123456789_abcdefgh',
    ];
    const result = new SecretRedactor().redact(tokens.join('\n'));

    expect(result.redacted).toBe(true);
    for (const token of tokens) expect(result.text).not.toContain(token);
    expect(result.text).toContain('[REDACTED]');
  });

  it('masks password command-line flags while keeping the parameter name', () => {
    const value = [
      "mysql -p'secret-value'",
      'mysql -p another-secret',
      'tool --password spaced-secret',
      'tool --password=joined-secret',
    ].join('\n');
    const result = new SecretRedactor().redact(value);

    expect(result.redacted).toBe(true);
    expect(result.text).not.toContain('secret-value');
    expect(result.text).not.toContain('another-secret');
    expect(result.text).not.toContain('spaced-secret');
    expect(result.text).not.toContain('joined-secret');
    expect(result.text).toContain('mysql -p [REDACTED]');
    expect(result.text).toContain('--password [REDACTED]');
  });

  it('carries bare provider tokens across output chunks', () => {
    const stream = new SecretRedactor().createStream();
    const first = stream.push('token xoxb-9421812661-');
    const second = stream.push('tppjijhv\nnext');
    const last = stream.flush();
    const output = `${first.text}${second.text}${last.text}`;

    expect(output).toContain('token');
    expect(output).toContain('next');
    expect(output).not.toContain('xoxb-1234567890-abcdefgh');
    expect(output).toContain('[REDACTED]');
  });
});
