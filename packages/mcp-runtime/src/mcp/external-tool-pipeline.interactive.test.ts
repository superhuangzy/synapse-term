import { describe, expect, it, vi } from 'vitest';

import type { ExternalCaller } from '@synapse-term/domain';
import { createFakeTerminalBackend } from '@synapse-term/test-kit';
import {
  CommandExecutor,
  ExternalLeaseRegistry,
  ExternalTransactionLedger,
  InputRequestLedger,
  InteractiveCommandExecutor,
  SessionActor,
} from '@synapse-term/terminal-service';

import { ExternalToolPipeline, type McpToolContext } from './external-tool-pipeline.js';

const caller: ExternalCaller = { kind: 'mcp', id: 'interactive-client' };
const fullContext: McpToolContext = { caller, mode: 'full' };

function completionNonce(write: string): string {
  const match = /'([A-Za-z0-9-]+)'/.exec(write);
  if (match === null) throw new Error(`missing nonce in ${write}`);
  return match[1]!;
}

async function flushActor(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

async function createHarness(inputLedger?: InputRequestLedger) {
  const backend = createFakeTerminalBackend();
  const actor = new SessionActor('pipeline-interactive', backend, {
    title: 'test',
    terminalType: 'bash',
  });
  await actor.markPtyRunning();
  await actor.verifyEnvironment('posix', 'unix');
  const executor = new CommandExecutor(actor, { completionDrainMs: 0 });
  const pipeline = new ExternalToolPipeline({ actor, executor, inputLedger });
  return { backend, actor, executor, pipeline };
}

async function createPipelineWithInteractiveOptions(
  options: ConstructorParameters<typeof InteractiveCommandExecutor>[1],
) {
  const backend = createFakeTerminalBackend();
  const actor = new SessionActor('pipeline-interactive-options', backend, {
    title: 'test',
    terminalType: 'bash',
  });
  await actor.markPtyRunning();
  await actor.verifyEnvironment('posix', 'unix');
  // 两个执行器与 pipeline 必须共享同一份活动事务账本，否则注入的交互执行器会被 pipeline 拒绝。
  const ledger = new ExternalTransactionLedger();
  const executor = new CommandExecutor(actor, { completionDrainMs: 0, ledger });
  const interactiveExecutor = new InteractiveCommandExecutor(actor, { ...options, ledger });
  const pipeline = new ExternalToolPipeline({ actor, executor, interactiveExecutor });
  return { backend, actor, executor, interactiveExecutor, pipeline };
}

function input(transactionId: string, inputGrantId: string, inputRequestId: string, text: string) {
  return { transactionId, inputGrantId, inputRequestId, text };
}

const cancellationPhases = ['before', 'submitted', 'queued', 'delivered'] as const;

// 用真实队列和同步后端区分入队与交付，避免靠微任务数量猜测写入时点。
function cancelWriteAt(
  phase: (typeof cancellationPhases)[number],
  actor: SessionActor,
  backend: ReturnType<typeof createFakeTerminalBackend>,
  onDelivery?: (data: string) => void,
) {
  const cancel = new AbortController();
  if (phase === 'before') cancel.abort();
  if (phase === 'queued') {
    const enqueue = actor.writeExternal.bind(actor);
    vi.spyOn(actor, 'writeExternal').mockImplementationOnce((write) => {
      const delivery = enqueue(write);
      cancel.abort();
      return delivery;
    });
  }
  const deliver = backend.write.bind(backend);
  vi.spyOn(backend, 'write').mockImplementationOnce((data) => {
    deliver(data);
    if (phase === 'delivered') cancel.abort();
    onDelivery?.(data);
  });
  return cancel;
}

describe('ExternalToolPipeline interactive input', () => {
  it('rejects new input at the replay limit but returns the original outcome without writing again', async () => {
    const ledger = new InputRequestLedger();
    const { actor, backend, pipeline } = await createHarness(ledger);
    const request = {
      expectedContextId: actor.snapshot.executionContextId,
      inputRequestId: 'first',
      text: 'x',
    };
    expect((await pipeline.input(request, fullContext)).ok).toBe(true);
    for (let i = 1; i < 4096; i++)
      ledger.register(caller, String(i), {
        mode: 'free',
        payloadHash: 'test',
        promise: Promise.resolve(),
      });
    const blocked = await pipeline.input(
      { ...request, expectedContextId: actor.snapshot.executionContextId, inputRequestId: 'new' },
      fullContext,
    );
    expect(blocked).toMatchObject({ ok: false, error: 'POLICY_DENIED' });
    expect((await pipeline.input(request, fullContext)).ok).toBe(true);
    expect(backend.writes).toEqual(['x']);
    await pipeline.clear();
  });
  it('runs start, transactional input, observe, and finish without sending a startup Probe', async () => {
    const { backend, actor, pipeline } = await createHarness();
    const start = await pipeline.startInteractive(
      {
        command: 'sudo su -',
        expectedContextId: actor.snapshot.executionContextId,
        inputGrantMode: 'bounded',
      },
      fullContext,
    );
    expect(start).toMatchObject({
      ok: true,
      result: {
        status: 'running',
        transaction: { kind: 'interactive', command: 'sudo su -' },
        inputGrantMode: 'bounded',
      },
    });
    expect(backend.writes).toEqual(['sudo su -\r']);

    if (!start.ok) throw new Error('expected interactive start');
    const transaction = start.result.transaction as { id: string };
    const grant = start.result.inputGrantId as string;
    const inputResult = await pipeline.input(
      input(transaction.id, grant, 'password-1', 'secret-password\n'),
      fullContext,
    );
    expect(inputResult).toMatchObject({
      ok: true,
      result: { sent: { textLength: 16, payloadBytes: 16 } },
    });
    expect(backend.writes).toEqual(['sudo su -\r', 'secret-password\r']);
    expect(JSON.stringify(inputResult)).not.toContain('secret-password');

    backend.emitData('root-shell$ ');
    await flushActor();
    const observed = await pipeline.observe({}, fullContext);
    expect(observed).toMatchObject({ ok: true, result: { output: 'root-shell$ ' } });
    if (!observed.ok) throw new Error('expected observe result');
    const observedCursor = observed.result.nextCursor as string;
    backend.emitData('background output\r\n');
    await flushActor();

    const finishing = pipeline.finishInteractive(
      { transactionId: transaction.id, observedCursor },
      fullContext,
    );
    await vi.waitFor(() => expect(backend.writes).toHaveLength(3));
    const nonce = completionNonce(backend.writes[2]!);
    backend.emitData(`\x1b]777;TA;${nonce};0\x07`);
    await expect(finishing).resolves.toMatchObject({
      ok: true,
      result: { status: 'completed', transaction: { kind: 'interactive', exitCode: 0 } },
    });
    await expect(
      pipeline.interrupt({ transactionId: transaction.id }, fullContext),
    ).resolves.toMatchObject({ ok: false, error: 'TRANSACTION_NOT_FOUND' });
    expect(backend.writes[2]).not.toContain('sudo su -');
    expect(actor.snapshot.environment.verificationStatus).toBe('unverified');
    await pipeline.clear();
    actor.dispose();
  });

  it.each(cancellationPhases)(
    'preserves the one-shot grant until delivery when input is cancelled (%s)',
    async (phase) => {
      const { backend, actor, pipeline } = await createHarness();
      try {
        const start = await pipeline.startInteractive(
          {
            command: 'bash -i',
            expectedContextId: actor.snapshot.executionContextId,
            inputGrantMode: 'one_shot',
          },
          fullContext,
        );
        if (!start.ok) throw new Error('expected start');
        const transactionId = pipeline.activeTransactionId;
        const grant = start.result.inputGrantId;
        if (!transactionId || typeof grant !== 'string') throw new Error('expected input grant');
        const cancel = cancelWriteAt(phase, actor, backend);
        const request = input(transactionId, grant, 'original', 'x');
        const pending = pipeline.input(request, { ...fullContext, signal: cancel.signal });
        if (phase === 'submitted') cancel.abort();
        const result = await pending;
        expect(cancel.signal.aborted).toBe(true);
        expect(result.ok).toBe(phase === 'delivered');
        expect(pipeline.activeTransactionId).toBe(transactionId);
        expect(backend.writes).toEqual(phase === 'delivered' ? ['bash -i\r', 'x'] : ['bash -i\r']);
        await expect(pipeline.input(request, fullContext)).resolves.toEqual(result);
        const next = await pipeline.input(input(transactionId, grant, 'next', 'y'), fullContext);
        if (phase === 'delivered')
          expect(next).toMatchObject({ ok: false, error: 'INPUT_GRANT_EXHAUSTED' });
        else expect(next.ok).toBe(true);
        expect(backend.writes).toEqual(['bash -i\r', phase === 'delivered' ? 'x' : 'y']);
        expect(backend.interrupted).toBe(0);
      } finally {
        await pipeline.clear();
        actor.dispose();
      }
    },
  );

  it.each(cancellationPhases)('cancels finish only before Probe delivery (%s)', async (phase) => {
    const { actor, backend, pipeline } = await createHarness();
    try {
      const start = await pipeline.startInteractive(
        {
          command: 'bash -i',
          expectedContextId: actor.snapshot.executionContextId,
          inputGrantMode: 'one_shot',
        },
        fullContext,
      );
      const transactionId = pipeline.activeTransactionId;
      const observed = await pipeline.observe({}, fullContext);
      if (
        !start.ok ||
        !transactionId ||
        !observed.ok ||
        typeof observed.result.nextCursor !== 'string'
      )
        throw new Error('expected active transaction');
      const request = { transactionId, observedCursor: observed.result.nextCursor };
      const cancel = cancelWriteAt(phase, actor, backend, (data) => {
        backend.emitData(`\x1b]777;TA;${completionNonce(data)};0\x07`);
      });
      const pending = pipeline.finishInteractive(request, {
        ...fullContext,
        signal: cancel.signal,
      });
      if (phase === 'submitted') cancel.abort();
      const result = await pending;
      expect(cancel.signal.aborted).toBe(true);
      if (phase === 'delivered') {
        expect(result).toMatchObject({ ok: true, result: { status: 'completed' } });
      } else {
        expect(backend.writes).toHaveLength(1);
        expect(result).toMatchObject({ ok: false, message: expect.stringContaining('取消') });
        await expect(
          pipeline.wait({ transactionId, timeoutMs: 0 }, fullContext),
        ).resolves.toMatchObject({ ok: true, result: { status: 'running' } });
        await expect(pipeline.finishInteractive(request, fullContext)).resolves.toMatchObject({
          ok: true,
          result: { status: 'completed' },
        });
      }
      expect(backend.writes).toHaveLength(2);
      expect(backend.interrupted).toBe(0);
    } finally {
      await pipeline.clear();
      actor.dispose();
    }
  });

  describe.each(['structured', 'interactive'])('%s interrupt', (kind) => {
    it.each(cancellationPhases)('cancels an interrupt only before delivery (%s)', async (phase) => {
      const { actor, backend, pipeline } = await createHarness();
      try {
        const expectedContextId = actor.snapshot.executionContextId;
        const start =
          kind === 'structured'
            ? await pipeline.execute(
                { command: 'pwd', expectedContextId, observationWindowMs: 1 },
                fullContext,
              )
            : await pipeline.startInteractive(
                { command: 'bash -i', expectedContextId, inputGrantMode: 'one_shot' },
                fullContext,
              );
        const transactionId = pipeline.activeTransactionId;
        if (!start.ok || !transactionId) throw new Error('expected active transaction');
        const cancel = new AbortController();
        if (phase === 'before') cancel.abort();
        if (phase === 'queued') {
          const enqueue = actor.interrupt.bind(actor);
          vi.spyOn(actor, 'interrupt').mockImplementationOnce((...args) => {
            const delivery = enqueue(...args);
            cancel.abort();
            return delivery;
          });
        }
        if (phase === 'delivered') {
          const deliver = backend.interrupt.bind(backend);
          vi.spyOn(backend, 'interrupt').mockImplementationOnce(() => {
            deliver();
            cancel.abort();
          });
        }
        const pending = pipeline.interrupt(
          { transactionId },
          { ...fullContext, signal: cancel.signal },
        );
        if (phase === 'submitted') cancel.abort();
        const result = await pending;
        expect(cancel.signal.aborted).toBe(true);
        if (phase === 'delivered') {
          expect(result).toMatchObject({ ok: true, result: { status: 'interrupted' } });
        } else {
          expect(backend.interrupted).toBe(0);
          expect(result).toMatchObject({ ok: false, message: expect.stringContaining('取消') });
          await expect(
            pipeline.wait({ transactionId, timeoutMs: 0 }, fullContext),
          ).resolves.toMatchObject({ ok: true, result: { status: 'running' } });
          await expect(pipeline.interrupt({ transactionId }, fullContext)).resolves.toMatchObject({
            ok: true,
            result: { status: 'interrupted' },
          });
        }
        expect(backend.interrupted).toBe(1);
        expect(backend.writes).toHaveLength(1);
      } finally {
        await pipeline.clear();
        actor.dispose();
      }
    });
  });

  it('replays the same request id without writing twice and rejects payload conflicts', async () => {
    const { backend, actor, pipeline } = await createHarness();
    const start = await pipeline.startInteractive(
      {
        command: 'vim notes.txt',
        expectedContextId: actor.snapshot.executionContextId,
        inputGrantMode: 'one_shot',
      },
      fullContext,
    );
    if (!start.ok) throw new Error('expected start');
    const ids = {
      transactionId: (start.result.transaction as { id: string }).id,
      inputGrantId: start.result.inputGrantId as string,
    };
    const first = await pipeline.input(
      input(ids.transactionId, ids.inputGrantId, 'same-request', ':wq\n'),
      fullContext,
    );
    const second = await pipeline.input(
      input(ids.transactionId, ids.inputGrantId, 'same-request', ':wq\n'),
      fullContext,
    );
    expect(second).toEqual(first);
    expect(backend.writes).toEqual(['vim notes.txt\r', ':wq\r']);

    await expect(
      pipeline.input(
        input(ids.transactionId, ids.inputGrantId, 'same-request', ':q!\n'),
        fullContext,
      ),
    ).resolves.toMatchObject({ ok: false, error: 'POLICY_DENIED' });
    await pipeline.clear();
    actor.dispose();
  });

  it('approves interactive start with the selected grant mode but does not expose future text', async () => {
    const { backend, actor } = await createHarness();
    let approvalRequest: unknown;
    const approved = new ExternalToolPipeline({
      actor,
      executor: new CommandExecutor(actor, { completionDrainMs: 0 }),
      requestApproval: async (request) => {
        approvalRequest = request;
        return 'allow_once';
      },
    });
    const result = await approved.startInteractive(
      {
        command: 'sudo su -',
        expectedContextId: actor.snapshot.executionContextId,
        inputGrantMode: 'one_shot',
      },
      { caller, mode: 'managed' },
    );
    expect(result).toMatchObject({ ok: true, result: { inputGrantMode: 'one_shot' } });
    expect(approvalRequest).toMatchObject({
      kind: 'interactive',
      inputGrantMode: 'one_shot',
      inputLimits: { maxCalls: 1, maxBytes: 16 * 1024, idleTimeoutMs: 10 * 60_000 },
    });
    expect(JSON.stringify(approvalRequest)).not.toContain('password');
    expect(backend.writes).toEqual(['sudo su -\r']);
    await approved.clear();
    actor.dispose();
  });

  it('publishes the bounded grant limits on the approval card', async () => {
    const { actor } = await createHarness();
    let approvalRequest: unknown;
    const approved = new ExternalToolPipeline({
      actor,
      executor: new CommandExecutor(actor, { completionDrainMs: 0 }),
      requestApproval: async (request) => {
        approvalRequest = request;
        return 'allow_once';
      },
    });

    const result = await approved.startInteractive(
      {
        command: 'sudo su -',
        expectedContextId: actor.snapshot.executionContextId,
        inputGrantMode: 'bounded',
      },
      { caller, mode: 'managed' },
    );

    expect(result).toMatchObject({ ok: true, result: { inputGrantMode: 'bounded' } });
    expect(approvalRequest).toMatchObject({
      kind: 'interactive',
      inputGrantMode: 'bounded',
      inputLimits: { maxCalls: 256, maxBytes: 256 * 1024, idleTimeoutMs: 10 * 60_000 },
    });
    await approved.clear();
    actor.dispose();
  });

  it('uses a fresh context for free input and blocks it while a transaction is active', async () => {
    const { backend, actor, pipeline } = await createHarness();
    const context = actor.snapshot.executionContextId;
    const free = await pipeline.input(
      { expectedContextId: context, inputRequestId: 'menu-1', keys: ['down', 'enter'] },
      fullContext,
    );
    expect(free).toMatchObject({
      ok: true,
      result: { sent: { keys: ['down', 'enter'] }, executionContextId: expect.any(String) },
    });
    expect(backend.writes).toEqual(['\x1b[B\r']);
    const nextContext = actor.snapshot.executionContextId;
    expect(nextContext).not.toBe(context);
    await actor.verifyEnvironment('posix', 'unix');

    const start = await pipeline.startInteractive(
      {
        command: 'bash -i',
        expectedContextId: nextContext,
        inputGrantMode: 'bounded',
      },
      fullContext,
    );
    if (!start.ok) throw new Error('expected start');
    const blocked = await pipeline.input(
      {
        expectedContextId: actor.snapshot.executionContextId,
        inputRequestId: 'menu-2',
        keys: ['enter'],
      },
      fullContext,
    );
    expect(blocked).toMatchObject({ ok: false, error: 'SESSION_BUSY' });
    await pipeline.clear();
    actor.dispose();
  });

  it('rejects structured transaction IDs in the interactive finish tool', async () => {
    const { backend, actor, pipeline } = await createHarness();
    const structured = await pipeline.execute(
      { command: 'sleep 100', expectedContextId: actor.snapshot.executionContextId },
      fullContext,
    );
    if (!structured.ok) throw new Error('expected structured transaction');
    const transactionId = (structured.result.transaction as { id: string }).id;

    await expect(
      pipeline.finishInteractive(
        { transactionId, observedCursor: structured.result.nextCursor as string },
        fullContext,
      ),
    ).resolves.toMatchObject({
      ok: false,
      error: 'POLICY_DENIED',
      message: expect.stringContaining('synapse_wait'),
    });
    const writesBeforeFinish = backend.writes.length;
    backend.emitData(`\x1b]777;TA;n1;0\x07`);
    expect(backend.writes).toHaveLength(writesBeforeFinish);
    await pipeline.clear();
    actor.dispose();
  });

  it('does not write a finish Probe when the observed cursor is stale', async () => {
    const { backend, actor, pipeline } = await createHarness();
    const start = await pipeline.startInteractive(
      {
        command: 'vim notes.txt',
        expectedContextId: actor.snapshot.executionContextId,
        inputGrantMode: 'bounded',
      },
      fullContext,
    );
    if (!start.ok) throw new Error('expected start');
    const transactionId = (start.result.transaction as { id: string }).id;
    const grantId = start.result.inputGrantId as string;

    await pipeline.input(input(transactionId, grantId, 'cursor-input', ':wq\n'), fullContext);

    await expect(
      pipeline.finishInteractive({ transactionId, observedCursor: 'stale-cursor' }, fullContext),
    ).resolves.toMatchObject({ ok: false, error: 'OUTPUT_CURSOR_STALE' });
    expect(backend.writes).toHaveLength(2);
    await pipeline.clear();
    actor.dispose();
  });

  it('releases a finishing transaction when its caller disconnects', async () => {
    const { backend, actor, pipeline } = await createHarness();
    try {
      const start = await pipeline.startInteractive(
        {
          command: 'node',
          expectedContextId: actor.snapshot.executionContextId,
          inputGrantMode: 'bounded',
        },
        fullContext,
      );
      if (!start.ok) throw new Error('expected start');
      const transactionId = (start.result.transaction as { id: string }).id;
      const finish = pipeline.finishInteractive(
        { transactionId, observedCursor: start.result.nextCursor as string },
        fullContext,
      );
      await vi.waitFor(() => expect(backend.writes).toHaveLength(2));
      await pipeline.releaseCaller(caller.id);
      expect(pipeline.activeTransactionId).toBeUndefined();
      expect(backend.interrupted).toBe(0);
      await expect(finish).resolves.toMatchObject({ ok: true, result: { status: 'unknown' } });
    } finally {
      await pipeline.clear();
      actor.dispose();
    }
  });

  it('rejects transactional input and interrupt while finish is in flight', async () => {
    const { backend, actor, pipeline } = await createHarness();
    const start = await pipeline.startInteractive(
      {
        command: 'vim notes.txt',
        expectedContextId: actor.snapshot.executionContextId,
        inputGrantMode: 'bounded',
      },
      fullContext,
    );
    if (!start.ok) throw new Error('expected start');
    const transactionId = (start.result.transaction as { id: string }).id;
    const grantId = start.result.inputGrantId as string;
    const finish = pipeline.finishInteractive(
      { transactionId, observedCursor: start.result.nextCursor as string },
      fullContext,
    );
    await vi.waitFor(() => expect(backend.writes).toHaveLength(2));

    await expect(
      pipeline.input(input(transactionId, grantId, 'finish-race', 'late\n'), fullContext),
    ).resolves.toMatchObject({ ok: false, error: 'SESSION_BUSY' });
    await expect(pipeline.interrupt({ transactionId }, fullContext)).resolves.toMatchObject({
      ok: false,
      error: 'SESSION_BUSY',
    });
    const nonce = completionNonce(backend.writes[1]!);
    backend.emitData(`\x1b]777;TA;${nonce};0\x07`);
    await expect(finish).resolves.toMatchObject({ ok: true, result: { status: 'completed' } });
    expect(backend.writes).toHaveLength(2);
    await pipeline.clear();
    actor.dispose();
  });

  it('rejects interrupt after an interactive transaction settles unknown', async () => {
    const { backend, actor, pipeline } = await createPipelineWithInteractiveOptions({
      finishTimeoutMs: 5,
      completionDrainMs: 0,
      completionEchoGraceMs: 0,
    });
    const start = await pipeline.startInteractive(
      {
        command: 'node',
        expectedContextId: actor.snapshot.executionContextId,
        inputGrantMode: 'bounded',
      },
      fullContext,
    );
    if (!start.ok) throw new Error('expected start');
    const transactionId = (start.result.transaction as { id: string }).id;

    await expect(
      pipeline.finishInteractive(
        { transactionId, observedCursor: start.result.nextCursor as string },
        fullContext,
      ),
    ).resolves.toMatchObject({ ok: true, result: { status: 'unknown' } });
    await expect(pipeline.interrupt({ transactionId }, fullContext)).resolves.toMatchObject({
      ok: false,
      error: 'TRANSACTION_NOT_FOUND',
    });
    expect(backend.interrupted).toBe(0);
    await pipeline.clear();
    actor.dispose();
  });

  it('maps uncertain interactive startup writes and releases the lease without retrying', async () => {
    const backend = createFakeTerminalBackend();
    const actor = new SessionActor('pipeline-start-unknown', backend, {
      title: 'test',
      terminalType: 'bash',
    });
    await actor.markPtyRunning();
    await actor.verifyEnvironment('posix', 'unix');
    const leases = new ExternalLeaseRegistry();
    const pipeline = new ExternalToolPipeline({
      actor,
      executor: new CommandExecutor(actor, { completionDrainMs: 0 }),
      leases,
    });
    backend.write = (data: string) => {
      backend.writes.push(data.slice(0, 4));
      throw new Error('backend write failed after a possible partial write');
    };
    const expectedContextId = actor.snapshot.executionContextId;

    await expect(
      pipeline.startInteractive(
        { command: 'sudo su -', expectedContextId, inputGrantMode: 'bounded' },
        fullContext,
      ),
    ).resolves.toMatchObject({ ok: false, error: 'INTERACTIVE_START_WRITE_UNKNOWN' });
    expect(pipeline.activeTransactionId).toBeUndefined();
    expect(leases.owner(actor.snapshot.id)).toBeUndefined();
    expect(actor.snapshot.executionContextId).not.toBe(expectedContextId);
    expect(actor.snapshot.environment.verificationStatus).toBe('unverified');
    expect(backend.writes).toEqual(['sudo']);
    await pipeline.clear();
    actor.dispose();
  });

  it('keeps transactional request deduplication ahead of context and grant checks', async () => {
    const { backend, actor, pipeline } = await createHarness();
    const start = await pipeline.startInteractive(
      {
        command: 'vim notes.txt',
        expectedContextId: actor.snapshot.executionContextId,
        inputGrantMode: 'one_shot',
      },
      fullContext,
    );
    if (!start.ok) throw new Error('expected start');
    const transactionId = (start.result.transaction as { id: string }).id;
    const grantId = start.result.inputGrantId as string;
    const request = input(transactionId, grantId, 'dedupe-after-terminal', ':wq\n');
    const first = await pipeline.input(request, fullContext);
    expect(first).toMatchObject({ ok: true });

    const observed = await pipeline.observe({}, fullContext);
    if (!observed.ok) throw new Error('expected observation');
    const finish = pipeline.finishInteractive(
      { transactionId, observedCursor: observed.result.nextCursor as string },
      fullContext,
    );
    await vi.waitFor(() => expect(backend.writes).toHaveLength(3));
    const nonce = completionNonce(backend.writes[2]!);
    backend.emitData(`\x1b]777;TA;${nonce};0\x07`);
    await expect(finish).resolves.toMatchObject({ ok: true, result: { status: 'completed' } });

    const replay = await pipeline.input(request, fullContext);
    expect(replay).toMatchObject({ ok: true, result: { sent: { textLength: 4 } } });
    expect(JSON.stringify(replay)).not.toContain(':wq');
    expect(backend.writes).toHaveLength(3);
    await pipeline.clear();
    actor.dispose();
  });

  it('rejects request IDs reused across input modes or grants', async () => {
    const { backend, actor, pipeline } = await createHarness();
    const start = await pipeline.startInteractive(
      {
        command: 'bash -i',
        expectedContextId: actor.snapshot.executionContextId,
        inputGrantMode: 'bounded',
      },
      fullContext,
    );
    if (!start.ok) throw new Error('expected start');
    const transactionId = (start.result.transaction as { id: string }).id;
    const grantId = start.result.inputGrantId as string;
    const first = await pipeline.input(
      input(transactionId, grantId, 'mode-conflict', 'one\n'),
      fullContext,
    );
    expect(first).toMatchObject({ ok: true });

    await expect(
      pipeline.input(
        {
          expectedContextId: actor.snapshot.executionContextId,
          inputRequestId: 'mode-conflict',
          keys: ['enter'],
        },
        fullContext,
      ),
    ).resolves.toMatchObject({ ok: false, error: 'POLICY_DENIED' });
    await expect(
      pipeline.input(
        input(transactionId, 'different-grant', 'mode-conflict', 'one\n'),
        fullContext,
      ),
    ).resolves.toMatchObject({ ok: false, error: 'POLICY_DENIED' });
    expect(backend.writes).toEqual(['bash -i\r', 'one\r']);
    await pipeline.clear();
    actor.dispose();
  });

  it('requires approval for interactive starts in managed mode and matches grant mode exactly', async () => {
    const { actor, pipeline } = await createHarness();
    const approvals: unknown[] = [];
    const managed = new ExternalToolPipeline({
      actor,
      executor: new CommandExecutor(actor, { completionDrainMs: 0 }),
      requestApproval: async (request) => {
        approvals.push(request);
        return 'allow_session';
      },
    });
    const command = 'sudo su -';
    const first = await managed.startInteractive(
      { command, expectedContextId: actor.snapshot.executionContextId, inputGrantMode: 'bounded' },
      { caller, mode: 'managed' },
    );
    expect(first).toMatchObject({ ok: true });
    expect(approvals).toHaveLength(1);
    expect(approvals[0]).toMatchObject({
      command,
      kind: 'interactive',
      inputGrantMode: 'bounded',
      inputLimits: { maxCalls: 256, maxBytes: 256 * 1024 },
    });
    expect(JSON.stringify(approvals[0])).not.toContain('password');
    if (!first.ok) throw new Error('expected first interactive start');
    const firstTransactionId = (first.result.transaction as { id: string }).id;
    await expect(
      managed.interrupt({ transactionId: firstTransactionId }, { caller, mode: 'managed' }),
    ).resolves.toMatchObject({
      ok: true,
      result: { status: 'interrupted' },
    });
    await actor.verifyEnvironment('posix', 'unix');

    const second = await managed.startInteractive(
      { command, expectedContextId: actor.snapshot.executionContextId, inputGrantMode: 'bounded' },
      { caller, mode: 'managed' },
    );
    expect(second).toMatchObject({ ok: true });
    expect(approvals).toHaveLength(1);
    if (!second.ok) throw new Error('expected second interactive start');
    const secondTransactionId = (second.result.transaction as { id: string }).id;
    await expect(
      managed.interrupt({ transactionId: secondTransactionId }, { caller, mode: 'managed' }),
    ).resolves.toMatchObject({ ok: true, result: { status: 'interrupted' } });
    await actor.verifyEnvironment('posix', 'unix');

    const third = await managed.startInteractive(
      { command, expectedContextId: actor.snapshot.executionContextId, inputGrantMode: 'one_shot' },
      { caller, mode: 'managed' },
    );
    expect(third).toMatchObject({ ok: true });
    expect(approvals).toHaveLength(2);
    await managed.clear();
    await pipeline.clear();
    actor.dispose();
  });

  it('keeps full-mode input responses free of the submitted text while redacting output', async () => {
    const { backend, actor, pipeline } = await createHarness();
    const start = await pipeline.startInteractive(
      {
        command: 'sudo -S id',
        expectedContextId: actor.snapshot.executionContextId,
        inputGrantMode: 'one_shot',
      },
      fullContext,
    );
    if (!start.ok) throw new Error('expected start');
    const transactionId = (start.result.transaction as { id: string }).id;
    const grantId = start.result.inputGrantId as string;
    backend.emitData('super-secret-value\r\n');
    await flushActor();
    const result = await pipeline.input(
      input(transactionId, grantId, 'secret-input', 'super-secret-value\n'),
      fullContext,
    );
    expect(result).toMatchObject({ ok: true, result: { sent: { textLength: 19 } } });
    expect(JSON.stringify(result)).not.toContain('super-secret-value');
    expect(JSON.stringify(result)).toContain('[REDACTED]');
    await pipeline.clear();
    actor.dispose();
  });

  it('expires interactive transactions and grants after the configured idle timeout', async () => {
    vi.useFakeTimers();
    try {
      const { backend, actor, pipeline } = await createPipelineWithInteractiveOptions({
        idleTimeoutMs: 20,
        finishTimeoutMs: 100,
        completionDrainMs: 0,
        completionEchoGraceMs: 0,
      });
      const start = await pipeline.startInteractive(
        {
          command: 'bash -i',
          expectedContextId: actor.snapshot.executionContextId,
          inputGrantMode: 'bounded',
        },
        fullContext,
      );
      if (!start.ok) throw new Error('expected start');
      await vi.advanceTimersByTimeAsync(20);
      await expect(
        pipeline.wait(
          { transactionId: (start.result.transaction as { id: string }).id },
          fullContext,
        ),
      ).resolves.toMatchObject({ ok: true, result: { status: 'unknown' } });
      expect(backend.writes).toEqual(['bash -i\r']);
      await pipeline.clear();
      actor.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});
