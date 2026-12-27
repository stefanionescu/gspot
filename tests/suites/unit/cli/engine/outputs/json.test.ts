import { test, expect } from 'bun:test';
import type { CheckStop } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { JSON_PREVIEW_LENGTH } from '#cli/config/engine.ts';
import { parseJsonFindings } from '#cli/engine/outputs/json.ts';
import { outputSchema } from '#cli/schemas/manifests/checks.ts';
import { OUTPUT_FORMATS, buildToolOutput, normalizeToolFindings } from '#cli/engine/outputs/formats.ts';

import {
    FIX_FIELD_CASES,
    TWO_LEVEL_FORMAT,
    FLAT_JSON_FINDINGS,
    NESTED_LIST_FORMAT,
    NESTED_LIST_OUTPUT,
    INVALID_FINDING_REPORTS,
} from '#tests/config/engine/outputs.ts';

test('a flat JSON list maps its fields to a finding', () => {
    const stdout = JSON.stringify([{ path: 'nginx.conf', line: 9, plugin: 'ssrf', summary: 'Possible SSRF.' }]);
    const output = {
        format: 'json' as const,
        fields: { file: 'path', line: 'line', rule: 'plugin', message: 'summary' },
    };
    expect(
        parseJsonFindings({
            check: 'nginx/gixy',
            output: outputSchema.parse(output),
            stdout,
            text: stdout,
            root: process.cwd(),
            cwd: process.cwd(),
        }),
    ).toStrictEqual([...FLAT_JSON_FINDINGS]);
});

test('a nested list reads the file from the outer object and the rest from each nested object', () => {
    const stdout = `noise\n${JSON.stringify({
        files: [{ filepath: 'a.sql', violations: [{ start_line_no: 3, code: 'LT01', description: 'Spacing.' }] }],
    })}`;
    const [finding] = parseJsonFindings({
        check: 'sql/sqlfluff',
        output: outputSchema.parse(NESTED_LIST_FORMAT),
        stdout,
        text: stdout,
        root: process.cwd(),
        cwd: process.cwd(),
    });
    expect([finding?.file, finding?.line, finding?.rule]).toStrictEqual(['a.sql', 3, 'LT01']);
});

test('an outer object without its nested list has no findings, as Trivy reports a clean file', () => {
    const stdout = JSON.stringify({ files: [{ filepath: 'clean.sql' }] });
    expect(
        parseJsonFindings({
            check: 'sql/sqlfluff',
            output: outputSchema.parse(NESTED_LIST_FORMAT),
            stdout,
            text: stdout,
            root: process.cwd(),
            cwd: process.cwd(),
        }),
    ).toStrictEqual([]);
});

test.each([
    ['safe', true],
    ['unsafe', false],
    ['display-only', false],
])('a JSON finding with a %s fix is fixable: %s', (applicability, expected) => {
    const output = {
        format: 'json' as const,
        fields: { file: 'filename', message: 'message', fixable: 'fix.applicability' },
    };
    const stdout = JSON.stringify([{ filename: '/repo/a.py', message: 'A message.', fix: { applicability } }]);
    const check = { runs: 'files' as const, id: 'python/ruff', output, fix: ['ruff'] };
    const folders = { root: '/repo', cwd: '/repo' };
    const toolOutput = buildToolOutput(check, stdout, '', folders);
    expect(normalizeToolFindings(check, OUTPUT_FORMATS[check.output.format].parse(toolOutput), folders)).toMatchObject([
        { fixable: expected },
    ]);
});

test.each([...FIX_FIELD_CASES])(
    'a JSON finding of a check with a fix command is fixable when its fix field holds an edit: %s fix field',
    (name, fields, expected) => {
        const output = {
            format: 'json' as const,
            children: ['messages'],
            fields: { file: 'filePath', message: 'message', fixable: 'fix' },
        };
        const stdout = JSON.stringify([{ filePath: '/repo/a.js', messages: [{ message: name, ...fields }] }]);
        const check = {
            runs: 'files' as const,
            id: 'javascript/eslint',
            output,
            fix: ['formatter'],
        };
        const folders = { root: '/repo', cwd: '/repo' };
        const toolOutput = buildToolOutput(check, stdout, '', folders);
        const findings = normalizeToolFindings(check, OUTPUT_FORMATS[check.output.format].parse(toolOutput), folders);
        expect(findings).toMatchObject([{ file: 'a.js', fixable: expected }]);
    },
);

test('a finding of a check without a fix command is not fixable', () => {
    const output = { format: 'json' as const, fields: { file: 'filePath', message: 'message', fixable: 'fix' } };
    const stdout = JSON.stringify([
        { filePath: '/repo/a.js', message: 'A message.', fix: { range: [0, 1], text: '' } },
    ]);
    const check = { runs: 'files' as const, id: 'javascript/eslint', output };
    const folders = { root: '/repo', cwd: '/repo' };
    const fixerCheck = { ...check, fix: ['formatter'] };
    const fixerOutput = buildToolOutput(fixerCheck, stdout, '', folders);
    expect(
        normalizeToolFindings(fixerCheck, OUTPUT_FORMATS[fixerCheck.output.format].parse(fixerOutput), folders),
    ).toMatchObject([{ fixable: true }]);
    const toolOutput = buildToolOutput(check, stdout, '', folders);
    expect(normalizeToolFindings(check, OUTPUT_FORMATS[check.output.format].parse(toolOutput), folders)).toMatchObject([
        { fixable: false },
    ]);
});

test('a tool that counts lines from zero names its line base', () => {
    const stdout = JSON.stringify([{ file: 'a.sql', line: 0, column: 18, rule_name: 'r', message: 'm' }]);
    const output = {
        format: 'json' as const,
        line_base: 0 as const,
        fields: { file: 'file', line: 'line', column: 'column', rule: 'rule_name', message: 'message' },
    };
    const [finding] = parseJsonFindings({
        check: 'postgres/squawk',
        output: outputSchema.parse(output),
        stdout,
        text: stdout,
        root: process.cwd(),
        cwd: process.cwd(),
    });
    expect([finding?.line, finding?.column]).toStrictEqual([1, 19]);
});

test('lists nested two levels down read the file from the top and join several message paths', () => {
    const stdout = JSON.stringify(NESTED_LIST_OUTPUT);
    const [finding] = parseJsonFindings({
        check: 'dependencies/osv-scanner',
        output: outputSchema.parse(TWO_LEVEL_FORMAT),
        stdout,
        text: stdout,
        root: process.cwd(),
        cwd: process.cwd(),
    });
    expect([finding?.file, finding?.rule, finding?.message]).toStrictEqual([
        'bun.lock',
        'GHSA-1',
        'qs: 6.15.3: Denial of service.',
    ]);
});

test('output that holds no JSON is refused with the shortened start of its first line', () => {
    const stdout = 'a'.repeat(JSON_PREVIEW_LENGTH + 20);
    let stop: unknown;
    try {
        parseJsonFindings({
            check: 'x/y',
            output: outputSchema.parse({ format: 'json', list: 'items' }),
            stdout,
            text: stdout,
            root: process.cwd(),
            cwd: process.cwd(),
        });
    } catch (error) {
        stop = error;
    }
    expect(stop).toMatchObject(matchFields<CheckStop>({ name: 'CheckStop', status: 'error' }));
    const { message } = stop as CheckStop;
    expect(message).toEndWith(` ${'a'.repeat(JSON_PREVIEW_LENGTH)}`);
});

test.each([...INVALID_FINDING_REPORTS])('a JSON report with $name is refused', ({ output, stdout }) => {
    expect(() =>
        parseJsonFindings({
            check: 'x/y',
            output: outputSchema.parse(output),
            stdout,
            text: stdout,
            root: process.cwd(),
            cwd: process.cwd(),
        }),
    ).toThrow(matchFields<CheckStop>({ name: 'CheckStop', status: 'error' }));
});
