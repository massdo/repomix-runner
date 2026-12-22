import * as assert from 'assert';
import { buildCliArgs } from '../../../core/cli/cliFlagsBuilder.js';
import { defaultConfig, MergedConfig } from '../../../config/configSchema.js';

suite('CliFlagsBuilder', () => {
  let baseConfig: MergedConfig;

  setup(() => {
    baseConfig = {
      ...defaultConfig,
      cwd: '/path/to/test-dir',
    };
  });

  test('adds "--output" flag with raw path without shell quoting', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, filePath: 'j:\\path with spaces\\custom-output.txt' },
    };
    const args = buildCliArgs(config);
    const idx = args.indexOf('--output');
    assert.notStrictEqual(idx, -1);
    assert.strictEqual(args[idx + 1], 'j:\\path with spaces\\custom-output.txt');
  });

  test('adds "--include" flag when config.include is specified', () => {
    const config: MergedConfig = {
      ...baseConfig,
      include: ['*.ts', '*.js'],
    };
    const args = buildCliArgs(config);
    const idx = args.indexOf('--include');
    assert.notStrictEqual(idx, -1);
    assert.strictEqual(args[idx + 1], '*.ts,*.js');
  });

  test('adds "--ignore" flag when config.ignore.customPatterns is specified', () => {
    const config: MergedConfig = {
      ...baseConfig,
      ignore: { ...baseConfig.ignore, customPatterns: ['node_modules', 'dist'] },
    };
    const args = buildCliArgs(config);
    const idx = args.indexOf('--ignore');
    assert.notStrictEqual(idx, -1);
    assert.strictEqual(args[idx + 1], 'node_modules,dist');
  });

  test('adds "--style" flag when output.style is specified', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, style: 'markdown' },
    };
    const args = buildCliArgs(config);
    const idx = args.indexOf('--style');
    assert.notStrictEqual(idx, -1);
    assert.strictEqual(args[idx + 1], 'markdown');
  });

  test('adds "--parsable-style" flag when output.parsableStyle is true', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, parsableStyle: true },
    };
    assert.ok(buildCliArgs(config).includes('--parsable-style'));
  });

  test('adds "--header-text" flag preserving quotes and spaces verbatim', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, headerText: 'hello "world" $HOME' },
    };
    const args = buildCliArgs(config);
    const idx = args.indexOf('--header-text');
    assert.notStrictEqual(idx, -1);
    assert.strictEqual(args[idx + 1], 'hello "world" $HOME');
  });

  test('adds "--instruction-file-path" flag when output.instructionFilePath is specified', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, instructionFilePath: 'instruction.txt' },
    };
    const args = buildCliArgs(config);
    const idx = args.indexOf('--instruction-file-path');
    assert.notStrictEqual(idx, -1);
    assert.strictEqual(args[idx + 1], 'instruction.txt');
  });

  test('adds "--include-empty-directories" flag when output.includeEmptyDirectories is true', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, includeEmptyDirectories: true },
    };
    assert.ok(buildCliArgs(config).includes('--include-empty-directories'));
  });

  test('adds "--no-gitignore" flag when ignore.useGitignore is false', () => {
    const config: MergedConfig = {
      ...baseConfig,
      ignore: { ...baseConfig.ignore, useGitignore: false },
    };
    assert.ok(buildCliArgs(config).includes('--no-gitignore'));
  });

  test('adds "--no-default-patterns" flag when ignore.useDefaultPatterns is false', () => {
    const config: MergedConfig = {
      ...baseConfig,
      ignore: { ...baseConfig.ignore, useDefaultPatterns: false },
    };
    assert.ok(buildCliArgs(config).includes('--no-default-patterns'));
  });

  test('adds "--token-count-encoding" flag when config.tokenCount.encoding is specified', () => {
    const config: MergedConfig = {
      ...baseConfig,
      tokenCount: { encoding: 'o200k_base' },
    };
    const args = buildCliArgs(config);
    const idx = args.indexOf('--token-count-encoding');
    assert.notStrictEqual(idx, -1);
    assert.strictEqual(args[idx + 1], 'o200k_base');
  });

  test('adds "--no-file-summary" flag when output.fileSummary is false', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, fileSummary: false },
    };
    assert.ok(buildCliArgs(config).includes('--no-file-summary'));
  });

  test('adds "--no-directory-structure" flag when output.directoryStructure is false', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, directoryStructure: false },
    };
    assert.ok(buildCliArgs(config).includes('--no-directory-structure'));
  });

  test('adds "--remove-comments" flag when output.removeComments is true', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, removeComments: true },
    };
    assert.ok(buildCliArgs(config).includes('--remove-comments'));
  });

  test('adds "--remove-empty-lines" flag when output.removeEmptyLines is true', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, removeEmptyLines: true },
    };
    assert.ok(buildCliArgs(config).includes('--remove-empty-lines'));
  });

  test('adds "--top-files-len" flag when output.topFilesLength is not default', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, topFilesLength: 10 },
    };
    const args = buildCliArgs(config);
    const idx = args.indexOf('--top-files-len');
    assert.notStrictEqual(idx, -1);
    assert.strictEqual(args[idx + 1], '10');
  });

  test('adds "--output-show-line-numbers" flag when output.showLineNumbers is true', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, showLineNumbers: true },
    };
    assert.ok(buildCliArgs(config).includes('--output-show-line-numbers'));
  });

  test('adds "--copy" flag when output.copyToClipboard is true and runner.copyMode is "content"', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, copyToClipboard: true },
      runner: { ...baseConfig.runner, copyMode: 'content' },
    };
    assert.ok(buildCliArgs(config).includes('--copy'));
  });

  test('does not add "--copy" flag when output.copyToClipboard is true and runner.copyMode is "file"', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, copyToClipboard: true },
      runner: { ...baseConfig.runner, copyMode: 'file' },
    };
    assert.ok(!buildCliArgs(config).includes('--copy'));
  });

  test('adds "--no-security-check" flag when config.security.enableSecurityCheck is false', () => {
    const config: MergedConfig = {
      ...baseConfig,
      security: { enableSecurityCheck: false },
    };
    assert.ok(buildCliArgs(config).includes('--no-security-check'));
  });

  test('adds "--compress" flag when output.compress is true', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: { ...baseConfig.output, compress: true },
    };
    assert.ok(buildCliArgs(config).includes('--compress'));
  });

  test('combines all flags correctly', () => {
    const config: MergedConfig = {
      ...baseConfig,
      output: {
        ...baseConfig.output,
        filePath: 'output.txt',
        style: 'markdown',
        fileSummary: false,
        directoryStructure: false,
        removeComments: true,
        removeEmptyLines: true,
        topFilesLength: 10,
        showLineNumbers: true,
        copyToClipboard: true,
        compress: true,
      },
      include: ['*.ts', '*.js'],
      ignore: {
        ...baseConfig.ignore,
        useGitignore: false,
        useDefaultPatterns: false,
        customPatterns: ['node_modules', 'dist'],
      },
      security: {
        enableSecurityCheck: false,
      },
    };
    const args = buildCliArgs(config);
    assert.deepStrictEqual(args, [
      '--output',
      'output.txt',
      '--style',
      'markdown',
      '--no-file-summary',
      '--no-directory-structure',
      '--remove-comments',
      '--remove-empty-lines',
      '--output-show-line-numbers',
      '--top-files-len',
      '10',
      '--compress',
      '--include',
      '*.ts,*.js',
      '--ignore',
      'node_modules,dist',
      '--no-gitignore',
      '--no-default-patterns',
      '--no-security-check',
      '--token-count-encoding',
      'o200k_base',
    ]);
  });

  test('normalizes Windows backslashes in config.include', () => {
    const config: MergedConfig = {
      ...baseConfig,
      include: [
        'path\\to\\file.js',
        'another\\path\\file.ts',
        '\\root\\path.js',
        'mixed/path\\with/backslash.js',
      ],
    };
    const args = buildCliArgs(config);
    const idx = args.indexOf('--include');
    assert.notStrictEqual(idx, -1);
    assert.strictEqual(
      args[idx + 1],
      'path/to/file.js,another/path/file.ts,/root/path.js,mixed/path/with/backslash.js'
    );
  });
});
