import * as assert from 'assert';
import * as vscode from 'vscode';
import * as sinon from 'sinon';
import { runRepomixOnSelectedFiles } from '../../commands/runRepomixOnSelectedFiles.js';
import * as getCwdModule from '../../config/getCwd.js';
import * as runRepomixModule from '../../commands/runRepomix.js';
import { defaultRunRepomixDeps } from '../../commands/runRepomix.js';
import { tempDirManager } from '../../core/files/tempDirManager.js';
import { logger } from '../../shared/logger.js';
import * as showTempNotificationModule from '../../shared/showTempNotification.js';

suite('runRepomixOnSelectedFiles', () => {
  let sandbox: sinon.SinonSandbox;
  let getCwdStub: sinon.SinonStub;
  let runRepomixStub: sinon.SinonStub;
  let getTempDirStub: sinon.SinonStub;
  let showTempNotificationStub: sinon.SinonStub;
  let loggerInfoStub: sinon.SinonStub;

  setup(() => {
    sandbox = sinon.createSandbox();
    getCwdStub = sandbox.stub(getCwdModule, 'getCwd');
    runRepomixStub = sandbox.stub(runRepomixModule, 'runRepomix');
    getTempDirStub = sandbox.stub(tempDirManager, 'getTempDir');
    showTempNotificationStub = sandbox.stub(showTempNotificationModule, 'showTempNotification');
    loggerInfoStub = sandbox.stub(logger.both, 'info');
  });

  teardown(() => {
    sandbox.restore();
  });

  test('should run repomix with selected files config', async () => {
    const mockCwd = '/test/path';
    const mockTempDir = '/temp/dir';
    const mockUris = [
      vscode.Uri.file('/test/path/file1.ts'),
      vscode.Uri.file('/test/path/file2.ts'),
    ];

    getCwdStub.returns(mockCwd);
    getTempDirStub.returns(mockTempDir);

    await runRepomixOnSelectedFiles(mockUris);

    assert.strictEqual(getCwdStub.calledOnce, true);
    assert.strictEqual(runRepomixStub.calledOnce, true);

    sinon.assert.calledWith(runRepomixStub, {
      ...defaultRunRepomixDeps,
      mergeConfigOverride: { include: ['file1.ts', 'file2.ts'] },
    });
  });

  test('should show notification when no files are selected', async () => {
    const mockCwd = '/test/path';
    getCwdStub.returns(mockCwd);

    await runRepomixOnSelectedFiles([]);

    sinon.assert.calledWith(showTempNotificationStub, 'No files selected to run this command! :)');
    sinon.assert.calledWith(loggerInfoStub, 'No files selected');
    assert.strictEqual(runRepomixStub.called, false);
  });

  test('resolves target workspace root for files in a secondary multi-root folder', async () => {
    const folder1 = vscode.Uri.file('/tmp/project1');
    const folder2 = vscode.Uri.file('/tmp/project2');
    const selectedUri = vscode.Uri.file('/tmp/project2/src/test2.ts');

    getCwdStub.returns(folder1.fsPath);
    sandbox.stub(vscode.workspace, 'getWorkspaceFolder').callsFake(uri => {
      if (uri.fsPath.startsWith(folder2.fsPath)) {
        return { uri: folder2, name: 'project2', index: 1 };
      }
      if (uri.fsPath.startsWith(folder1.fsPath)) {
        return { uri: folder1, name: 'project1', index: 0 };
      }
      return undefined;
    });

    await runRepomixOnSelectedFiles([selectedUri]);

    assert.strictEqual(runRepomixStub.calledOnce, true);
    const depsPassed = runRepomixStub.firstCall.args[0];
    assert.strictEqual(depsPassed.getCwd(), folder2.fsPath);
    assert.deepStrictEqual(depsPassed.mergeConfigOverride, {
      include: ['src/test2.ts'],
    });
  });

  test('rejects selections spanning multiple workspace folders instead of emitting ../ paths', async () => {
    const folder1 = vscode.Uri.file('/tmp/project1');
    const folder2 = vscode.Uri.file('/tmp/project2');
    const uri1 = vscode.Uri.file('/tmp/project1/a.ts');
    const uri2 = vscode.Uri.file('/tmp/project2/b.ts');

    getCwdStub.returns(folder1.fsPath);
    const showErrorStub = sandbox.stub(vscode.window, 'showErrorMessage');
    sandbox.stub(vscode.workspace, 'getWorkspaceFolder').callsFake(uri => {
      if (uri.fsPath.startsWith(folder2.fsPath)) {
        return { uri: folder2, name: 'project2', index: 1 };
      }
      if (uri.fsPath.startsWith(folder1.fsPath)) {
        return { uri: folder1, name: 'project1', index: 0 };
      }
      return undefined;
    });

    await runRepomixOnSelectedFiles([uri1, uri2]);

    assert.strictEqual(runRepomixStub.called, false);
    assert.strictEqual(showErrorStub.calledOnce, true);
  });
});
