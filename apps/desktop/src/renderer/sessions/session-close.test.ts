import { describe, expect, it } from 'vitest';

import { closeFailureMessageZh, settleSessionClosures } from './session-close.js';

describe('settleSessionClosures', () => {
  it('只把 reject 计为失败；已移除会话返回 false 时按幂等成功结算', async () => {
    const callOrder: string[] = [];
    const result = await settleSessionClosures(['one', 'two', 'three'], async (sessionId) => {
      callOrder.push(sessionId);
      if (sessionId === 'two') throw new Error('PTY 正在退出');
      if (sessionId === 'three') return false;
      return true;
    });

    expect(callOrder).toEqual(['one', 'two', 'three']);
    expect(result.closedIds).toEqual(['one', 'three']);
    expect(result.failures.map((failure) => failure.sessionId)).toEqual(['two']);
    expect(result.failures[0]?.reason).toMatchObject({ message: 'PTY 正在退出' });
  });

  it('单项失败不阻止其余会话结算', async () => {
    const result = await settleSessionClosures(['left', 'middle', 'right'], async (sessionId) => {
      if (sessionId === 'left') throw new Error('Session not found');
      return true;
    });

    expect(result.closedIds).toEqual(['middle', 'right']);
    expect(result.failures.map((failure) => failure.sessionId)).toEqual(['left']);
  });
});

describe('closeFailureMessageZh', () => {
  it('展示失败会话标题、首个错误与保留说明', () => {
    const message = closeFailureMessageZh(
      [
        { sessionId: 'a', reason: new Error('PTY 正在退出') },
        { sessionId: 'b', reason: new Error('PTY 正在退出') },
      ],
      (sessionId) => ({ a: 'build', b: 'deploy' })[sessionId],
    );

    expect(message).toContain('2 个会话未能关闭');
    expect(message).toContain('build、deploy');
    expect(message).toContain('PTY 正在退出');
    expect(message).toContain('已保留在列表中');
  });

  it('单个失败时使用该会话标题', () => {
    const message = closeFailureMessageZh(
      [{ sessionId: 'a', reason: new Error('PTY 正在退出') }],
      () => 'shell',
    );

    expect(message).toContain('会话“shell”未能关闭');
    expect(message).toContain('已保留在列表中');
  });
});
