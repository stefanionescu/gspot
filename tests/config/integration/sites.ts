import { NEXT_MESSAGES } from '#tests/config/setup/configurations.ts';
import { STRICT_COMPILER_OPTIONS } from '#tests/config/setup/languages.ts';

// nextjs
const NEXT_CONFIG_SOURCE = `// The framework configuration.
const config = { reactStrictMode: true };

export default config;
`;
const NEXT_LAYOUT = `// The root layout.
import type { ReactNode } from 'react';

/**
Wraps every page.
@param props content to place inside the document body
@param props.children route content to render inside the body
@returns the HTML wrapper shared by every route
*/
export default function Layout({ children }: Readonly<{ children: ReactNode }>): ReactNode {
    return (
        <html lang="en">
            <body>{children}</body>
        </html>
    );
}
`;
export const NEXT_PACKAGE = {
    name: 'example',
    version: '1.0.0',
    description: 'A test Next.js app for the tests.',
    private: true,
    type: 'module',
    scripts: {
        build: 'next build --webpack',
    },
    dependencies: {
        'next-intl': '4.3.9',
    },
} as const;
const NEXT_PAGE = `// The home page.

/**
Renders the home page.
@returns text for the application entry route
*/
export default function Page(): string {
    return "home";
}
`;
export const NEXTJS_SANDBOX = {
    configurations: ['nextjs', 'translations'],
    json: {
        'tsconfig.json': {
            compilerOptions: {
                ...STRICT_COMPILER_OPTIONS,
                module: 'ESNext',
                moduleResolution: 'Bundler',
                jsx: 'react-jsx',
                lib: ['DOM', 'DOM.Iterable', 'ES2022'],
                noEmit: true,
                plugins: [{ name: 'next' }],
            },
            include: ['app'],
        },
    },
    without: ['css'],
    files: {
        '.gitignore': `node_modules
.next
`,
        'next.config.mjs': NEXT_CONFIG_SOURCE,
        'app/page.tsx': NEXT_PAGE,
        'app/layout.tsx': NEXT_LAYOUT,
        ...NEXT_MESSAGES,
    },
} as const;
export const REFERENCE_PROJECT_FILES = {
    'compiler-ref/tsconfig.json':
        '{"compilerOptions":{"composite":true,"strict":true,"types":[],"outDir":"./dist"},"files":["source.ts"]}\n',
    'compiler-ref/source.ts': 'export const value: number = "wrong";\n',
} as const;
export const REFERENCED_PROJECT_FINDING = {
    file: 'compiler-ref/source.ts',
    rule: 'TS2322',
    line: 1,
    column: 14,
} as const;

// site
export const ALT_TEXT_PAGE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Example</title></head>
<body>
<main>
<h1>Example</h1>
<img src="logo.svg" alt="Example">
</main>
</body>
</html>
`;
export const BUILT_HTML_SITES = [
    { name: 'a root HTML configuration', configurations: ['html'], files: { 'index.html': ALT_TEXT_PAGE } },
    { name: 'site-only child configurations', configurations: [], files: {} },
] as const;
const CORRECTED_INDEX_PAGE =
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Example</title></head><body><p class="unused">Example</p></body></html>';
const INDEX_LINK_FINDING = { check: 'site/lychee', file: 'dist/index.html', rule: 'ERROR', line: 1 } as const;
export const MISSING_ALT_PAGE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Example</title></head>
<body>
<main>
<h1>Example</h1>
<img src="logo.svg">
</main>
</body>
</html>
`;
const SELECTOR_FINDING = {
    file: 'dist/style.css',
    rule: 'unused-selector',
    line: 1,
    message: 'No built page uses the selector .unused.',
} as const;
export const OUTPUT_CASES = [
    {
        name: 'broken link beside two allowed links',
        check: 'site/lychee',
        level: 'all',
        tables: '[docs]\nallowed_urls = {value = ["/manual$", "/support$"], reason = "The help pages are deployed independently."}\n',
        files: {
            'pages/index.html':
                '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Example</title></head><body><a href="/manual">Manual</a><a href="/support">Help</a><a href="/missing.html">Missing</a></body></html>',
        },
        findings: [INDEX_LINK_FINDING],
        corrected: {
            'pages/index.html':
                '<!DOCTYPE html><html lang="en"><head><title>Help</title></head><body><a href="/manual">Manual</a><a href="/support">Help</a></body></html>',
        },
    },
    {
        name: 'fragments',
        check: 'site/lychee',
        level: 'all',
        tables: '',
        files: {
            'pages/index.html':
                '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Example</title></head><body><h1 id="good">Good</h1><a href="#good">Good</a><a href="#missing">Missing</a><a name="encoded id"></a><a href="#encoded%20id">Encoded</a></body></html>',
        },
        findings: [INDEX_LINK_FINDING],
        corrected: {
            'pages/index.html': CORRECTED_INDEX_PAGE,
        },
    },
    {
        name: 'public origins and orphan pages',
        check: 'site/lychee',
        level: 'all',
        tables: '',
        files: {
            'pages/index.html':
                '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Example</title></head><body><p>Landing page</p></body></html>',
            'pages/sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url><loc>https://example.test/</loc></url>
    <url><loc>https://example.test/about.html</loc></url>
</urlset>
`,
            'pages/orphan.html':
                '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Orphan</title></head><body><h1 id="good">Good</h1><a href="https://example.test/orphan.html#missing">Missing</a><a href="https://example.test/orphan.html#good">Good</a></body></html>',
        },
        findings: [{ ...INDEX_LINK_FINDING, file: 'dist/orphan.html' }],
        corrected: {
            'pages/index.html': CORRECTED_INDEX_PAGE,
            'pages/orphan.html':
                '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Orphan</title></head><body><h1 id="good">Good</h1><a href="https://example.test/orphan.html#good">Missing</a><a href="https://example.test/orphan.html#good">Good</a></body></html>',
        },
    },
    {
        name: 'selectors at level basic',
        check: 'site/purgecss',
        level: 'basic',
        tables: `
allowed_classes = { value = ["reviewed"], reason = "The script adds this reviewed class at runtime." }
`,
        files: {
            'pages/index.html':
                '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Example</title></head><body><p class="print:hidden w-1/2 pagefind-ui__result">Example</p><script>element.classList.add("feedback", "show", "pagefind-ui__loading");</script></body></html>',
            'pages/style.css': String.raw`.print\:hidden { display: none; }.w-1\/2 { width: 50%; }.feedback.show { opacity: 1; }.pagefind-ui__result { color: blue; }.pagefind-ui__loading { opacity: 0.5; }.unused { color: red; }:focus-visible { outline: 3px solid blue; }.unused:focus-visible { color: red; }.reviewed:focus-visible { color: purple; }`,
        },
        findings: [
            SELECTOR_FINDING,
            {
                file: 'dist/style.css',
                rule: 'unused-selector',
                line: 1,
                message: 'No built page uses the selector .unused:focus-visible.',
            },
        ],
        corrected: {
            'pages/index.html':
                '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Example</title></head><body><p class="print:hidden w-1/2 pagefind-ui__result">Example</p><script>element.classList.add("feedback", "show", "pagefind-ui__loading");</script><p class="unused">Example</p></body></html>',
        },
    },
] as const;
const STATIC_SITE_FILES = {
    '.gitignore': 'node_modules\ndist\n',
    'package.json': `{
    "name": "example",
    "version": "1.0.0",
    "private": true,
    "packageManager": "bun@1.4.2",
    "description": "A test site.",
    "type": "module",
    "engines": {
        "node": ">=24.2.0"
    },
    "devDependencies": {
        "@types/node": "22.18.6"
    }
}
`,
} as const;
export const SITE_SANDBOX = {
    configurations: ['site'],

    files: STATIC_SITE_FILES,
} as const;
export const TWO_SITE_TABLES = `[[ignore]]
check = "site/html-validate"
rule = "wcag/h37"
paths = ["app/**"]
reason = "Application alternative text is supplied by the rendering environment."
[[scope]]
path = "app"
configurations = ["site"]
site.build_folder = "dist"
[[scope]]
path = "other"
configurations = ["site"]
site.build_folder = "dist"
`;

// site triggers
export const SITE_TRIGGER_BUILD = `import { existsSync,readFileSync,mkdirSync } from 'node:fs';
const page = 'src/index.html';
if (!existsSync(page)) throw new Error('Page deleted');
const text = readFileSync(page,'utf8');
if (text.includes('marked')) throw new Error(text);
mkdirSync('dist',{recursive:true});
`;
