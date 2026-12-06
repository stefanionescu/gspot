// blob hashes
export const SHA1 = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
export const SHA256 = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

// git output
export const ATTRIBUTE_LINES = [
    { line: String.raw`"na\303\257ve.txt" binary`, expected: [{ pattern: '**/naïve.txt', attributes: ['binary'] }] },
    { line: '[attr]gen linguist-generated', expected: [] },
    {
        line: String.raw`"a\ab\bc\fd\ne\rf\tg\vh\\i\"j.txt" text`,
        expected: [{ pattern: '**/a\u{7}b\bc\fd\ne\rf\tg\vh\\i"j.txt', attributes: ['text'] }],
    },
    { line: '"日本語 naïve.txt" text', expected: [{ pattern: '**/日本語 naïve.txt', attributes: ['text'] }] },
    { line: String.raw`"bad\q.txt" text`, expected: [] },
    { line: String.raw`"bad\12.txt" text`, expected: [] },
    { line: String.raw`"bad\400.txt" text`, expected: [] },
];
const CARRIAGE_RETURN_BYTE = 13;
const INVALID_UTF8_BYTE = 255;
const LINE_FEED_BYTE = 10;
export const BINARY_BLOB = [0, LINE_FEED_BYTE, INVALID_UTF8_BYTE, CARRIAGE_RETURN_BYTE, 0] as const;
export const INVALID_BLOBS = [
    {
        name: 'wrong blob terminator',
        output: `${SHA1} blob 1
xX`,
    },
    { name: 'missing header terminator', output: `${SHA1} blob 0` },
    {
        name: 'wrong object identity',
        output: `${SHA256} blob 0

`,
    },
    {
        name: 'non-blob object',
        output: `${SHA1} tree 0

`,
    },
    {
        name: 'unsafe byte count',
        output: `${SHA1} blob 9007199254740992

`,
    },
    {
        name: 'missing body terminator',
        output: `${SHA1} blob 2
ab`,
    },
] as const;
export const TRAILING_BLOB_CHUNKS = [
    {
        name: 'same chunk',
        chunks: [
            `${SHA1} blob 0

trailing`,
        ],
    },
    {
        name: 'next chunk',
        chunks: [
            `${SHA1} blob 0

`,
            'trailing',
        ],
    },
    {
        name: 'after an empty chunk',
        chunks: [
            `${SHA1} blob 0

`,
            '',
            'trailing',
        ],
    },
] as const;

// push revisions
export const PUSHED_COMMIT_MESSAGES = [
    `feat: add the notes

The notes name each step.
`,
    'fix: correct the notes\n',
] as const;

// repository read
export const DUBIOUS_GIT_ENVIRONMENT = {
    GIT_TEST_ASSUME_DIFFERENT_OWNER: '1',
    LC_ALL: 'C',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'safe.directory',
    GIT_CONFIG_VALUE_0: '',
} as const;

// revision files
export const HASH_FORMATS = [
    { format: 'sha1', hashLength: SHA1.length },
    { format: 'sha256', hashLength: SHA256.length },
] as const;
export const INDEX_PATH = 'folder/a\n"é.sql';
export const NON_UTF8_COMMITTED_FILE = {
    files: { 'legacy.sql': new Uint8Array([0x63, 0x61, 0x66, 0xe9]) },
    error: 'The committed text of legacy.sql is not UTF-8. Commit the file as UTF-8.',
} as const;
export const NTFS_PROTECTION_OFF = ['-c', 'core.protectNTFS=false'] as const;
