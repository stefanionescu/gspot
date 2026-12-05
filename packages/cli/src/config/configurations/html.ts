import type { RuleExplanations } from '#cli/types/tools.ts';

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
export const HTML_EXPLANATIONS = {
    [HTML_RULES.inlineScript]: {
        description: 'No `<script>` element holds executable code inline.',
        why: 'A Content Security Policy without `unsafe-inline` blocks inline code that has no nonce or hash, and a script file can be cached and checked.',
        fix: 'Put the code in a `.js` file, and load it with `<script src="...">`.',
        example: '`<script>start();</script>` reports `inline-script`; `<script src="/start.js"></script>` does not.',
    },
    [HTML_RULES.handlerAttribute]: {
        description: 'No element has an event handler attribute, such as `onclick`.',
        why: 'A handler attribute is inline script, which a strict Content Security Policy blocks.',
        fix: 'Call `addEventListener` in a script file, and remove the attribute.',
        example: '`<button onclick="save()">` reports `handler-attribute`.',
    },
    [HTML_RULES.scriptLink]: {
        description: 'No URL attribute runs code through a `javascript:` URL or a `data:` URL of a script or a page.',
        why: 'The URL runs code that a Content Security Policy and a reviewer cannot see as a file.',
        fix: 'Load the code from a script file, and link to a real page.',
        example: '`<a href="javascript:save()">` reports `script-link`.',
    },
} as const satisfies RuleExplanations;
export const INLINE_SCRIPT_MESSAGE = 'Move executable inline script to a script file.';
export const RELATIVE_URL_BASE = 'https://example.invalid';
export const SCRIPT_SCHEMES = new Set(['javascript:', 'vbscript:']);
export const SURROUNDING_QUOTES = /^["']|["']$/gu;
export const URL_ATTRIBUTES = new Set(['href', 'xlink:href', 'src', 'action', 'formaction', 'data', 'background']);
