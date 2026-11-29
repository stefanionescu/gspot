export const SUPPRESSION_REASONS = [
    {
        configuration: 'sql',
        file: 'query.sql',
        bare: '-- noqa: LT01',
        explained: '-- noqa: LT01 -- The query keeps the vendor spacing.',
        rule: 'sqlfluff-no-reason',
    },
    {
        configuration: 'css',
        file: 'source.css',
        bare: '/* stylelint-disable */',
        explained: '/* stylelint-disable -- The vendor sheet keeps its names. */',
        rule: 'stylelint-no-reason',
    },
    {
        configuration: 'html',
        file: 'page.html',
        bare: '<!-- html-validate-disable -->',
        explained: '<!-- [html-validate-disable-next void-style: The embed owns its markup.] -->',
        rule: 'html-validate-no-reason',
    },
    {
        configuration: 'markdown',
        file: 'guide.md',
        bare: '<!-- markdownlint-disable -->',
        explained: '<!-- markdownlint-disable -- The table is generated. -->',
        rule: 'markdownlint-cli2-no-reason',
    },
    {
        configuration: 'swift',
        file: 'Value.swift',
        bare: '// swiftformat:disable blockComments',
        explained: '// swiftformat:disable blockComments - The external declaration retains its layout.',
        rule: 'swiftformat-no-reason',
    },
    {
        configuration: 'swift',
        file: 'Value.swift',
        bare: '// periphery:ignore',
        explained: '// periphery:ignore - The external declaration retains its layout.',
        rule: 'periphery-no-reason',
    },
    {
        configuration: 'typescript',
        file: 'source.ts',
        bare: '// @ts-ignore',
        explained: '// @ts-ignore: A separate sandbox checks the external declaration.',
        rule: 'tsc-no-reason',
    },
    {
        configuration: 'typescript',
        file: 'source.ts',
        bare: '// @ts-expect-error',
        explained: '// @ts-expect-error: A separate sandbox checks the external declaration.',
        rule: 'tsc-no-reason',
    },
    {
        configuration: 'typescript',
        file: 'source.ts',
        bare: '// @ts-nocheck',
        explained: '// @ts-nocheck: A separate sandbox checks the external declaration.',
        rule: 'tsc-no-reason',
    },
    {
        configuration: 'vitest',
        file: 'source.js',
        bare: '/* v8 ignore next */',
        explained: '/* v8 ignore next -- reason: only a full disk reaches this branch */',
        rule: 'vitest-no-reason',
    },
    {
        configuration: 'jest',
        file: 'source.js',
        bare: '/* istanbul ignore next */',
        explained: '/* istanbul ignore next: only a full disk reaches this branch */',
        rule: 'jest-no-reason',
    },
    {
        configuration: 'svelte',
        file: 'Form.svelte',
        bare: '<!-- svelte-ignore a11y_autofocus -->',
        explained: '<!-- svelte-ignore a11y_autofocus - reason: the dialog opens with the search field in focus -->',
        rule: 'svelte-check-no-reason',
    },
] as const;
export const SUPPRESSION_REASON_CASES = [
    {
        name: 'an ESLint reason directly above the suppression counts',
        path: 'source.ts',
        source: `// reason: The external interface requires this call.
// eslint-disable-next-line no-console
console.log(1);
`,
        findings: [],
    },
    {
        name: 'a ShellCheck suppression without a reason is reported',
        path: 'source.sh',
        source: '# shellcheck disable=SC2086\necho $name\n',
        findings: [
            {
                line: 1,
                rule: 'shellcheck-no-reason',
            },
        ],
    },
    {
        name: 'a reason above a blank line does not count',
        path: 'source.ts',
        source: `// reason: The external interface requires this call.

// eslint-disable-next-line no-console
console.log(1);
`,
        findings: [
            {
                line: 3,
                rule: 'eslint-no-reason',
            },
        ],
    },
    {
        name: 'a reason in a string does not count',
        path: 'source.ts',
        source: `const text = "// reason: The external interface requires this call.";
// eslint-disable-next-line no-console
console.log(1);
`,
        findings: [
            {
                line: 2,
                rule: 'eslint-no-reason',
            },
        ],
    },
    {
        name: 'a refused inline reason takes precedence over the preceding reason',
        path: 'source.ts',
        source: `// reason: The external interface requires this call.
// eslint-disable-next-line no-console -- N/A
console.log(1);
`,
        findings: [
            {
                line: 2,
                rule: 'eslint-no-reason',
            },
        ],
    },
] as const;
