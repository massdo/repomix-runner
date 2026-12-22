import { execFile, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

const PATH_MARKER_START = '__REPOMIX_PATH_START__';
const PATH_MARKER_END = '__REPOMIX_PATH_END__';
const MAX_OUTPUT_BUFFER = 10 * 1024 * 1024;
const SHELL_PROBE_TIMEOUT_MS = 3000;

export type PackageManager = 'npm' | 'pnpm';

export type RepomixInvocation = {
  command: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  shell: boolean;
};

export type InvocationSystem = {
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  homeDir: string;
  existsSync: (targetPath: string) => boolean;
  isExecutable: (targetPath: string) => boolean;
  readdirSync: (dirPath: string) => string[];
  probeShellPath: (shell: string, args: string[], env: NodeJS.ProcessEnv) => string | undefined;
};

type ShellPathCacheEntry = {
  login?: string | null;
  interactive?: string | null;
};

const loginShellPathCache = new Map<string, ShellPathCacheEntry>();

export function resetLoginShellPathCache(): void {
  loginShellPathCache.clear();
}

function defaultIsExecutable(targetPath: string): boolean {
  try {
    fs.accessSync(targetPath, fs.constants.X_OK);
    return fs.statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function defaultReaddirSync(dirPath: string): string[] {
  try {
    return fs.readdirSync(dirPath);
  } catch {
    return [];
  }
}

export function extractMarkedPath(output: string): string | undefined {
  const start = output.indexOf(PATH_MARKER_START);
  if (start === -1) {
    return undefined;
  }
  const valueStart = start + PATH_MARKER_START.length;
  const end = output.indexOf(PATH_MARKER_END, valueStart);
  if (end === -1) {
    return undefined;
  }
  const value = output.slice(valueStart, end).trim();
  return value.length > 0 ? value : undefined;
}

function defaultProbeShellPath(
  shell: string,
  args: string[],
  env: NodeJS.ProcessEnv
): string | undefined {
  try {
    const result = spawnSync(shell, args, {
      encoding: 'utf8',
      timeout: SHELL_PROBE_TIMEOUT_MS,
      stdio: ['ignore', 'pipe', 'ignore'],
      env,
    });
    if (result.error || typeof result.stdout !== 'string') {
      return undefined;
    }
    return extractMarkedPath(result.stdout);
  } catch {
    return undefined;
  }
}

function getDefaultSystem(): InvocationSystem {
  return {
    platform: process.platform,
    env: process.env,
    homeDir: os.homedir(),
    existsSync: fs.existsSync,
    isExecutable: defaultIsExecutable,
    readdirSync: defaultReaddirSync,
    probeShellPath: defaultProbeShellPath,
  };
}

function pathModuleFor(platform: NodeJS.Platform): typeof path.posix | typeof path.win32 {
  return platform === 'win32' ? path.win32 : path.posix;
}

function getPathEnvKey(env: NodeJS.ProcessEnv): string {
  if ('PATH' in env) {
    return 'PATH';
  }
  const found = Object.keys(env).find(key => key.toLowerCase() === 'path');
  return found ?? 'PATH';
}

export function detectPackageManager(
  cwd: string,
  existsSync: (targetPath: string) => boolean = fs.existsSync,
  platform: NodeJS.Platform = process.platform
): PackageManager {
  const p = pathModuleFor(platform);
  let dir = p.resolve(cwd);

  while (true) {
    const hasPnpmLock = existsSync(p.join(dir, 'pnpm-lock.yaml'));
    const hasNpmLock = existsSync(p.join(dir, 'package-lock.json'));
    if (hasPnpmLock && !hasNpmLock) {
      return 'pnpm';
    }
    if (hasNpmLock) {
      return 'npm';
    }
    const parent = p.dirname(dir);
    if (parent === dir) {
      return 'npm';
    }
    dir = parent;
  }
}

export function findExecutableInPath(
  name: string,
  envPath: string | undefined,
  platform: NodeJS.Platform,
  isExecutable: (targetPath: string) => boolean
): string | undefined {
  if (!envPath) {
    return undefined;
  }

  const p = pathModuleFor(platform);
  const sep = platform === 'win32' ? ';' : ':';
  const dirs = envPath
    .split(sep)
    .map(entry => entry.trim().replace(/^"|"$/g, ''))
    .filter(Boolean);

  const extensions = platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];

  for (const dir of dirs) {
    for (const ext of extensions) {
      const candidate = p.join(dir, `${name}${ext}`);
      if (isExecutable(candidate)) {
        return candidate;
      }
    }
  }

  return undefined;
}

function parseSemverTuple(versionDir: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(versionDir);
  if (!match) {
    return null;
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemverDesc(a: string, b: string): number {
  const parsedA = parseSemverTuple(a);
  const parsedB = parseSemverTuple(b);
  if (!parsedA && !parsedB) {
    return b.localeCompare(a);
  }
  if (!parsedA) {
    return 1;
  }
  if (!parsedB) {
    return -1;
  }
  for (let i = 0; i < 3; i++) {
    if (parsedA[i] !== parsedB[i]) {
      return parsedB[i] - parsedA[i];
    }
  }
  return 0;
}

export function collectFallbackNodeBinDirs(
  system: Pick<InvocationSystem, 'platform' | 'env' | 'homeDir' | 'existsSync' | 'readdirSync'>
): string[] {
  if (system.platform === 'win32') {
    return [];
  }

  const p = path.posix;
  const candidates: string[] = [];

  if (system.env.NVM_BIN) {
    candidates.push(system.env.NVM_BIN);
  }

  const nvmDir = system.env.NVM_DIR || p.join(system.homeDir, '.nvm');
  const nvmVersionsDir = p.join(nvmDir, 'versions', 'node');
  const nvmVersions = [...system.readdirSync(nvmVersionsDir)].sort(compareSemverDesc);
  for (const version of nvmVersions) {
    candidates.push(p.join(nvmVersionsDir, version, 'bin'));
  }

  candidates.push(
    p.join(system.homeDir, '.volta', 'bin'),
    p.join(system.homeDir, '.fnm', 'current', 'bin'),
    p.join(system.homeDir, '.local', 'share', 'fnm', 'aliases', 'default', 'bin'),
    p.join(system.homeDir, 'Library', 'Application Support', 'fnm', 'aliases', 'default', 'bin'),
    p.join(system.homeDir, '.asdf', 'shims'),
    p.join(system.homeDir, '.local', 'share', 'mise', 'shims'),
    p.join(system.homeDir, '.nodenv', 'shims'),
    p.join(system.homeDir, '.local', 'share', 'pnpm'),
    p.join(system.homeDir, 'Library', 'pnpm'),
    '/opt/homebrew/bin',
    '/usr/local/bin'
  );

  return candidates.filter(dir => system.existsSync(dir));
}

function mergePathEntries(
  primary: string | undefined,
  extras: (string | undefined)[],
  sep: string
): string {
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const segment of [primary, ...extras]) {
    if (!segment) {
      continue;
    }
    for (const dir of segment.split(sep)) {
      const cleaned = dir.trim();
      if (cleaned && !seen.has(cleaned)) {
        seen.add(cleaned);
        ordered.push(cleaned);
      }
    }
  }

  return ordered.join(sep);
}

function resolveLoginShellPath(system: InvocationSystem, targetName: string): string | undefined {
  if (system.platform === 'win32') {
    return undefined;
  }

  const shell = system.env.SHELL || '/bin/sh';
  const printCmd = `printf '${PATH_MARKER_START}%s${PATH_MARKER_END}' "$PATH"`;
  let entry = loginShellPathCache.get(shell);
  if (!entry) {
    entry = {};
    loginShellPathCache.set(shell, entry);
  }

  if (entry.login === undefined) {
    entry.login = system.probeShellPath(shell, ['-l', '-c', printCmd], system.env) ?? null;
  }

  let probed = entry.login ?? undefined;
  const hasTargetAndNode = (candidatePath: string | undefined) =>
    Boolean(
      findExecutableInPath(targetName, candidatePath, system.platform, system.isExecutable) &&
        findExecutableInPath('node', candidatePath, system.platform, system.isExecutable)
    );

  if (!hasTargetAndNode(probed)) {
    if (entry.interactive === undefined) {
      entry.interactive =
        system.probeShellPath(shell, ['-i', '-l', '-c', printCmd], system.env) ?? null;
    }
    if (entry.interactive) {
      probed = mergePathEntries(probed, [entry.interactive], ':');
    }
  }

  return probed;
}

function quoteForCmdExe(arg: string): string {
  if (arg === '') {
    return '""';
  }
  if (!/[\s"&|<>^()%!]/.test(arg)) {
    return arg;
  }
  const escaped = arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1');
  return `"${escaped}"`;
}

function resolveWindowsNodeScript(
  pm: PackageManager,
  shimPath: string,
  envPath: string | undefined,
  system: Pick<InvocationSystem, 'existsSync' | 'isExecutable'>
): { nodeExe: string; scriptPath: string } | undefined {
  const dir = path.win32.dirname(shimPath);
  const candidateScripts =
    pm === 'npm'
      ? [path.win32.join(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js')]
      : [
          path.win32.join(dir, 'node_modules', 'pnpm', 'bin', 'pnpm.cjs'),
          path.win32.join(dir, 'node_modules', 'corepack', 'dist', 'pnpm.js'),
        ];

  const scriptPath = candidateScripts.find(candidate => system.existsSync(candidate));
  if (!scriptPath) {
    return undefined;
  }

  const siblingNode = path.win32.join(dir, 'node.exe');
  const nodeExe = system.existsSync(siblingNode)
    ? siblingNode
    : findExecutableInPath('node', envPath, 'win32', system.isExecutable);

  if (!nodeExe || !nodeExe.toLowerCase().endsWith('.exe')) {
    return undefined;
  }

  return { nodeExe, scriptPath };
}

export function buildRepomixInvocation(
  cwd: string,
  cliArgs: string[],
  overrides: Partial<InvocationSystem> = {}
): RepomixInvocation {
  const system: InvocationSystem = { ...getDefaultSystem(), ...overrides };
  const sep = system.platform === 'win32' ? ';' : ':';
  const pathKey = getPathEnvKey(system.env);
  let effectivePath = system.env[pathKey];

  const preferredPm = detectPackageManager(cwd, system.existsSync, system.platform);
  let selectedPm: PackageManager = preferredPm;
  let executable = findExecutableInPath(
    selectedPm,
    effectivePath,
    system.platform,
    system.isExecutable
  );

  const needsPosixPathEnrichment =
    system.platform !== 'win32' &&
    (!executable ||
      !findExecutableInPath('node', effectivePath, system.platform, system.isExecutable));

  if (needsPosixPathEnrichment) {
    const shellPath = resolveLoginShellPath(system, selectedPm);
    const fallbackDirs = collectFallbackNodeBinDirs(system);
    effectivePath = mergePathEntries(effectivePath, [shellPath, ...fallbackDirs], sep);
    executable = findExecutableInPath(
      selectedPm,
      effectivePath,
      system.platform,
      system.isExecutable
    );
  }

  if (!executable && selectedPm === 'pnpm') {
    selectedPm = 'npm';
    executable = findExecutableInPath(
      selectedPm,
      effectivePath,
      system.platform,
      system.isExecutable
    );
  }

  const env: NodeJS.ProcessEnv =
    effectivePath !== system.env[pathKey]
      ? { ...system.env, [pathKey]: effectivePath }
      : { ...system.env };

  const runnerArgs =
    selectedPm === 'pnpm'
      ? ['dlx', 'repomix@latest', '.', ...cliArgs]
      : ['exec', '--yes', '--', 'repomix@latest', '.', ...cliArgs];

  if (system.platform === 'win32') {
    if (executable) {
      const directNode = resolveWindowsNodeScript(selectedPm, executable, effectivePath, system);
      if (directNode) {
        return {
          command: directNode.nodeExe,
          args: [directNode.scriptPath, ...runnerArgs],
          cwd,
          env,
          shell: false,
        };
      }
    }

    const isDirectExe = Boolean(executable && executable.toLowerCase().endsWith('.exe'));
    if (isDirectExe && executable) {
      return {
        command: executable,
        args: runnerArgs,
        cwd,
        env,
        shell: false,
      };
    }

    const cmdCommand = executable ? quoteForCmdExe(executable) : selectedPm;
    return {
      command: cmdCommand,
      args: runnerArgs.map(quoteForCmdExe),
      cwd,
      env,
      shell: true,
    };
  }

  return {
    command: executable ?? selectedPm,
    args: runnerArgs,
    cwd,
    env,
    shell: false,
  };
}

export async function execRepomixProcess(
  invocation: RepomixInvocation
): Promise<{ stdout: string; stderr: string }> {
  const { stdout, stderr } = await execFileAsync(invocation.command, invocation.args, {
    cwd: invocation.cwd,
    env: invocation.env,
    shell: invocation.shell,
    windowsHide: true,
    maxBuffer: MAX_OUTPUT_BUFFER,
  });
  return { stdout: String(stdout), stderr: String(stderr) };
}
