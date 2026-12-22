import * as path from 'path';
import * as vscode from 'vscode';
import { BundleManager } from '../core/bundles/bundleManager';
import { fileAccess, normalizePathForStorage } from '../shared/files';
import { showTempNotification } from '../shared/showTempNotification';
import {
  mergeConfigs,
  readRepomixFileConfig,
  readRepomixRunnerVscodeConfig,
} from '../config/configLoader';
import { MergedConfig, RepomixConfigFile } from '../config/configSchema';

export function buildBundleConfig(cwd: string, globalConfig: MergedConfig): RepomixConfigFile {
  const { runner: _runner, cwd: _cwd, output, ...rest } = globalConfig;
  const portableFilePath = path.isAbsolute(output.filePath)
    ? normalizePathForStorage(path.relative(cwd, output.filePath))
    : normalizePathForStorage(output.filePath);
  const portableInstructionPath =
    output.instructionFilePath && path.isAbsolute(output.instructionFilePath)
      ? normalizePathForStorage(path.relative(cwd, output.instructionFilePath))
      : output.instructionFilePath;

  return {
    ...rest,
    output: {
      ...output,
      filePath: portableFilePath,
      instructionFilePath: portableInstructionPath,
    },
  };
}

export async function goToConfigFile(
  bundleId: string,
  deps: { cwd: string; bundleManager: BundleManager }
) {
  await deps.bundleManager.setActiveBundle(bundleId);
  const bundle = await deps.bundleManager.getBundle(bundleId);
  let { configPath } = bundle;

  if (!configPath) {
    const configFiles = await vscode.workspace.findFiles('.repomix/config/*repomix.config.json');
    const oldConfigFile = configFiles.find(
      file => path.basename(file.fsPath).split('-')[0] === bundle.name
    );
    let isUsingOldConfig: string | undefined;

    if (oldConfigFile) {
      isUsingOldConfig = await vscode.window.showInformationMessage(
        'Do you want to use the existing config file for this bundle? (in .repomix/config)',
        { modal: true },
        'Yes',
        'No'
      );

      if (isUsingOldConfig === 'Yes') {
        configPath = normalizePathForStorage(path.relative(deps.cwd, oldConfigFile.fsPath));
      }
    }
    if (isUsingOldConfig === 'No' || !oldConfigFile) {
      const isCreatingNewConfig = await vscode.window.showInformationMessage(
        'Do you want to create a new custom config file for this bundle? (in .repomix/config)',
        { modal: true },
        'Yes',
        'No'
      );

      if (isCreatingNewConfig === 'Yes') {
        configPath = await createConfigFile(deps.cwd, bundle.name);
      }
    }

    if (!configPath) {
      return;
    }

    const updatedBundle = {
      ...bundle,
      configPath,
    };

    await deps.bundleManager.saveBundle(bundleId, updatedBundle);
    showTempNotification(`Config file set to "${configPath}" for bundle "${bundle.name}"`);
  }

  if (!fileAccess(configPath, deps.cwd)) {
    return;
  }

  const uri = vscode.Uri.joinPath(vscode.Uri.file(deps.cwd), configPath);
  await vscode.commands.executeCommand('vscode.open', uri);
}

/**
 * Creates a new config file for a bundle and opens it in VSCode.
 * @returns the relative path to the config file if successful, or undefined if there was an error.
 */
async function createConfigFile(cwd: string, bundleName: string): Promise<string | undefined> {
  let configPath = '';
  const configDir = vscode.Uri.joinPath(vscode.Uri.file(cwd), '.repomix', 'config');
  try {
    await vscode.workspace.fs.createDirectory(configDir);
  } catch (error) {
    vscode.window.showErrorMessage('Failed to create config directory');
    return;
  }

  const configFileName = `${bundleName}-repomix.config.json`;
  const configFilePath = vscode.Uri.joinPath(configDir, configFileName);

  const vscodeConfig = readRepomixRunnerVscodeConfig();
  const configFile = await readRepomixFileConfig(cwd);

  const globalConfig = await mergeConfigs(cwd, configFile, vscodeConfig);

  const bundleConfig = buildBundleConfig(cwd, globalConfig);

  const initialConfigContent = JSON.stringify(bundleConfig, null, 2);

  try {
    await vscode.workspace.fs.writeFile(configFilePath, Buffer.from(initialConfigContent, 'utf8'));
  } catch (error) {
    vscode.window.showErrorMessage('Failed to create config file');
    return;
  }

  configPath = normalizePathForStorage(path.relative(cwd, configFilePath.fsPath));

  return configPath;
}
