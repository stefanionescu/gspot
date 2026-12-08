export const MARKDOWN_ASIDE_CLASS = 'starlight-aside';
// A code block takes its file name from the frame of a docs block or the bar of a site window.
export const MARKDOWN_CODE_FRAME = '.expressive-code figure, .window';
export const MARKDOWN_CODE_TITLE = 'figcaption .title, .window-file, .window-title';
export const MARKDOWN_HEADINGS = 'h1, h2, h3, h4, h5, h6';
// The copy of a page sits in the page's folder, where Cloudflare looks for it when a request asks for text/markdown.
export const MARKDOWN_FILE = 'index.md';
// A page that renders with this status has a Markdown copy, and the 404 page, which renders with its own, has none.
export const MARKDOWN_PAGE_STATUS = 200;
export const MARKDOWN_OPTIONS = { bullet: '-', emphasis: '_', fences: true, listItemIndent: 'one', rule: '-' } as const;
// The copy leaves out the chrome of a page, and the mocks that act out a session instead of showing a file or a fact.
export const MARKDOWN_SKIPPED = [
    'script',
    'style',
    'svg',
    'wbr',
    'button',
    'picture',
    'img[alt=""]',
    '[aria-hidden="true"]',
    '[role="tablist"]',
    '.sl-anchor-link',
    '.page-section',
    '.docs-pagination',
    '.expressive-code figcaption',
    '.expressive-code .copy',
    '.window-bar',
    '.window-footer',
    '.timeline',
    '.fix-stream',
    '.window:has(.session, .staged, .run-head, .message, .levels, .tree, .annotation)',
    '.entry-back',
    '.release-cover-link',
].join(', ');
// The conversion copies the tree of a page, so the title of a code block travels as a property of the block.
export const MARKDOWN_TITLE_PROPERTY = 'dataMarkdownTitle';
export const MARKDOWN_TRAILING_LINE = /\n$/u;
export const PAGE_FILE = 'index.html';
