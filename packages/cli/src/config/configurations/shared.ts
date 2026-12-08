import type { GrammarName } from '#cli/types/parsers.ts';
import type { RuleExplanations } from '#cli/types/tools.ts';
import { GSPOT_PATHS, SHEBANG_TAG } from '#cli/config/manifests.ts';
import { NODE_MODULES, GLOB_EXCLUSION, PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';

// bash scripts
export const BASH_SOURCE_COMMANDS = new Set(['source', '.']);
export const MAIN_FUNCTION = 'main';

// deno
export const DENO_CONFIG_FILES = ['deno.json', 'deno.jsonc'] as const;

// eslint parsers
export const SVELTE_ESLINT_PARSER = { package: 'svelte-eslint-parser' } as const;
export const TYPESCRIPT_ESLINT_PARSER = { package: 'typescript-eslint', path: 'parser' } as const;
export const VUE_ESLINT_PARSER = { package: 'vue-eslint-parser' } as const;

// eslint settings
export const ESLINT_SETTINGS_TABLE = 'tools.eslint';

// exclude flag
export const EXCLUDE_FLAG = '--exclude';

// file tags
export const ASTRO_TAG = 'astro';
export const JAVASCRIPT_TAG = 'javascript';
export const SVELTE_TAG = 'svelte';
export const TYPESCRIPT_TAG = 'typescript';

// format defaults
export const DEFAULT_QUOTES = { prettier: 'single', ruff: 'double' } as const;

// framework files
export const ASTRO_FILES = ['**/*.astro'] as const;
export const ASTRO_SCRIPT_FILES = ['**/*.astro/*.ts', '**/*.astro/*.js'] as const;
export const REACT_FILES = ['**/*.{js,jsx,ts,tsx}'] as const;

// generator outputs
export const GENERATOR_IGNORED_FOLDERS = [NODE_MODULES, PYTHON_ENVIRONMENT_FOLDER] as const;
export const GENERATOR_OUTPUT_RULES = { stale: 'stale', missing: 'missing', untracked: 'untracked' } as const;
export const GENERATOR_OUTPUT_EXPLANATIONS = {
    [GENERATOR_OUTPUT_RULES.stale]: {
        description: 'Each committed file holds what the generator command writes now.',
        why: 'A stale file describes code or a schema that has changed since.',
        fix: 'Run the generator command, and commit the new file after you read the diff.',
        example: 'A schema change without the new generated file reports `stale`.',
    },
    [GENERATOR_OUTPUT_RULES.missing]: {
        description: 'Each file that the check compares with the generator output exists.',
        why: 'The code and the checks that read the file need it in the repository.',
        fix: 'Run the generator command, then add the file to Git.',
        example: 'A deleted types file that the generator writes reports `missing`.',
    },
    [GENERATOR_OUTPUT_RULES.untracked]: {
        description: 'Git tracks each file that the generator writes.',
        why: 'A file that only one clone holds differs between clones, and the checks read the committed one.',
        fix: 'Add the file with `git add`, and commit it.',
        example: 'A generated migration that nobody added to Git reports `untracked`.',
    },
} as const satisfies RuleExplanations;

// grammar selection
export const GRAMMAR_CONFIGURATIONS: ReadonlySet<string> = new Set([
    'bash',
    'swift',
    'python',
    'javascript',
    'typescript',
] satisfies readonly GrammarName[]);

// ignore sections
export const IGNORE_SECTION_TITLES = {
    build: 'Build output',
    gspot: 'Files that gspot generates',
    generators: 'Generator outputs',
    configurations: 'Paths that configurations leave out',
    lockfiles: 'Lockfiles',
    submodules: 'Git submodules',
    gitignore: 'Paths that the tracked .gitignore files leave out',
} as const;

// ignore syntaxes
// Each syntax names the form of its patterns, the leading `!` that its tools read as a negation, and whether a pattern
// that matches a folder covers the files below it. gspot writes each ESLint glob through convertToMinimatchGlob, so
// ESLint reads only an exclusion as a negation.
export const IGNORE_SYNTAXES = {
    'exclude-glob': { form: 'glob', negation: undefined, coversFolders: true },
    'file-glob': { form: 'glob', negation: /^!/u, coversFolders: false },
    gitignore: { form: 'gitignore', negation: /^!/u, coversFolders: true },
    glob: { form: 'glob', negation: GLOB_EXCLUSION, coversFolders: true },
} as const;

// import rule messages
// ESLint's message template prints a category whole, so a category opens the quote that formatRefusedImport closes.
export const IMPORT_RULE_CATEGORY = 'rule "';

// node scripts
export const NODE_SHEBANG_TAG = `${SHEBANG_TAG}node`;

// python packages
export const PYTHON_PACKAGE_FILE = '__init__.py';

// size limits
export const SIZE_LIMITS = [
    { limit: 'max_file_lines', rule: 'file-lines', noun: 'code lines' },
    { limit: 'max_function_lines', rule: 'function-lines', noun: 'code lines' },
    { limit: 'max_function_branches', rule: 'function-branches', noun: 'branches' },
    { limit: 'max_function_statements', rule: 'function-statements', noun: 'statements' },
    { limit: 'max_block_nesting', rule: 'block-nesting', noun: 'levels of nesting' },
    { limit: 'max_function_assignments', rule: 'function-assignments', noun: 'assignments' },
    { limit: 'max_function_parameters', rule: 'function-parameters', noun: 'parameters' },
] as const;

// sql files
// gspot reads SQL with the Postgres parser, so only a file in one of these dialects parses as written.
export const POSTGRES_PARSER_DIALECTS: ReadonlySet<string> = new Set(['postgres']);
export const SQL_EXTENSION = '.sql';

// sql words
export const SQL_WORD = /[a-z_][\w$]*/giu;

// storage buckets
export const BUCKETS_TABLE = 'storage.buckets';

// syntax findings
export const SYNTAX_RULE = 'syntax';
export const SYNTAX_EXPLANATIONS = {
    [SYNTAX_RULE]: {
        description: 'A file that the check reads parses without errors.',
        why: 'The check cannot judge a file that it cannot parse.',
        fix: 'Fix the syntax at the reported line.',
        example: 'A JSON file that ends after `{ "name": "app"` reports `syntax`.',
    },
} as const satisfies RuleExplanations;

// tsc compiler
export const TSBUILDINFO_FLAG = '--tsBuildInfoFile';
export const TSCONFIG_TSBUILDINFO = 'tsconfig.tsbuildinfo';
export const TSC_BUILD_COMMAND = ['tsc', '-b'] as const;
export const TSC_COMPILER_INPUT_PATHS = ['baseUrl', 'rootDir', 'rootDirs', 'typeRoots'] as const;
export const TSC_CONFIG_INPUT_PATHS = ['extends', 'files', 'include', 'exclude'] as const;
export const TSC_PROJECT_COMMAND = ['tsc', '--noEmit', '-p'] as const;
export const TSC_REFERENCE_BUNDLE = 'output.js';
export const TSC_REFERENCE_OUTPUT_FOLDER = 'typescript';
export const TSC_UNFORMATTED_OUTPUT = ['--pretty', 'false'] as const;

// tsc compiler options
export const DEFAULT_LEVEL_OPTIONS = { strict: true } as const;
export const COMPILER_OPTIONS = {
    ...DEFAULT_LEVEL_OPTIONS,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    noImplicitOverride: true,
    noFallthroughCasesInSwitch: true,
    noImplicitReturns: true,
    noPropertyAccessFromIndexSignature: true,
} as const;
export const NESTJS_COMPILER_OPTIONS = { experimentalDecorators: true, emitDecoratorMetadata: true } as const;
export const STANDALONE_OPTIONS = {
    target: 'ES2022',
    module: 'NodeNext',
    moduleResolution: 'NodeNext',
    jsx: 'preserve',
    resolveJsonModule: true,
} as const;
export const TYPESCRIPT_DEFAULTS = { ...STANDALONE_OPTIONS, noEmit: true } as const;

// tsc projects
export const MISSING_MODULE_RULE = 'TS2307';
export const PARENT_TSCONFIG_SKIP = 'The tsconfig of a parent folder covers this project, and gspot checks it there.';
export const QUOTED_MODULE = /'(?<name>[^']+)'/u;
export const TSCONFIG_COPY_FOLDER = `${GSPOT_PATHS.configurations}/typescript`;
export const TYPESCRIPT_TSCONFIG_CHECK = 'typescript/tsconfig';
