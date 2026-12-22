import * as vscode from 'vscode';
import { runRepomix, defaultRunRepomixDeps } from './runRepomix.js';
import {
  getCwd,
  MultipleWorkspaceFoldersError,
  OutsideWorkspaceError,
  resolveWorkspaceForUris,
} from '../config/getCwd.js';
import { logger } from '../shared/logger.js';
import { showTempNotification } from '../shared/showTempNotification.js';
import { RepomixConfigFile } from '../config/configSchema.js';

export async function runRepomixOnSelectedFiles(
  uris: vscode.Uri[],
  overrideConfig: RepomixConfigFile = {}
) {
  if (!uris || uris.length === 0) {
    logger.both.info('No files selected');
    showTempNotification('No files selected to run this command! :)');
    return;
  }

  let cwd: string;
  let selectedFiles: string[];
  let resolvedFromWorkspaceFolder: boolean;

  try {
    ({ cwd, relativePaths: selectedFiles, resolvedFromWorkspaceFolder } = resolveWorkspaceForUris(
      uris,
      () => getCwd()
    ));
  } catch (error) {
    if (error instanceof MultipleWorkspaceFoldersError || error instanceof OutsideWorkspaceError) {
      logger.both.error(error.message);
      vscode.window.showErrorMessage(error.message);
      return;
    }
    throw error;
  }

  logger.both.info(`Running repomix on selected files: ${selectedFiles.join(', ')}`);

  const finalOverrideConfig: RepomixConfigFile = {
    ...overrideConfig,
    ...(selectedFiles.length > 0 ? { include: selectedFiles } : {}),
  };

  await runRepomix({
    ...defaultRunRepomixDeps,
    ...(resolvedFromWorkspaceFolder ? { getCwd: () => cwd } : {}),
    mergeConfigOverride: finalOverrideConfig,
  });
}
