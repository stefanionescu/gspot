import type { ReasonedFieldDefinitions } from '#cli/types/settings.ts';

// configuration tables
export const COMMITS_DEFINITIONS = {
    types: {
        reason_for: 'adding',
        configurations: ['commits'],
        description: 'The commit types the type-enum rule allows.',
        default: ['feat', 'fix', 'refactor', 'perf', 'docs', 'test', 'build', 'ci', 'chore', 'style', 'revert'],
    },
} as const satisfies ReasonedFieldDefinitions;
export const DOCSTRING_CONVENTIONS = ['google', 'numpy', 'pep257'] as const;
export const FROZEN_ALL = 'all';
export const FROZEN_NONE = 'none';
export const DOTTED_VERSION = String.raw`\d+(?:\.\d+)*`;
export const VERSION_COMPONENTS = `${DOTTED_VERSION}(?:_${DOTTED_VERSION})*`;
export const FROZEN_VERSION = new RegExp(`^V?(?<version>${VERSION_COMPONENTS})$`, 'u');
export const PYTHON_DEFINITIONS = {
    externals: {
        reason_for: 'adding',
        leftOut: 'repository',
        configurations: ['python'],
        description:
            'Modules that the host application provides at run time, such as folder_paths. A name covers its submodules.',
        default: [],
    },
} as const satisfies ReasonedFieldDefinitions;
export const SITE_DEFINITIONS = {
    allowed_classes: {
        leftOut: 'repository',
        configurations: ['site'],
        description: 'Class names that a script adds at run time, which the unused CSS check keeps.',
        reason_for: 'adding',
        default: [],
    },
    allowed_unlisted_pages: {
        configurations: ['site'],
        description:
            'Pages to leave out of the sitemap. Write each path relative to the build folder, such as `extra.html`.',
        reason_for: 'adding',
        default: ['404.html'],
    },
} as const satisfies ReasonedFieldDefinitions;
export const ZUSTAND_DEFINITIONS = {
    store_files: {
        reason_for: 'adding',
        configurations: ['zustand'],
        description: 'The files that may create a store.',
        default: ['**/store.*', '**/stores/*', '**/store/*', '**/*.store.*'],
    },
} as const satisfies ReasonedFieldDefinitions;

// general tables
export const ALLOWED_WORD = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}_]*(?:[-'\u{2019}][\p{L}\p{M}\p{N}_]+)*$/u;
export const COVERAGE_DEFINITIONS = {
    min_line_percent: {
        configurations: ['jest', 'pytest', 'vitest', 'swift'],
        description: 'The minimum percentage of source lines covered by tests.',
        default_all: 80,
        reason_for: 'lowering',
        default: 0,
    },
    min_branch_percent: {
        configurations: ['jest', 'vitest'],
        description: 'The minimum percentage of source branches covered by tests.',
        default_all: 80,
        reason_for: 'lowering',
        default: 0,
    },
    min_function_percent: {
        configurations: ['jest', 'vitest'],
        description: 'The minimum percentage of source functions covered by tests.',
        default_all: 80,
        reason_for: 'lowering',
        default: 0,
    },
    min_statement_percent: {
        configurations: ['jest', 'vitest'],
        description: 'The minimum percentage of source statements covered by tests.',
        default_all: 80,
        reason_for: 'lowering',
        default: 0,
    },
} as const satisfies ReasonedFieldDefinitions;
export const DEPENDENCIES_DEFINITIONS = {
    min_release_age_days: {
        configurations: ['dependencies'],
        description: 'How many days a package waits after its release before gspot installs it.',
        reason_for: 'lowering',
        default: 7,
    },
    allowed_registries: {
        configurations: ['dependencies'],
        description: 'The hosts a lockfile may resolve packages from.',
        reason_for: 'adding',
        default: ['registry.npmjs.org', 'registry.yarnpkg.com'],
    },
} as const satisfies ReasonedFieldDefinitions;
export const DOCS_DEFINITIONS = {
    allowed_urls: {
        configurations: ['docs'],
        description: 'URL patterns that the link check skips; additions need a reason for the whole list.',
        reason_for: 'adding',
        default: [],
    },
} as const satisfies ReasonedFieldDefinitions;
export const LICENSES_DEFINITIONS = {
    allowed: {
        configurations: ['licenses'],
        description:
            'SPDX license IDs a dependency may report. An empty list turns off license checks and needs a reason.',
        reason_for: 'disabling',
        default: [],
    },
} as const satisfies ReasonedFieldDefinitions;
export const PROSE_DEFINITIONS = {
    max_sentence_words: {
        configurations: ['prose'],
        description: 'The most words one sentence of documentation may have.',
        reason_for: 'raising',
        default: 30,
    },
    max_list_item_words: {
        configurations: ['prose'],
        description: 'The most words one list item may have.',
        reason_for: 'raising',
        default: 45,
    },
    max_paragraph_sentences: {
        configurations: ['prose'],
        description: 'The most sentences one paragraph may have.',
        reason_for: 'raising',
        default: 10,
    },
} as const satisfies ReasonedFieldDefinitions;
export const REEXPORT_MODES = ['none', 'index-only'] as const;
export const REPOSITORY_DEFINITIONS = {
    max_file_kilobytes: {
        configurations: ['repository'],
        description:
            'The largest file, in kilobytes, that Git may track without Git LFS or a linguist-generated or linguist-vendored mark in .gitattributes.',
        reason_for: 'raising',
        default: 1024,
    },
} as const satisfies ReasonedFieldDefinitions;
export const SPELLING_LOCALES = ['en', 'en-us', 'en-gb', 'en-au', 'en-ca'] as const;
export const STRUCTURE_DEFINITIONS = {
    reexports: {
        configurations: ['structure'],
        reason_for: 'adding',
        description: 'Where re-exports may go: none, or an index file that re-exports other files.',
        default: 'none',
    },
    min_duplicate_lines: {
        configurations: ['structure'],
        description: 'The fewest lines a copied block has before it counts.',
        reason_for: 'raising',
        default: 8,
    },
    min_duplicate_tokens: {
        configurations: ['structure'],
        description: 'The fewest tokens a copied block has before it counts.',
        reason_for: 'raising',
        default: 40,
    },
} as const satisfies ReasonedFieldDefinitions;

// lint rule records
export const ESLINT_PLUGIN_MODULE = /\.m?js$/u;
export const ESLINT_PLUGIN_NAME = /^@?[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
export const ESLINT_SEVERITIES = ['off', 'warn', 'error'] as const;
export const MATCHING_PROPERTY_NAME = /^[-/]/u;
export const NPM_PACKAGE_NAME = /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/u;
export const PLUGIN_SOURCE_REFUSAL = 'Name a tracked module with path, or an npm package with package and version.';
export const RULE_CONDITIONS = ['always', 'never'] as const;
export const RULE_TABLES = {
    commitlint: { check: 'commits/commitlint', placeholder: '[<options>]' },
    eslint: { check: 'javascript/eslint', placeholder: '[<options>]' },
    markdownlint: { check: 'markdown/markdownlint', placeholder: '{ <options> }' },
    stylelint: { check: 'css/stylelint', placeholder: '[<options>]' },
} as const;
export const VENDOR_PREFIX_RULE = 'property-no-vendor-prefix';

// naming tables
export const NAMING_TABLE_CATEGORIES = [
    'files',
    'folders',
    'types',
    'functions',
    'parameters',
    'variables',
    'properties',
] as const;
export const NAMING_LANGUAGE_CATEGORIES = {
    typescript: NAMING_TABLE_CATEGORIES,
    python: NAMING_TABLE_CATEGORIES,
    swift: NAMING_TABLE_CATEGORIES,
    bash: ['files', 'folders', 'functions', 'variables'],
    sql: ['files', 'folders', 'functions', 'parameters'],
    css: ['files', 'folders'],
    html: ['files', 'folders'],
} as const;
export const NAMING_LANGUAGES = Object.keys(NAMING_LANGUAGE_CATEGORIES) as Array<
    keyof typeof NAMING_LANGUAGE_CATEGORIES
>;
export const NAMING_CATEGORY_DEFINITIONS = {
    max_characters: {
        configurations: ['naming'],
        description: 'The most characters one identifier may have.',
        languages: NAMING_LANGUAGES,
        language_defaults: { swift: 40, sql: 55 },
        reason_for: 'raising',
        default: 35,
    },
    max_words: {
        configurations: ['naming'],
        description: 'The most words one identifier may have.',
        languages: NAMING_LANGUAGES,
        language_defaults: { swift: 5, sql: 7 },
        reason_for: 'raising',
        default: 4,
    },
    cases: {
        configurations: ['naming'],
        description:
            'The case patterns that one identifier category accepts: camel, pascal, kebab, snake, upper-snake, pascal-extension (String+Format.swift), or timestamp-snake (20260103120000_create_users.sql). Ruff checks the case of Python classes, functions, and parameters, and SwiftLint checks Swift types, variables, parameters, and enum cases; this setting covers the rest.',
        reason_for: 'adding',
        languages: NAMING_LANGUAGES,
        default: [],
    },
} as const satisfies ReasonedFieldDefinitions;
export const NAMING_TERM = /^[\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+)*$/u;

// ruff rule codes
export const RUFF_IMPORT_ORDER_SELECTOR = /^I\d*$/u;
export const RUFF_RULE_PREFIX = /^[A-Z]+\d{0,2}$/u;
export const RUFF_SELECTOR = /^[A-Z]+\d*$/u;

// tool tables
export const BIOME_COMPLEXITY_MAX = 255;
export const IMPORT_EXTENSION_STYLES = ['js', 'ts', 'extensionless'] as const;
export const DOCKER_DEFINITIONS = {
    allowed_registries: {
        configurations: ['docker'],
        description: 'Registries a base image may come from. An empty list allows every registry and needs a reason.',
        reason_for: 'disabling',
        default: [],
    },
} as const satisfies ReasonedFieldDefinitions;
export const JAVASCRIPT_DEFINITIONS = {
    script_files: {
        reason_for: 'adding',
        configurations: ['javascript'],
        description: 'The files that may print to the console and call `process.exit`.',
        default: ['scripts/**', '**/*.config.{js,mjs,cjs,ts}'],
    },
    externals: {
        reason_for: 'adding',
        leftOut: 'repository',
        configurations: ['javascript'],
        description:
            'Import specifiers that the runtime provides, such as ../../scripts/app.js in a host application. Globs match several.',
        default: [],
    },
    allowed_unused_dependencies: {
        leftOut: 'repository',
        configurations: ['javascript'],
        description:
            'Exact package names that knip does not report as unused; new names need a reason, and a scope list applies to that project only.',
        reason_for: 'adding',
        default: [],
    },
} as const satisfies ReasonedFieldDefinitions;
export const KNIP_PACKAGE_NAME = /^[^*+\\(|{^$\s]+$/u;
export const MARKDOWNLINT_RULE_ID = /^MD\d{3}$/u;
export const MARKDOWNLINT_RULE_ID_REFUSAL =
    'Name a rule by its ID, such as MD024 = { siblings_only = false }. This table holds rule options only.';
export const SQLFLUFF_DIALECTS = [
    'ansi',
    'athena',
    'bigquery',
    'clickhouse',
    'databricks',
    'db2',
    'doris',
    'duckdb',
    'exasol',
    'flink',
    'greenplum',
    'hive',
    'impala',
    'materialize',
    'mariadb',
    'mysql',
    'oracle',
    'postgres',
    'redshift',
    'snowflake',
    'soql',
    'sparksql',
    'sqlite',
    'starrocks',
    'teradata',
    'trino',
    'tsql',
    'vertica',
] as const;
export const TRIVY_SEVERITIES = ['UNKNOWN', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
