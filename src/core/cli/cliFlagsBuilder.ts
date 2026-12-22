import { MergedConfig } from '../../config/configSchema.js';

export const cliFlags = {
  // keep this up to date with repomix official cli flags
  // if a flag is not supported it will fail the tests
  output: {
    filePath: '--output',
    style: '--style',
    parsableStyle: '--parsable-style',
    headerText: '--header-text',
    instructionFilePath: '--instruction-file-path',
    fileSummary: '--no-file-summary',
    directoryStructure: '--no-directory-structure',
    removeComments: '--remove-comments',
    removeEmptyLines: '--remove-empty-lines',
    showLineNumbers: '--output-show-line-numbers',
    copyToClipboard: '--copy',
    topFilesLength: '--top-files-len',
    includeEmptyDirectories: '--include-empty-directories',
    compress: '--compress',
  },
  include: '--include',
  ignore: {
    useGitignore: '--no-gitignore',
    useDefaultPatterns: '--no-default-patterns',
    customPatterns: '--ignore',
  },
  security: {
    enableSecurityCheck: '--no-security-check',
  },
  tokenCount: {
    encoding: '--token-count-encoding',
  },
} as const;

export function buildCliArgs(config: MergedConfig, flags = cliFlags): string[] {
  const args: string[] = [];

  if (config.output.filePath) {
    args.push(flags.output.filePath, config.output.filePath);
  }
  if (config.output.style) {
    args.push(flags.output.style, config.output.style);
  }
  if (config.output.parsableStyle) {
    args.push(flags.output.parsableStyle);
  }
  if (config.output.headerText) {
    args.push(flags.output.headerText, config.output.headerText);
  }
  if (config.output.instructionFilePath) {
    args.push(flags.output.instructionFilePath, config.output.instructionFilePath);
  }
  if (config.output.includeEmptyDirectories) {
    args.push(flags.output.includeEmptyDirectories);
  }
  if (!config.output.fileSummary) {
    args.push(flags.output.fileSummary);
  }
  if (!config.output.directoryStructure) {
    args.push(flags.output.directoryStructure);
  }
  if (config.output.removeComments) {
    args.push(flags.output.removeComments);
  }
  if (config.output.removeEmptyLines) {
    args.push(flags.output.removeEmptyLines);
  }
  if (config.output.showLineNumbers) {
    args.push(flags.output.showLineNumbers);
  }
  if (config.output.copyToClipboard && config.runner.copyMode === 'content') {
    args.push(flags.output.copyToClipboard);
  }
  if (config.output.topFilesLength !== 5) {
    args.push(flags.output.topFilesLength, String(config.output.topFilesLength));
  }
  if (config.output.compress) {
    args.push(flags.output.compress);
  }
  if (config.include.length > 0) {
    const normalizedPaths = config.include.map(p => p.replace(/\\/g, '/'));
    args.push(flags.include, normalizedPaths.join(','));
  }
  if (config.ignore.customPatterns.length > 0) {
    args.push(flags.ignore.customPatterns, config.ignore.customPatterns.join(','));
  }
  if (!config.ignore.useGitignore) {
    args.push(flags.ignore.useGitignore);
  }
  if (!config.ignore.useDefaultPatterns) {
    args.push(flags.ignore.useDefaultPatterns);
  }
  if (!config.security.enableSecurityCheck) {
    args.push(flags.security.enableSecurityCheck);
  }
  if (config.tokenCount.encoding) {
    args.push(flags.tokenCount.encoding, config.tokenCount.encoding);
  }

  return args;
}
