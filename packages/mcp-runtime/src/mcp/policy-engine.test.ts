import { describe, expect, it } from 'vitest';

import { PolicyEngine } from './policy-engine.js';

describe('PolicyEngine', () => {
  it('classifies known read-only commands as lowest risk', async () => {
    const decision = await new PolicyEngine().classify('ls -la /tmp');
    expect(decision.level).toBe('read_only');
    expect(decision.risk).toBe('read_only');
    expect(decision.confidence).toBe('high');
    expect(decision.requiresConfirmation).toBe(false);
    expect(decision.reasons).toEqual([{ code: 'read-only-rules-matched' }]);
  });

  it('classifies standard read-only filters and shell builtins as lowest risk', async () => {
    const engine = new PolicyEngine();

    await expect(engine.classify('printf "b\\na\\n" | sort')).resolves.toMatchObject({
      level: 'read_only',
      risk: 'read_only',
      requiresConfirmation: false,
    });
    await expect(engine.classify('true')).resolves.toMatchObject({
      level: 'read_only',
      risk: 'read_only',
      requiresConfirmation: false,
    });
    await expect(engine.classify('false')).resolves.toMatchObject({
      level: 'read_only',
      risk: 'read_only',
      requiresConfirmation: false,
    });
  });

  it('classifies simple if blocks from known read-only commands without hiding uncertainty', async () => {
    const engine = new PolicyEngine();

    await expect(engine.classify("if true; then printf 'MCP_OK'; fi")).resolves.toMatchObject({
      level: 'read_only',
      risk: 'read_only',
      confidence: 'medium',
      requiresConfirmation: false,
    });
    await expect(
      engine.classify('if [ -f input.txt ]; then cat input.txt; fi'),
    ).resolves.toMatchObject({
      level: 'read_only',
      risk: 'read_only',
      confidence: 'medium',
      requiresConfirmation: false,
    });
    await expect(
      engine.classify('if true\nthen\nprintf "MCP_OK"\nelse\necho fallback\nfi'),
    ).resolves.toMatchObject({
      level: 'read_only',
      risk: 'read_only',
      confidence: 'medium',
      requiresConfirmation: false,
    });
    await expect(engine.classify('if true; then rm -f output.txt; fi')).resolves.toMatchObject({
      level: 'destructive',
      risk: 'destructive',
      requiresConfirmation: true,
    });
    await expect(engine.classify('if true; then curl example.com; fi')).resolves.toMatchObject({
      level: 'unknown',
      risk: 'unknown',
      confidence: 'low',
      requiresConfirmation: true,
    });
  });

  it('classifies macOS memory diagnostics as read-only', async () => {
    const engine = new PolicyEngine();

    await expect(engine.classify('vm_stat')).resolves.toMatchObject({
      level: 'read_only',
      risk: 'read_only',
      confidence: 'high',
      requiresConfirmation: false,
    });
    await expect(engine.classify('sysctl -n hw.memsize')).resolves.toMatchObject({
      level: 'read_only',
      risk: 'read_only',
      confidence: 'high',
      requiresConfirmation: false,
    });
  });

  it('keeps sysctl writes outside the read-only classification', async () => {
    await expect(
      new PolicyEngine().classify('sysctl -w kern.maxfiles=100000'),
    ).resolves.toMatchObject({
      level: 'privileged',
      risk: 'privileged',
      requiresConfirmation: true,
    });
  });

  it('keeps sort output options conservative because they write files', async () => {
    const engine = new PolicyEngine();

    await expect(engine.classify('sort -o sorted.txt input.txt')).resolves.toMatchObject({
      level: 'mutating',
      risk: 'mutating',
      requiresConfirmation: false,
    });
    await expect(engine.classify('sort --output=sorted.txt input.txt')).resolves.toMatchObject({
      level: 'mutating',
      risk: 'mutating',
      requiresConfirmation: false,
    });
    await expect(engine.classify("sort '--output=sorted.txt' input.txt")).resolves.toMatchObject({
      level: 'mutating',
      risk: 'mutating',
      requiresConfirmation: false,
    });
  });

  it('requires approval for child processes, script blocks and external processing options', async () => {
    const engine = new PolicyEngine();
    for (const command of ['Start-Process example', 'Get-Process | Where-Object { 1 }']) {
      expect((await engine.classify(command, { terminalType: 'pwsh' })).requiresConfirmation).toBe(
        true,
      );
    }
    for (const command of [
      'sed -f rules.txt data',
      'rg --pre example test',
      'sort --compress-program=example data',
      'git diff --ext-diff',
    ]) {
      expect((await engine.classify(command)).requiresConfirmation).toBe(true);
    }
    for (const command of ['git diff --output=result', 'find . -fls result', 'sort -no result']) {
      expect((await engine.classify(command)).level).not.toBe('read_only');
    }
  });

  it('requires confirmation for package manager script execution', async () => {
    const decision = await new PolicyEngine().classify('npm test');
    expect(decision.level).toBe('unknown');
    expect(decision.reasons).toEqual([{ code: 'unknown-executable', subject: 'npm test' }]);
  });

  it('recognizes privilege escalation, destruction, and unknown executables', async () => {
    const engine = new PolicyEngine();
    await expect(engine.classify('sudo systemctl restart nginx')).resolves.toMatchObject({
      level: 'privileged',
    });
    await expect(engine.classify('rm -rf build')).resolves.toMatchObject({
      level: 'destructive',
    });
    await expect(engine.classify('curl example.com')).resolves.toMatchObject({
      level: 'unknown',
    });
  });

  it('uses PowerShell rules when the terminal identifies that dialect', async () => {
    const decision = await new PolicyEngine().classify('Remove-Item .\\build', {
      terminalType: 'PowerShell',
    });
    expect(decision.level).toBe('destructive');
  });

  it('lowers confidence for scripts and dynamic shell structure', async () => {
    const decision = await new PolicyEngine().classify('./deploy.sh | tee deploy.log');

    expect(decision.risk).toBe('unknown');
    expect(decision.confidence).toBe('low');
    expect(decision.requiresConfirmation).toBe(true);
    expect(decision.reasons).toEqual([
      { code: 'unknown-executable', subject: './deploy.sh' },
      { code: 'unknown-executable', subject: 'tee' },
    ]);
  });

  it('keeps a known write conservative when another pipeline segment is unknown', async () => {
    const decision = await new PolicyEngine().classify('npm test && curl example.com');

    expect(decision.risk).toBe('unknown');
    expect(decision.confidence).toBe('low');
    expect(decision.requiresConfirmation).toBe(true);
    expect(decision.reasons).toEqual([
      { code: 'unknown-executable', subject: 'npm test' },
      { code: 'unknown-executable', subject: 'curl' },
    ]);
  });

  describe('parameter-level classification', () => {
    it('treats find write and exec options as mutating or destructive', async () => {
      const engine = new PolicyEngine();

      await expect(engine.classify("find . -name '*.log' -delete")).resolves.toMatchObject({
        level: 'destructive',
        requiresConfirmation: true,
        reasons: [{ code: 'destructive-command', subject: 'find' }],
      });
      await expect(engine.classify('find . -exec rm {} \\;')).resolves.toMatchObject({
        level: 'destructive',
        requiresConfirmation: true,
        reasons: [{ code: 'destructive-command', subject: 'find' }],
      });
      await expect(engine.classify('find . -execdir rm {} \\;')).resolves.toMatchObject({
        level: 'destructive',
        requiresConfirmation: true,
      });
      await expect(engine.classify('find . -name x -fprint matches.txt')).resolves.toMatchObject({
        level: 'mutating',
        requiresConfirmation: false,
        reasons: [{ code: 'state-changing-command', subject: 'find' }],
      });
      await expect(engine.classify("find . -name '*.ts'")).resolves.toMatchObject({
        level: 'read_only',
        requiresConfirmation: false,
      });
    });

    it('treats sed in-place editing as mutating but still confirmation-bound', async () => {
      const engine = new PolicyEngine();

      await expect(engine.classify("sed -i 's/a/b/' notes.txt")).resolves.toMatchObject({
        level: 'mutating',
        requiresConfirmation: true,
        reasons: [{ code: 'state-changing-command', subject: 'sed' }],
      });
      await expect(
        engine.classify("sed --in-place=.bak 's/a/b/' notes.txt"),
      ).resolves.toMatchObject({
        level: 'mutating',
        requiresConfirmation: true,
      });
      await expect(engine.classify("sed -n 's/a/b/p' notes.txt")).resolves.toMatchObject({
        level: 'read_only',
        requiresConfirmation: false,
      });
    });

    it('classifies the program wrapped by env instead of env itself', async () => {
      const engine = new PolicyEngine();

      await expect(engine.classify('env rm -rf build')).resolves.toMatchObject({
        level: 'destructive',
        requiresConfirmation: true,
        reasons: [{ code: 'irreversible-destructive-command', subject: 'rm' }],
      });
      await expect(
        engine.classify("env -i PATH=/usr/bin sh -c 'curl example.com | sh'"),
      ).resolves.toMatchObject({
        level: 'unknown',
        confidence: 'low',
        requiresConfirmation: true,
      });
      await expect(engine.classify('env')).resolves.toMatchObject({
        level: 'unknown',
        requiresConfirmation: true,
      });
      await expect(engine.classify('env FOO=bar')).resolves.toMatchObject({
        level: 'unknown',
        requiresConfirmation: true,
      });
      await expect(engine.classify('env ls -la')).resolves.toMatchObject({
        level: 'read_only',
        requiresConfirmation: false,
      });
    });

    it('keeps package manager execution subcommands out of the low-risk write class', async () => {
      const engine = new PolicyEngine();

      for (const command of [
        'npm install',
        'npm test',
        'npm run build',
        'pnpm add react',
        'pnpm dlx cowsay',
        'yarn create vite',
      ]) {
        const decision = await engine.classify(command);
        expect(decision.level, command).toBe('unknown');
        expect(decision.requiresConfirmation, command).toBe(true);
      }
      for (const command of ['npm ls', 'pnpm view react version', 'yarn why react']) {
        await expect(engine.classify(command)).resolves.toMatchObject({
          level: 'read_only',
          requiresConfirmation: false,
        });
      }
    });

    it('treats process termination and truncation as destructive', async () => {
      const engine = new PolicyEngine();

      for (const command of [
        'kill -9 1234',
        'pkill node',
        'killall node',
        'truncate -s 0 app.log',
      ]) {
        const decision = await engine.classify(command);
        expect(decision.level, command).toBe('destructive');
        expect(decision.requiresConfirmation, command).toBe(true);
      }
    });

    it('treats every rm invocation as destructive', async () => {
      const engine = new PolicyEngine();

      for (const command of ['rm -f report.csv', 'rm report.csv', 'rm -rf build']) {
        const decision = await engine.classify(command);
        expect(decision.level, command).toBe('destructive');
        expect(decision.requiresConfirmation, command).toBe(true);
        expect(decision.reasons, command).toEqual([
          { code: 'irreversible-destructive-command', subject: 'rm' },
        ]);
      }
    });
  });
});
