// build check
export const BUILD_RULE = 'build';
export const BUILD_SCRIPT = ['run', 'build'] as const;
export const UNBUILT_SITE_NOTE = 'The site did not build.';

// built pages
export const HTML_EXTENSION = '.html';
export const INDEX_PAGE = 'index.html';

// html-validate check
export const HTML_VALIDATE_FORMATTER_FLAG = '--formatter';
export const HTML_VALIDATE_OUTPUT = 'html-validate.json';
export const HTML_VALIDATE_TOOL = 'html-validate';

// html-validate config
export const GENERATED_MARKUP_PACKAGES: ReadonlySet<string> = new Set([
    '@astrojs/starlight',
    'astro-expressive-code',
    'expressive-code',
]);
export const GENERATED_MARKUP_RULES = [
    'element-permitted-content',
    'no-implicit-button-type',
    'text-content',
    'unique-landmark',
] as const;
export const SITE_HTML_VALIDATE_RULES: Readonly<Record<string, unknown>> = {
    'no-inline-style': 'off',
    'no-raw-characters': 'off',
    'void-style': 'off',
    'doctype-style': 'off',
    'no-trailing-whitespace': 'off',
    'valid-id': ['error', { relaxed: true }],
};

// lychee check
export const LYCHEE_ARGUMENTS = [
    '--offline',
    '--include-fragments',
    '--index-files',
    INDEX_PAGE,
    '--fallback-extensions',
    'html',
    '--format',
    'detailed',
    '--no-progress',
] as const;
export const LYCHEE_TOOL = 'lychee';
export const REMAP_FLAG = '--remap';
export const ROOT_FOLDER_FLAG = '--root-dir';

// purgecss check
export const CSS_EXTENSION = '.css';
export const PURGECSS_CONTENT = ['**/*.html', '**/*.js'] as const;
export const PURGECSS_PROCESS = 'selector-process';
export const PURGECSS_TOOL = 'purgecss';
export const STYLE_EXTENSIONS = new Set(['.css', '.scss', '.sass', '.less']);
export const STYLE_SCOPING = /:where\(\.astro-[a-z\d-]+\)|\[data-(?:astro-cid|v)-[a-z\d-]+\]|\.svelte-[a-z\d-]+/giu;

// site rules
export const SITE_RULES = {
    unusedSelector: 'unused-selector',
    missingPage: 'missing-page',
    unlistedPage: 'unlisted-page',
    invalidUrl: 'invalid-url',
} as const;

// sitemap check
export const SITEMAP_EXTENSION = '.xml';
export const SITEMAP_FILE = /^sitemap.*\.xml$/u;
export const SITEMAP_LOCATION = /<loc>(?:\s*<!\[CDATA\[(?<cdata>[\s\S]*?)\]\]>\s*|(?<url>[^<]*))<\/loc>/gu;
export const UNLISTED_PAGE_MESSAGE = 'The build wrote this page, and the sitemap does not list it.';

// unused-assets check
export const ALIAS_WILDCARD_SIDES = 2;
export const ASSET_FOLDER = /(?:^|\/)(?:assets|public|static)\//u;
export const ASSET_GLOB_CALL = 'import.meta.glob';
export const ASSET_REFERENCE_PREFIX = String.raw`(?<![\w./-])`;
export const ASSET_REFERENCE_SUFFIX = String.raw`(?=$|[^\w./-])`;
export const CONVENTIONAL_ASSETS =
    /(?:^|\/)(?:favicon\.ico|apple-touch-icon[^/]*\.png|CNAME|\.nojekyll|\.well-known\/.*)$/u;
export const TEXT_EXTENSIONS = new Set([
    '.htm',
    '.html',
    '.css',
    '.scss',
    '.js',
    '.mjs',
    '.jsx',
    '.ts',
    '.tsx',
    '.astro',
    '.vue',
    '.svelte',
    '.json',
    '.webmanifest',
    '.xml',
    '.txt',
    '.md',
    '.mdx',
    '.cjs',
    '.mts',
    '.cts',
    '.less',
    '.sass',
    '.styl',
    '.njk',
    '.liquid',
    '.hbs',
    '.ejs',
    '.pug',
    '.toml',
    '.yml',
    '.yaml',
]);
export const UNUSED_ASSET_MESSAGE = 'No page, stylesheet or script names this file.';
export const UNUSED_ASSET_RULE = 'unused-asset';
