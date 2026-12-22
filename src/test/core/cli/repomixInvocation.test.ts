import * as assert from 'assert';
import {
  buildRepomixInvocation,
  detectPackageManager,
  extractMarkedPath,
  resetLoginShellPathCache,
} from '../../../core/cli/repomixInvocation.js';

suite('repomixInvocation', () => {
  setup(() => {
    resetLoginShellPathCache();
  });

  teardown(() => {
    resetLoginShellPathCache();
  });

  test('uses npm exec with "." target and shell-free node.exe on Windows (#35)', () => {
    const files = new Set([
      'C:\\Program Files\\nodejs\\npm.cmd',
      'C:\\Program Files\\nodejs\\node.exe',
      'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js',
    ]);

    const invocation = buildRepomixInvocation(
      'j:\\path\\to\\workspace-root',
      ['--output', 'j:\\path\\to\\workspace-root\\repomix-output.xml', '--include', 'pom.xml'],
      {
        platform: 'win32',
        env: { Path: 'C:\\Windows\\System32;C:\\Program Files\\nodejs' },
        existsSync: p => files.has(p),
        isExecutable: p => files.has(p),
        readdirSync: () => [],
        probeShellPath: () => undefined,
      }
    );

    assert.strictEqual(invocation.shell, false);
    assert.strictEqual(invocation.command, 'C:\\Program Files\\nodejs\\node.exe');
    assert.strictEqual(invocation.cwd, 'j:\\path\\to\\workspace-root');
    assert.deepStrictEqual(invocation.args, [
      'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js',
      'exec',
      '--yes',
      '--',
      'repomix@latest',
      '.',
      '--output',
      'j:\\path\\to\\workspace-root\\repomix-output.xml',
      '--include',
      'pom.xml',
    ]);
  });

  test('quotes cmd.exe arguments on Windows fallback when sibling node.exe is absent', () => {
    const files = new Set(['C:\\custom\\npm.cmd']);

    const invocation = buildRepomixInvocation(
      'j:\\my workspace',
      ['--output', 'j:\\my workspace\\repomix-output.xml', '--header-text', 'dir\\with "quotes"\\'],
      {
        platform: 'win32',
        env: { Path: 'C:\\custom' },
        existsSync: p => files.has(p),
        isExecutable: p => files.has(p),
        readdirSync: () => [],
        probeShellPath: () => undefined,
      }
    );

    assert.strictEqual(invocation.shell, true);
    assert.strictEqual(invocation.command, 'C:\\custom\\npm.cmd');
    assert.deepStrictEqual(invocation.args, [
      'exec',
      '--yes',
      '--',
      'repomix@latest',
      '.',
      '--output',
      '"j:\\my workspace\\repomix-output.xml"',
      '--header-text',
      '"dir\\with \\"quotes\\"\\\\"',
    ]);
  });

  test('detects pnpm-lock.yaml in cwd or parent monorepo root and uses pnpm dlx (#17)', () => {
    const files = new Set(['/workspace/monorepo/pnpm-lock.yaml', '/usr/local/bin/pnpm', '/usr/local/bin/node']);

    assert.strictEqual(
      detectPackageManager('/workspace/monorepo/apps/web', p => files.has(p), 'linux'),
      'pnpm'
    );

    const invocation = buildRepomixInvocation('/workspace/monorepo/apps/web', ['--style', 'xml'], {
      platform: 'linux',
      env: { PATH: '/usr/local/bin:/usr/bin' },
      existsSync: p => files.has(p),
      isExecutable: p => files.has(p),
      readdirSync: () => [],
      probeShellPath: () => undefined,
    });

    assert.strictEqual(invocation.shell, false);
    assert.strictEqual(invocation.command, '/usr/local/bin/pnpm');
    assert.deepStrictEqual(invocation.args, ['dlx', 'repomix@latest', '.', '--style', 'xml']);
  });

  test('falls back to npm exec when pnpm-lock.yaml exists but pnpm binary is unavailable (#17)', () => {
    const files = new Set(['/workspace/app/pnpm-lock.yaml', '/usr/local/bin/npm', '/usr/local/bin/node']);

    const invocation = buildRepomixInvocation('/workspace/app', ['--style', 'xml'], {
      platform: 'linux',
      env: { PATH: '/usr/local/bin:/usr/bin' },
      existsSync: p => files.has(p),
      isExecutable: p => files.has(p),
      readdirSync: () => [],
      probeShellPath: () => undefined,
    });

    assert.strictEqual(invocation.command, '/usr/local/bin/npm');
    assert.deepStrictEqual(invocation.args, [
      'exec',
      '--yes',
      '--',
      'repomix@latest',
      '.',
      '--style',
      'xml',
    ]);
  });

  test('prefers package-lock.json when closer than an ancestor pnpm-lock.yaml', () => {
    const files = new Set(['/workspace/pnpm-lock.yaml', '/workspace/subpkg/package-lock.json']);
    assert.strictEqual(
      detectPackageManager('/workspace/subpkg', p => files.has(p), 'linux'),
      'npm'
    );
  });

  test('resolves npm from login shell and nvm directories when VS Code PATH is stripped (#15)', () => {
    const nvmBin = '/Users/dev/.nvm/versions/node/v22.14.0/bin';
    const olderNvmBin = '/Users/dev/.nvm/versions/node/v20.11.0/bin';
    const files = new Set([
      nvmBin,
      olderNvmBin,
      `${nvmBin}/npm`,
      `${nvmBin}/node`,
      `${olderNvmBin}/npm`,
      `${olderNvmBin}/node`,
    ]);

    const invocation = buildRepomixInvocation('/Users/dev/project', ['--style', 'plain'], {
      platform: 'darwin',
      homeDir: '/Users/dev',
      env: { PATH: '/usr/bin:/bin', SHELL: '/bin/zsh' },
      existsSync: p => files.has(p),
      isExecutable: p => files.has(p),
      readdirSync: dir =>
        dir === '/Users/dev/.nvm/versions/node' ? ['v20.11.0', 'v22.14.0'] : [],
      probeShellPath: () => undefined,
    });

    assert.strictEqual(invocation.shell, false);
    assert.strictEqual(invocation.command, `${nvmBin}/npm`);
    assert.ok(invocation.env.PATH?.includes(nvmBin));
    assert.deepStrictEqual(invocation.args, [
      'exec',
      '--yes',
      '--',
      'repomix@latest',
      '.',
      '--style',
      'plain',
    ]);
  });

  test('extracts login shell PATH ignoring shell startup banner noise (#15)', () => {
    const noisyOutput =
      'Welcome to zsh!\nLoaded nvm v22\n__REPOMIX_PATH_START__/Users/dev/.nvm/versions/node/v22.14.0/bin:/usr/bin__REPOMIX_PATH_END__\nbye\n';
    assert.strictEqual(
      extractMarkedPath(noisyOutput),
      '/Users/dev/.nvm/versions/node/v22.14.0/bin:/usr/bin'
    );
  });

  test('enriches PATH via login shell probe when npm is only configured in shell profile (#15)', () => {
    const customBin = '/custom/node/bin';
    const files = new Set([`${customBin}/npm`, `${customBin}/node`]);
    const probedCalls: string[][] = [];

    const invocation = buildRepomixInvocation('/Users/dev/project', [], {
      platform: 'darwin',
      homeDir: '/Users/dev',
      env: { PATH: '/usr/bin:/bin', SHELL: '/bin/zsh' },
      existsSync: p => files.has(p),
      isExecutable: p => files.has(p),
      readdirSync: () => [],
      probeShellPath: (_shell, args) => {
        probedCalls.push(args);
        if (args.includes('-i')) {
          return `${customBin}:/usr/bin:/bin`;
        }
        return '/usr/bin:/bin';
      },
    });

    assert.strictEqual(probedCalls.length, 2);
    assert.strictEqual(invocation.command, `${customBin}/npm`);
    assert.ok(invocation.env.PATH?.includes(customBin));
  });

  test('runs pnpm.cmd via node.exe shell-free on Windows when pnpm.cjs is present', () => {
    const files = new Set([
      'D:\\repo\\pnpm-lock.yaml',
      'C:\\Users\\dev\\AppData\\Roaming\\npm\\pnpm.cmd',
      'C:\\Users\\dev\\AppData\\Roaming\\npm\\node_modules\\pnpm\\bin\\pnpm.cjs',
      'C:\\Program Files\\nodejs\\node.exe',
    ]);

    const invocation = buildRepomixInvocation('D:\\repo', ['--style', 'xml'], {
      platform: 'win32',
      env: { Path: 'C:\\Users\\dev\\AppData\\Roaming\\npm;C:\\Program Files\\nodejs' },
      existsSync: p => files.has(p),
      isExecutable: p => files.has(p),
      readdirSync: () => [],
      probeShellPath: () => undefined,
    });

    assert.strictEqual(invocation.shell, false);
    assert.strictEqual(invocation.command, 'C:\\Program Files\\nodejs\\node.exe');
    assert.deepStrictEqual(invocation.args, [
      'C:\\Users\\dev\\AppData\\Roaming\\npm\\node_modules\\pnpm\\bin\\pnpm.cjs',
      'dlx',
      'repomix@latest',
      '.',
      '--style',
      'xml',
    ]);
  });

  test('probes interactive login shell for pnpm even after an earlier npm login probe succeeded', () => {
    const loginBin = '/opt/node/bin';
    const interactiveBin = '/Users/dev/.local/share/pnpm-custom';
    const files = new Set([
      '/repo-pnpm/pnpm-lock.yaml',
      `${loginBin}/npm`,
      `${loginBin}/node`,
      `${interactiveBin}/pnpm`,
    ]);
    const probedArgs: string[][] = [];

    const probeShellPath = (_shell: string, args: string[]) => {
      probedArgs.push(args);
      if (args.includes('-i')) {
        return `${interactiveBin}:${loginBin}:/usr/bin`;
      }
      return `${loginBin}:/usr/bin`;
    };

    const npmInvocation = buildRepomixInvocation('/repo-npm', [], {
      platform: 'darwin',
      homeDir: '/Users/dev',
      env: { PATH: '/usr/bin:/bin', SHELL: '/bin/zsh' },
      existsSync: p => files.has(p),
      isExecutable: p => files.has(p),
      readdirSync: () => [],
      probeShellPath,
    });
    assert.strictEqual(npmInvocation.command, `${loginBin}/npm`);
    assert.strictEqual(probedArgs.length, 1);

    const pnpmInvocation = buildRepomixInvocation('/repo-pnpm', [], {
      platform: 'darwin',
      homeDir: '/Users/dev',
      env: { PATH: '/usr/bin:/bin', SHELL: '/bin/zsh' },
      existsSync: p => files.has(p),
      isExecutable: p => files.has(p),
      readdirSync: () => [],
      probeShellPath,
    });
    assert.strictEqual(pnpmInvocation.command, `${interactiveBin}/pnpm`);
    assert.strictEqual(probedArgs.length, 2);
  });
});
