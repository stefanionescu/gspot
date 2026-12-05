import type { RuleExplanations } from '#cli/types/tools.ts';
import { SYNTAX_EXPLANATIONS } from '#cli/config/configurations/shared.ts';

export const FRAME_ANCESTORS = /frame-ancestors/iu;
export const HEADERS_FILE = '_headers';
export const MISSING_HEADER_RULE = 'missing-header';
export const HEADER_EXPLANATIONS = {
    [MISSING_HEADER_RULE]: {
        description:
            'The `/*` block of `_headers` sets `X-Content-Type-Options: nosniff`, a `Referrer-Policy`, and `X-Frame-Options` or a `frame-ancestors` policy.',
        why: 'Without them, browsers guess content types, send full URLs to other sites, and let other sites frame the pages.',
        fix: 'Add the missing headers to the `/*` block.',
        example: 'A `/*` block that sets only `Referrer-Policy: no-referrer` reports `missing-header`.',
    },
    ...SYNTAX_EXPLANATIONS,
} as const satisfies RuleExplanations;
export const REDIRECTS_FILE = '_redirects';
export const REDIRECT_DESTINATION_MESSAGE = 'Start the destination with /, http:// or https://.';
export const REDIRECT_DESTINATION_PREFIXES = ['/', 'http://', 'https://'] as const;
export const REDIRECT_FIELDS = { minimum: 2, maximum: 3 } as const;
export const REDIRECT_FIELDS_MESSAGE = 'Write a redirect as a source, a destination, and an optional status.';
export const REDIRECT_SOURCE_MESSAGE = 'Start the source with /.';
export const REDIRECT_STATUS_CODES = new Set(['200', '301', '302', '303', '307', '308']);
export const REQUIRED_HEADERS = {
    'x-content-type-options': /^nosniff$/iu,
    'referrer-policy': /\S/u,
    'x-frame-options': /^(?:deny|sameorigin)$/iu,
} as const;
