import * as assert from 'assert';
import { getCwd } from '../../config/getCwd.js';
import { basename } from 'path';
import * as vscode from 'vscode';
import * as sinon from 'sinon';

suite('getCwd', () => {
  /**
   * Test to ensure that the function returns the root test workspace folder path.
   */
  test('should return the root test workspace folder path', () => {
    const cwd = basename(getCwd());
    assert.strictEqual(basename(cwd), 'root');
  });

  /**
   * Test to ensure that the function throws an error when no workspace folder is found.
   */
  test('should throw error when no workspace folder is found', () => {
    const workspaceFoldersMock = sinon
      .stub(vscode.workspace, 'workspaceFolders')
      .get(() => undefined);
    assert.throws(() => {
      getCwd();
    }, /No root folder/);
    workspaceFoldersMock.restore();
  });

  test('should return active editor workspace folder in multi-root workspace', () => {
    const sandbox = sinon.createSandbox();
    const folder1 = { uri: vscode.Uri.file('/tmp/project1'), name: 'project1', index: 0 };
    const folder2 = { uri: vscode.Uri.file('/tmp/project2'), name: 'project2', index: 1 };
    const docUri = vscode.Uri.file('/tmp/project2/index.ts');

    try {
      sandbox.stub(vscode.workspace, 'workspaceFolders').get(() => [folder1, folder2]);
      sandbox.stub(vscode.window, 'activeTextEditor').get(() => ({
        document: { uri: docUri },
      }));
      sandbox.stub(vscode.workspace, 'getWorkspaceFolder').withArgs(docUri).returns(folder2);

      assert.strictEqual(getCwd(), folder2.uri.fsPath);
    } finally {
      sandbox.restore();
    }
  });
});
