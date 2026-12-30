// assets
export const BASH_MANIFEST = '[configuration]\nname = "bash"\n';
export const PACKAGE_FOLDER = 'workspace % café';

// file reads
export const VALID_UTF8_TEXT = 'valid café\n';

// folders
export const LINKED_GLOBS = [
    { link: '.config', target: '../outside', pattern: '.config/sub/*.toml' },
    { link: '.config/sub', target: '../../outside/sub', pattern: '.config/sub/*.toml' },
    { link: '.config', target: '../outside', pattern: '.config/sub/tool.toml' },
];

// opened files
export const REPLACEMENT_TEXT = 'replacement\n';

// stopped children
export const STOPPED_CAPTURES = [
    ['text', 'timeout'],
    ['text', 'cancellation'],
    ['bytes', 'timeout'],
    ['bytes', 'cancellation'],
] as const;
export const STREAM_FAILURE = 'Test stream failure.';
