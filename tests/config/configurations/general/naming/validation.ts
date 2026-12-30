// identifier limits
export const NAME_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'] as const;
export const NAMING_LIMIT_CASES = [
    { language: 'typescript', category: 'variables', characters: 21, words: 2 },
    { language: 'python', category: 'variables', characters: 23, words: 3 },
] as const;

// naming rules
const ALLOWED_NAME_TABLES = `[[naming.exception]]
paths = ["**"]
allowed_names = ["requestAnimationFrame"]
reason = "The browser API names it."
[[naming.exception]]
paths = ["api/route.ts"]
allowed_names = ["Content-Type"]
reason = "The HTTP header names it."
`;
const HANDLE_PREFIX_TABLES = `[naming]
banned_words = ["handle"]
[[naming.exception]]
paths = ["src/**"]
languages = ["typescript", "javascript"]
categories = ["functions", "methods"]
ignored_prefix = "^handle(?=[A-Z])"
reason = "Event handlers start with handle."
`;
const HANDLE_ROUTE_IDENTIFIER = {
    file: 'src/routes/auth.tsx',
    line: 1,
    column: 1,
    language: 'typescript',
    category: 'functions',
    name: 'handleLogin',
} as const;
const HOOK_PREFIX_TABLES = `[naming]
banned_words = ["handle", "use"]
[[naming.exception]]
paths = ["src/hooks/**"]
categories = ["functions"]
ignored_prefix = "^use(?=[A-Z])"
reason = "A hook starts with use."
`;
export const IDENTIFIER_DEFAULTS = {
    file: 'src/a.ts',
    line: 1,
    column: 1,
    language: 'typescript',
    category: 'functions',
} as const;
export const NAMING_CONFIGURATIONS = ['typescript', 'python', 'bash', 'naming'] as const;
export const NAMING_RULE_CASES = [
    {
        name: 'the JavaScript handle override and a repository use override strip their prefixes only in their own files and languages',
        tables: HOOK_PREFIX_TABLES,
        identifiers: [
            HANDLE_ROUTE_IDENTIFIER,
            { ...HANDLE_ROUTE_IDENTIFIER, file: 'src/hooks/login.ts', name: 'useLogin' },
            { ...HANDLE_ROUTE_IDENTIFIER, file: 'src/routes/login.ts', name: 'useLogin' },
            { ...HANDLE_ROUTE_IDENTIFIER, file: 'src/app.py', language: 'python', name: 'handle_login' },
        ],
        rules: [[], [], ['banned-word'], ['banned-word']],
    },
    {
        name: 'the variable userID has the wrong case',
        tables: '',
        identifiers: [{ name: 'userID', category: 'variables' }],
        rules: [['case']],
    },
    {
        name: 'the class HTTPServer has the wrong case',
        tables: '',
        identifiers: [{ name: 'HTTPServer', category: 'classes' }],
        rules: [['case']],
    },
    {
        name: 'the function processOrder contains a banned word',
        tables: '',
        identifiers: [{ name: 'processOrder', category: 'functions' }],
        rules: [['banned-word']],
    },
    {
        name: 'the variable isNotReady contains a banned word',
        tables: '',
        identifiers: [{ name: 'isNotReady', category: 'variables' }],
        rules: [['banned-word']],
    },
    {
        name: 'the function runToolProcess passes',
        tables: '',
        identifiers: [{ name: 'runToolProcess', category: 'functions' }],
        rules: [[]],
    },
    {
        name: 'the variable processOrder passes',
        tables: '',
        identifiers: [{ name: 'processOrder', category: 'variables' }],
        rules: [[]],
    },
    {
        name: 'the variable isNotable passes',
        tables: '',
        identifiers: [{ name: 'isNotable', category: 'variables' }],
        rules: [[]],
    },
    {
        name: 'the variable userId passes',
        tables: '',
        identifiers: [{ name: 'userId', category: 'variables' }],
        rules: [[]],
    },
    {
        name: 'the variable pointA passes',
        tables: '',
        identifiers: [{ name: 'pointA', category: 'variables' }],
        rules: [[]],
    },
    {
        name: 'the variable awsS3BucketVersioning passes',
        tables: '',
        identifiers: [{ name: 'awsS3BucketVersioning', category: 'variables' }],
        rules: [[]],
    },
    {
        name: 'the class S3Bucket passes',
        tables: '',
        identifiers: [{ name: 'S3Bucket', category: 'classes' }],
        rules: [[]],
    },
    {
        name: 'a Swift name keeps its acronym',
        tables: '',
        identifiers: [{ name: 'avatarURL', category: 'functions', language: 'swift', file: 'a.swift' }],
        rules: [[]],
    },
    {
        name: 'case follows the category, and each dot-separated piece of a file name is checked alone',
        tables: '',
        identifiers: [
            { name: 'my_type', category: 'types' },
            { name: 'bash.test', category: 'files' },
        ],
        rules: [['case'], []],
    },
    {
        name: 'an allow_digits exception accepts a digit only under its paths',
        tables: `[[naming.exception]]
paths = ["tests/acceptance/**"]
allow_digits = true
reason = "Acceptance tests number their steps."
`,
        identifiers: [
            { name: 'user2', category: 'variables', file: 'tests/acceptance/a.ts' },
            { name: 'user2', category: 'variables', file: 'src/a.ts' },
        ],
        rules: [[], ['digits']],
    },
    {
        name: 'cors stays a domain word while core and its word forms remain banned: corsHeaders',
        tables: '',
        identifiers: [{ name: 'corsHeaders', category: 'variables' }],
        rules: [[]],
    },
    {
        name: 'cors stays a domain word while core and its word forms remain banned: coreCount',
        tables: '',
        identifiers: [{ name: 'coreCount', category: 'variables' }],
        rules: [['banned-word']],
    },
    {
        name: 'cors stays a domain word while core and its word forms remain banned: cores',
        tables: '',
        identifiers: [{ name: 'cores', category: 'variables' }],
        rules: [['banned-word']],
    },
    {
        name: 'cors stays a domain word while core and its word forms remain banned: cored',
        tables: '',
        identifiers: [{ name: 'cored', category: 'variables' }],
        rules: [['banned-word']],
    },
    {
        name: 'allowed names and path overrides skip the naming rules',
        tables: ALLOWED_NAME_TABLES,
        identifiers: [
            { name: 'requestAnimationFrame' },
            { name: 'Content-Type', category: 'properties', file: 'api/route.ts' },
            { name: 'Content-Type', category: 'properties', file: 'api/internal.ts' },
        ],
        rules: [[], [], ['case']],
    },
    {
        name: 'a banned word matches a word or a run of words, never the inside of a word',
        tables: '[naming]\nbanned_words = ["widget", "paper trail", "cross-cutting"]\n',
        identifiers: [
            { name: 'widgetPrice' },
            { name: 'subwidget' },
            { name: 'aPaperTrail' },
            { name: 'paperOfTrail' },
            { name: 'crossCuttingRule' },
        ],
        rules: [['banned-word'], [], ['banned-word'], [], ['banned-word']],
    },
    {
        name: 'an ignored_prefix override strips handle from function and method names in its files',
        tables: HANDLE_PREFIX_TABLES,
        identifiers: [
            { name: 'handleSubmit', category: 'functions' },
            { name: 'handleSubmit', category: 'methods' },
            { name: 'handleSubmit', category: 'variables' },
            { name: 'HandleSubmit' },
        ],
        rules: [[], [], ['banned-word'], ['case', 'banned-word']],
    },
] as const;
