import { test, expect } from 'bun:test';
import { DOCKER_DAEMON_NOTE } from '#cli/config/engine.ts';
import { formatRunReport } from '#cli/commands/check/report.ts';
import { STATUS_LABEL_WIDTH } from '#cli/config/commands/check.ts';
import { ENVIRONMENT_CHECK, FAILED_CHECK_REPORT } from '#tests/config/commands/check.ts';
import { ROOT_FOLDER_NAME, PROJECT_DEPENDENCIES_MESSAGE } from '#cli/config/tools/programs.ts';

test('a tool that is missing in several scopes prints one line', () => {
    const missing = {
        ...ENVIRONMENT_CHECK,
        check: 'security/semgrep',
        missing: 'tool' as const,
        note: 'semgrep 0.0.0-test is not installed. Run gspot install.',
    };
    const report = {
        ...FAILED_CHECK_REPORT,
        ignores: [],
        failed: [],
        exitCode: 2,
        checks: [
            { ...missing, scope: '' },
            { ...missing, scope: 'api' },
        ],
    };
    const text = formatRunReport(report, { verbose: false });
    expect(text).toContain(
        'missing  semgrep 0.0.0-test is not installed (security/semgrep in 2 scopes). Run gspot install.\n',
    );
    expect(text).toContain('Missing tools: 1 (run gspot install).');
});

test('the summary counts environments and errors apart from tools', () => {
    const crashed = { ...ENVIRONMENT_CHECK, check: 'python/ruff', status: 'error' as const, note: 'It stopped.' };
    const report = {
        ...FAILED_CHECK_REPORT,
        ignores: [],
        failed: [],
        exitCode: 2,
        checks: [ENVIRONMENT_CHECK, crashed],
    };
    const text = formatRunReport(report, { verbose: false });
    expect(text).toContain(`missing  ${ENVIRONMENT_CHECK.check}  ${ENVIRONMENT_CHECK.note}\n`);
    expect(text).toContain('Missing environments: 1. Errors: 1. Passed: 0 checks.');
});

test.each([
    {
        name: 'a stopped service',
        checks: [
            { ...ENVIRONMENT_CHECK, check: 'nginx/syntax', missing: 'service' as const, note: DOCKER_DAEMON_NOTE },
        ],
        summary: 'Missing services: 1. Passed: 0 checks.',
    },
    {
        name: 'each row of a missing environment',
        checks: [
            ENVIRONMENT_CHECK,
            {
                ...ENVIRONMENT_CHECK,
                check: 'typescript/tsc',
                note: PROJECT_DEPENDENCIES_MESSAGE.replace('{folder}', () => ROOT_FOLDER_NAME),
            },
        ],
        summary: 'Missing environments: 2. Passed: 0 checks.',
    },
])('the summary counts $name apart from tools', ({ checks, summary }) => {
    const report = { ...FAILED_CHECK_REPORT, ignores: [], failed: [], exitCode: 2, checks };
    const text = formatRunReport(report, { verbose: false });
    expect(text).toContain(summary);
    expect(text).not.toContain('Missing tools');
});

test('the summary counts canceled checks apart from errors', () => {
    const crashed = { ...ENVIRONMENT_CHECK, check: 'python/ruff', status: 'error' as const, note: 'It stopped.' };
    const canceled = { ...ENVIRONMENT_CHECK, check: 'bash/shellcheck', status: 'canceled' as const, note: 'Canceled.' };
    const report = { ...FAILED_CHECK_REPORT, ignores: [], failed: [], exitCode: 2, checks: [crashed, canceled] };
    const text = formatRunReport(report, { verbose: false, canceled: true });
    expect(text).toContain('canceled  bash/shellcheck  Canceled.');
    expect(text).toContain('Errors: 1. Canceled: 1 check. Passed: 0 checks.');
});

test.each(['error', 'canceled'] as const)('a row with status %s prints its note once, on the row', (status) => {
    const stopped = { ...ENVIRONMENT_CHECK, check: 'python/ruff', status, note: 'It stopped.' };
    const report = { ...FAILED_CHECK_REPORT, ignores: [], failed: [], exitCode: 2, checks: [stopped] };
    const text = formatRunReport(report, { verbose: false });
    expect(text).toContain(`${status.padEnd(STATUS_LABEL_WIDTH)}  python/ruff  It stopped.\n`);
    expect(text.split('It stopped.')).toHaveLength(2);
});
