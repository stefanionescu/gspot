// generated config
export const HTML_VALIDATE_EXTENDS = ['html-validate:recommended'] as const;
export const HTML_VALIDATE_RULES: Readonly<Record<string, unknown>> = {
    'doctype-style': 'off',
    'void-style': 'off',
    'attr-quotes': 'off',
    'attr-case': 'off',
    'element-case': 'off',
    'no-trailing-whitespace': 'off',
    'require-sri': ['error', { target: 'crossorigin' }],
};

// inline-scripts check
export const ACTIVE_DOCUMENT_TYPES = new Set(['text/html', 'application/xhtml+xml', 'image/svg+xml']);
export const DOCUMENT_URL_ATTRIBUTES: ReadonlyMap<string, readonly string[]> = new Map([
    ['a', ['href', 'xlink:href']],
    ['area', ['href']],
    ['iframe', ['src']],
    ['frame', ['src']],
    ['object', ['data']],
    ['embed', ['src']],
]);
export const EVENT_ATTRIBUTE = /^on[a-z]+$/u;
export const EXECUTABLE_SCRIPT_TYPES: ReadonlySet<string> = new Set([
    '',
    'module',
    'application/ecmascript',
    'application/javascript',
    'application/x-ecmascript',
    'application/x-javascript',
    'text/ecmascript',
    'text/javascript',
    'text/javascript1.0',
    'text/javascript1.1',
    'text/javascript1.2',
    'text/javascript1.3',
    'text/javascript1.4',
    'text/javascript1.5',
    'text/jscript',
    'text/livescript',
    'text/x-ecmascript',
    'text/x-javascript',
]);
export const HTML_RULES = {
    scriptLink: 'script-link',
    inlineScript: 'inline-script',
    handlerAttribute: 'handler-attribute',
} as const;
export const INLINE_SCRIPT_MESSAGE = 'Move executable inline script to a script file.';
export const RELATIVE_URL_BASE = 'https://example.invalid';
export const SCRIPT_SCHEMES = new Set(['javascript:', 'vbscript:']);
export const SURROUNDING_QUOTES = /^["']|["']$/gu;
export const URL_ATTRIBUTES = new Set(['href', 'xlink:href', 'src', 'action', 'formaction', 'data', 'background']);
