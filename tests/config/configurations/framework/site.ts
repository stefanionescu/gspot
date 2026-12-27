// build folders
export const BUILD_FOLDER_CASES = [
    {
        name: 'Docusaurus',
        files: { 'package.json': '{"private":true,"devDependencies":{"@docusaurus/core":"3.0.0"}}' },
        buildFolder: 'build',
    },
    {
        name: 'VitePress',
        files: {
            'package.json': '{"private":true,"devDependencies":{"vitepress":"1.0.0"}}',
            'docs/.vitepress/config.ts': 'export default {};\n',
        },
        buildFolder: 'docs/.vitepress/dist',
    },
] as const;

// purgecss
export const PURGECSS_STYLE_CASES = [
    {
        name: 'owned stylesheet',
        source: { 'theme.css': '.unused { color: red; }' },
        css: '.unused{color:red}',
        expected: ['.unused'],
    },
    { name: 'framework stylesheet', source: {}, css: '.framework{color:red}', expected: [] },
    {
        name: 'framework element named inside an owned word',
        source: { 'theme.css': '.card { background: var(--color-canvas); }\n/* Three cards share a row. */' },
        css: 'hr{border:0}canvas{display:block}',
        expected: [],
    },
    {
        name: 'framework element named in an owned comment',
        source: {
            'theme.css': `/*
hr
*/
.card { color: red; }
`,
        },
        css: 'hr{border:0}',
        expected: [],
    },
    { name: 'owned element', source: { 'theme.css': 'hr { border: 0; }' }, css: 'hr{border:0}', expected: ['hr'] },
    { name: 'framework scoping marker', source: {}, css: '.svelte-abc{color:red}', expected: [] },
    {
        name: 'minified selector',
        source: { 'theme.scss': '.banner > .label { color: red; }' },
        css: '.banner>.label{color:red}',
        expected: ['.banner>.label'],
    },
    {
        name: 'Astro class scoping',
        source: { 'Page.astro': '<style>.unused { color: red; }</style>' },
        css: '.unused:where(.astro-abc){color:red}',
        expected: ['.unused:where(.astro-abc)'],
    },
    {
        name: 'Astro attribute scoping',
        source: { 'Page.astro': '<style>.unused { color: red; }</style>' },
        css: '.unused[data-astro-cid-abc]{color:red}',
        expected: ['.unused[data-astro-cid-abc]'],
    },
    {
        name: 'Svelte scoping',
        source: { 'Page.svelte': '<style>.unused { color: red; }</style>' },
        css: '.unused.svelte-abc{color:red}',
        expected: ['.unused.svelte-abc'],
    },
    {
        name: 'Astro front matter',
        source: {
            'Page.astro': `---
const html = '<style>.unused { color: red; }</style>';
---
<p>Text.</p>
`,
        },
        css: '.unused{color:red}',
        expected: [],
    },
    {
        name: 'component text outside styles',
        source: { 'Page.vue': '<script>const text = ".unused{color:red}";</script>' },
        css: '.unused{color:red}',
        expected: [],
    },
] as const;

// sitemap
export const ALLOWED_LINKS = ['/manual$', '/support$'];
export const INVALID_SITEMAP_URLS = ['/', 'https://example.test/%E0%A4/'];

// unused assets
export const GLOB_ASSET_CASES = [
    {
        path: 'docs/pages/index.astro',
        text: `---
const images = import.meta.glob<ImageMetadata>('../assets/tools/*.svg', { eager: true, import: 'default' });
---
<img src={images[icon].src} />`,
        unused: ['docs/assets/other.svg'],
    },
    {
        path: 'docs/pages/icons.ts',
        text: "const images = import.meta.glob(['/assets/tools/*.svg', '!/assets/tools/spare.svg']);",
        unused: ['docs/assets/other.svg', 'docs/assets/tools/spare.svg'],
    },
    {
        path: 'docs/pages/icons.vue',
        text: "<script setup>const images = import.meta.glob('../assets/tools/*.svg');</script>",
        unused: ['docs/assets/other.svg'],
    },
    {
        path: 'docs/pages/example.ts',
        text: `// import.meta.glob('../assets/tools/*.svg')
const example = "import.meta.glob('../assets/tools/*.svg')";`,
        unused: ['docs/assets/other.svg', 'docs/assets/tools/logo.svg', 'docs/assets/tools/spare.svg'],
    },
] as const;
