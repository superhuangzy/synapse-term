import { describe, expect, it } from 'vitest';

import { buildApprovalNotification } from './approval-notification.js';

describe('buildApprovalNotification', () => {
  it('only renders whitelisted session and risk fields', () => {
    const content = buildApprovalNotification({
      id: 'approval-1',
      sessionId: 'session-1',
      sessionAlias: '生产数据库',
      command: 'mysql -u root -p super-secret --execute "DROP TABLE users"',
      risk: 'destructive',
      reasons: [{ code: 'destructive-command', subject: 'mysql' }],
      text: 'super-secret',
    });

    expect(content.title).toBe('Synapse Term 需要人工审批');
    expect(content.body).toContain('生产数据库');
    expect(content.body).toContain('session-1');
    expect(content.body).toContain('destructive');
    expect(content.body).not.toContain('mysql');
    expect(content.body).not.toContain('DROP');
    expect(content.body).not.toContain('super-secret');
    expect(content.body).not.toContain('--execute');
  });

  it('does not trust an unknown risk value as notification text', () => {
    const content = buildApprovalNotification({
      sessionId: 'session-2',
      command: 'deploy.sh',
      risk: 'mysql -p leaked-secret',
    });

    expect(content.body).not.toContain('mysql');
    expect(content.body).not.toContain('leaked-secret');
    expect(content.body).toContain('未知');
  });

  it('omits the command even when only a command is supplied', () => {
    const content = buildApprovalNotification({
      command: 'curl -H "Authorization: Bearer sk-live-abcdefgh1234" https://example.com',
    });

    expect(content.body).not.toContain('curl');
    expect(content.body).not.toContain('Authorization');
    expect(content.body).not.toContain('sk-live-abcdefgh1234');
    expect(content.body).toContain('外部客户端请求执行高危命令');
  });

  it('falls back to a safe prompt for malformed payloads', () => {
    for (const payload of [undefined, null, 'command text', 42, ['ls', '-la']]) {
      const content = buildApprovalNotification(payload);
      expect(content.title).toBe('Synapse Term 需要人工审批');
      expect(content.body).toContain('外部客户端请求执行高危命令');
      expect(content.body).not.toContain('ls');
    }
  });
});
