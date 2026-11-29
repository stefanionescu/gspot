export const DUPLICATED_REASON_ERRORS = [
    { key: 'limits.max_file_lines', text: '[limits]\nmax_file_lines = { value = 400, reason = "x" }\n' },
    {
        key: 'docs.allowed_urls',
        text: '[docs]\nallowed_urls = { value = ["https://example.com/docs"], reason = "x" }\n',
    },
];
export const EMPTY_REASONS = ['', 'because'] as const;
export const REVIEWED_REASON = 'Reviewed in tests.';
export const RULE_OPTION_REASON_TABLES = [
    { name: 'root', tables: '[tools.eslint.rules]\nno-console = [{ allow = ["warn"], reason = true }]\n' },
    {
        name: 'override',
        tables: `[[tools.eslint.override]]
paths = ["src/**"]
rules.no-console = [{ allow = ["warn"], reason = true }]
`,
    },
    {
        name: 'plugin',
        tables: `[[tools.eslint.plugins]]
name = "local"
path = "local.mjs"
rules.custom = [{ reason = true }]
`,
    },
];
export const SWIFT_TARGET_REASON_CASES = [
    {
        name: 'a lower limit without a reason',
        lines: 60,
        reason: '',
        errors: [
            'gspot.toml:4: coverage.swift_target.0.reason: A Swift target with a lower line minimum than coverage.min_line_percent needs a reason.',
        ],
    },
    {
        name: 'a lower limit with a reason',
        lines: 60,
        reason: '\nreason = "The generated platform glue cannot be exercised directly."',
        errors: [],
    },
    { name: 'the shared limit without a reason', lines: 80, reason: '', errors: [] },
] as const;
