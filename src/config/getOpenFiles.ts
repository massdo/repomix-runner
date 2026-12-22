import * as vscode from 'vscode';
import * as path from 'path';
import { isPathInsideRoot } from './getCwd.js';

export function getOpenFiles(cwd: string): string[] {
  const openFiles = vscode.window.tabGroups.all.flatMap((group: vscode.TabGroup) =>
    group.tabs
      .filter(tab => tab.input instanceof vscode.TabInputText)
      .map(tab => (tab.input as vscode.TabInputText).uri.fsPath)
      .filter(filePath => isPathInsideRoot(cwd, filePath))
      .map(filePath => path.relative(cwd, filePath))
      .filter(relativePath => relativePath !== '')
  );

  return openFiles;
}
