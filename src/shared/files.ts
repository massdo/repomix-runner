import { accessSync } from 'fs';
import * as vscode from 'vscode';
import { getCwd } from '../config/getCwd';
import path from 'path';

/**
 * Checks if a file exists and is accessible.
 * @param relativePath - A relative path to the file from the workspace root.
 * @param cwd - Optional workspace root path; defaults to the active workspace folder.
 * @returns {boolean} - True if the file exists and is accessible, false otherwise.
 */
export function fileAccess(relativePath: string, cwd?: string): boolean {
  try {
    accessSync(absoluteUri(relativePath, cwd).fsPath);
  } catch (error) {
    vscode.window.showErrorMessage(`The file "${relativePath}" does not exist`);
    return false;
  }
  return true;
}

export function absoluteUri(relativePath: string, cwd?: string): vscode.Uri {
  const root = cwd ?? getCwd();
  return vscode.Uri.joinPath(vscode.Uri.file(root), relativePath);
}

/**
 * Checks if a relative path to the workspace root is a directory or a file.
 * @param relativePath The relative path to check (e.g., "src/folder" or "src/file.txt")
 * @param cwd Optional workspace root path; defaults to the first workspace folder
 * @returns Promise<boolean> Returns `true` if it is a directory, `false` if it is a file
 * @throws Error If no workspace root is available or if the path is invalid
 */
export async function isDirectory(relativePath: string, cwd?: string): Promise<boolean> {
  const rootUri = cwd
    ? vscode.Uri.file(cwd)
    : vscode.workspace.workspaceFolders?.[0]?.uri;

  if (!rootUri) {
    throw new Error('Aucun Workspace ouvert');
  }

  const absolutePath = vscode.Uri.joinPath(rootUri, relativePath);

  try {
    const fileStat = await vscode.workspace.fs.stat(absolutePath);

    return fileStat.type === vscode.FileType.Directory;
  } catch (error) {
    console.error(`Erreur lors de la vérification du chemin ${relativePath}:`, error);
    throw error;
  }
}

/**
 * Converts a file path to use forward slashes for storage in bundles.
 * This ensures cross-platform compatibility regardless of the operating system.
 * @param filePath The path to normalize
 * @returns The normalized path with forward slashes
 */
export function normalizePathForStorage(filePath: string): string {
  return filePath.split(path.sep).join('/');
}

/**
 * Converts a storage path with forward slashes to use OS-specific separators.
 * This is useful when interacting with the file system.
 * @param storagePath The path with forward slashes
 * @returns The path with OS-specific separators
 */
export function convertToOSPath(storagePath: string): string {
  return storagePath.split('/').join(path.sep);
}
