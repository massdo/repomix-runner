import * as vscode from 'vscode';
import * as path from 'path';
import { logger } from '../shared/logger.js';
import {
  mergeConfigs,
  readRepomixFileConfig,
  readRepomixRunnerVscodeConfig,
} from '../config/configLoader.js';
import { getCwd } from '../config/getCwd.js';
import { copyToClipboard } from '../core/files/copyToClipboard.js';
import { cleanOutputFile } from '../core/files/cleanOutputFile.js';
import { buildCliArgs } from '../core/cli/cliFlagsBuilder.js';
import { buildRepomixInvocation, execRepomixProcess } from '../core/cli/repomixInvocation.js';
import { showTempNotification } from '../shared/showTempNotification.js';
import { tempDirManager, TempDirManager } from '../core/files/tempDirManager.js';
import { MergedConfig, RepomixConfigFile } from '../config/configSchema.js';

let isRunning = false;

export type RunRepomixDeps = {
  tempDirManager: TempDirManager;
  getCwd: typeof getCwd;
  copyToClipboard: typeof copyToClipboard;
  cleanOutputFile: typeof cleanOutputFile;
  readRepomixRunnerVscodeConfig: typeof readRepomixRunnerVscodeConfig;
  readRepomixFileConfig: typeof readRepomixFileConfig;
  mergeConfigs: typeof mergeConfigs;
  buildCliArgs: typeof buildCliArgs;
  buildRepomixInvocation: typeof buildRepomixInvocation;
  execRepomixProcess: typeof execRepomixProcess;
  mergeConfigOverride: RepomixConfigFile | null;
};

export const defaultRunRepomixDeps: RunRepomixDeps = {
  tempDirManager,
  getCwd,
  copyToClipboard,
  cleanOutputFile,
  readRepomixRunnerVscodeConfig,
  readRepomixFileConfig,
  mergeConfigs,
  buildCliArgs,
  buildRepomixInvocation,
  execRepomixProcess,
  mergeConfigOverride: null,
} as const;

export async function runRepomix(deps: RunRepomixDeps = defaultRunRepomixDeps): Promise<void> {
  if (isRunning) {
    return;
  }
  isRunning = true;

  try {
    const cwd = deps.getCwd();

    const vscodeConfig = deps.readRepomixRunnerVscodeConfig();
    logger.setVerbose(vscodeConfig.runner.verbose);

    const configFile = await deps.readRepomixFileConfig(cwd);
    if (!configFile) {
      logger.both.debug('No root repomix.config.json file found');
    }

    const config = await deps.mergeConfigs(cwd, configFile, vscodeConfig, deps.mergeConfigOverride);

    const cliArgs = deps.buildCliArgs(config);
    const invocation = deps.buildRepomixInvocation(config.cwd, cliArgs);

    logger.both.debug('config: \n', config);
    logger.both.debug('cmd: \n', `${invocation.command} ${invocation.args.join(' ')}`);
    logger.both.debug('cwd: \n', cwd);
    const cmdPromise = deps.execRepomixProcess(invocation);

    showTempNotification(`⚙️ Running Repomix in "${path.basename(cwd)}" please wait ...`, {
      promise: cmdPromise,
    });

    const { stderr, stdout } = await cmdPromise;

    if (stdout) {
      logger.both.info('stdout: \n', stdout);
    }

    // A successful run can still write to stderr (npm/pnpm notices, node warnings,
    // download progress). execRepomixProcess already rejects on a non-zero exit code,
    // so stderr alone must not fail the run. See issue #40.
    if (stderr) {
      logger.both.warn('stderr: \n', stderr);
    }

    const tmpFilePath = path.join(
      deps.tempDirManager.getTempDir(),
      `${Date.now().toString().slice(-3)}_${path.basename(config.output.filePath)}`
    );

    if (config.output.copyToClipboard && config.runner.copyMode === 'file') {
      await deps.copyToClipboard(config.output.filePath, tmpFilePath);
    }

    const notifContent = generateNotifContent(cwd, config);

    showTempNotification(notifContent, {
      duration: 15000,
      cancellable: true,
    });

    if (!config.runner.keepOutputFile) {
      await deps.cleanOutputFile(config.output.filePath);
    }

    tempDirManager.cleanupFile(tmpFilePath).catch(error => {
      logger.both.error('Error cleaning up temp file:', error);
    });

    isRunning = false;
  } catch (error: any) {
    logger.both.error(error);
    vscode.window.showErrorMessage(error.message);
    isRunning = false;
    throw error;
  }
}

function generateNotifContent(cwd: string, config: MergedConfig): string {
  let message = `✅ Repomix successfully executed in "${path.basename(config.cwd)}"`;

  if (config.output.copyToClipboard && config.runner.copyMode === 'file') {
    message += `, ✅ output Copied to clipboard as File`;
  }

  if (config.output.copyToClipboard && config.runner.copyMode === 'content') {
    message += `, ✅ output Copied to clipboard as raw Text`;
  }

  if (config.runner.keepOutputFile) {
    message += ` ➡️ output path: "${path.relative(cwd, config.output.filePath)}"`;
  }

  return message;
}
