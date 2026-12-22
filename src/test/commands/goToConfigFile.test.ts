import * as assert from 'assert';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import * as sinon from 'sinon';
import * as vscode from 'vscode';
import { goToConfigFile } from '../../commands/goToConfigFile.js';
import { defaultConfig, repomixConfigBaseSchema } from '../../config/configSchema.js';
import { mergeConfigs } from '../../config/configLoader.js';
import { BundleManager } from '../../core/bundles/bundleManager.js';

suite('goToConfigFile', () => {
  let sandbox: sinon.SinonSandbox;
  let tempDir: string;

  setup(async () => {
    sandbox = sinon.createSandbox();
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'repomix-bundle-config-'));
  });

  teardown(async () => {
    sandbox.restore();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  test('writes portable relative output.filePath without cwd or runner to bundle config', async () => {
    const bundle = {
      name: 'shared',
      created: '2026-01-01T00:00:00.000Z',
      lastUsed: '2026-01-01T00:00:00.000Z',
      tags: [],
      files: ['src/index.ts'],
    };
    const saveBundle = sandbox.stub().resolves();
    const bundleManager = {
      setActiveBundle: sandbox.stub().resolves(),
      getBundle: sandbox.stub().resolves(bundle),
      saveBundle,
    } as unknown as BundleManager;

    sandbox.stub(vscode.workspace, 'findFiles').resolves([]);
    sandbox.stub(vscode.window, 'showInformationMessage').resolves('Yes' as any);
    sandbox.stub(vscode.commands, 'executeCommand').resolves();
    sandbox.stub(vscode.workspace, 'getConfiguration').returns({
      ...defaultConfig,
      output: {
        ...defaultConfig.output,
        filePath: '.repomix/repomix-output.xml',
        style: 'xml',
      },
    } as any);

    await goToConfigFile('shared', { cwd: tempDir, bundleManager });

    const createdFile = path.join(tempDir, '.repomix', 'config', 'shared-repomix.config.json');
    const raw = await fs.readFile(createdFile, 'utf8');
    const written = JSON.parse(raw);

    assert.strictEqual('cwd' in written, false, 'bundle config must not persist machine-specific cwd');
    assert.strictEqual('runner' in written, false, 'bundle config must not persist runner settings');
    assert.strictEqual(path.isAbsolute(written.output.filePath), false, 'output.filePath must be relative');
    assert.strictEqual(written.output.filePath, '.repomix/repomix-output.xml');

    const savedBundle = saveBundle.firstCall.args[1];
    assert.strictEqual(savedBundle.configPath, '.repomix/config/shared-repomix.config.json');

    const parsed = repomixConfigBaseSchema.parse(written);
    const otherMachineCwd = path.resolve('/other-dev/shared-project');
    const mergedOnOtherMachine = await mergeConfigs(otherMachineCwd, parsed, defaultConfig, null);
    assert.strictEqual(
      mergedOnOtherMachine.output.filePath,
      path.resolve(otherMachineCwd, '.repomix/repomix-output.xml')
    );
  });
});
