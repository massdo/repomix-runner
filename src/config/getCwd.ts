import * as path from 'path';
import * as vscode from 'vscode';

export class MultipleWorkspaceFoldersError extends Error {
  constructor() {
    super(
      'Selected files belong to multiple workspace folders. Select files within a single workspace folder.'
    );
    this.name = 'MultipleWorkspaceFoldersError';
  }
}

export class OutsideWorkspaceError extends Error {
  constructor(filePath: string) {
    super(`File "${filePath}" is outside the active workspace folder.`);
    this.name = 'OutsideWorkspaceError';
  }
}

export function isPathInsideRoot(root: string, targetPath: string): boolean {
  const relative = path.relative(root, targetPath);
  if (relative === '') {
    return true;
  }
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/**
 * Returns the absolute path of the target workspace folder.
 * Prefers targetUri's folder, then the active editor's folder in multi-root workspaces, then folders[0].
 * @throws Will throw an error if no root workspace folder is found.
 */
export function getCwd(targetUri?: vscode.Uri): string {
  const folders = vscode.workspace.workspaceFolders;

  if (!folders || folders.length === 0) {
    vscode.window.showErrorMessage('No root workspace folder found!');
    throw new Error('No root folder');
  }

  if (targetUri) {
    const targetFolder = vscode.workspace.getWorkspaceFolder(targetUri);
    if (targetFolder) {
      return targetFolder.uri.fsPath;
    }
  }

  if (folders.length > 1) {
    const activeUri = vscode.window.activeTextEditor?.document.uri;
    if (activeUri) {
      const activeFolder = vscode.workspace.getWorkspaceFolder(activeUri);
      if (activeFolder) {
        return activeFolder.uri.fsPath;
      }
    }
  }

  return folders[0].uri.fsPath;
}

export type ResolvedWorkspaceTarget = {
  cwd: string;
  relativePaths: string[];
  resolvedFromWorkspaceFolder: boolean;
};

export function resolveWorkspaceForUris(
  uris: readonly vscode.Uri[],
  fallbackCwd: () => string = getCwd
): ResolvedWorkspaceTarget {
  const folderPaths = new Set<string>();
  for (const uri of uris) {
    const folder = vscode.workspace.getWorkspaceFolder(uri);
    if (folder) {
      folderPaths.add(folder.uri.fsPath);
    }
  }

  if (folderPaths.size > 1) {
    throw new MultipleWorkspaceFoldersError();
  }

  const resolvedFromWorkspaceFolder = folderPaths.size === 1;
  const cwd = resolvedFromWorkspaceFolder ? [...folderPaths][0] : fallbackCwd();

  const relativePaths: string[] = [];
  for (const uri of uris) {
    if (!isPathInsideRoot(cwd, uri.fsPath)) {
      throw new OutsideWorkspaceError(uri.fsPath);
    }
    const rel = path.relative(cwd, uri.fsPath);
    if (rel !== '') {
      relativePaths.push(rel);
    }
  }

  return { cwd, relativePaths, resolvedFromWorkspaceFolder };
}
