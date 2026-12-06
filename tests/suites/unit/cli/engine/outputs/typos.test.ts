import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import type { CheckStop } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { TYPO } from '#tests/config/setup/configurations.ts';
import { getShippedCheck } from '#tests/setup/cli/manifests.ts';
import { TYPO_REPORT, TYPOS_FINDING_CASES } from '#tests/config/engine/outputs.ts';
import { OUTPUT_FORMATS, formatFindings, buildToolOutput } from '#cli/engine/outputs/formats.ts';

test('typos refuses a report of a missing source', async () => {
    const output = { ...TYPO_REPORT, path: 'missing.txt' };
    const stdout = JSON.stringify(output);
    await using sandbox = await testdir({ 'sample.txt': `${TYPO.the}\n` });
    const check = getShippedCheck('spelling/typos');
    const paths = { root: sandbox.path, cwd: sandbox.path };
    expect(() => {
        const toolOutput = buildToolOutput(check, stdout, '', paths);
        return formatFindings(check, OUTPUT_FORMATS[check.output.format].parse(toolOutput), paths);
    }).toThrow(
        matchFields<CheckStop>({
            name: 'CheckStop',
            status: 'error',
            message: expect.stringContaining(output.path) as string,
        }),
    );
});

test('a typos position past the end of its line stops the check with an error', async () => {
    const output = { ...TYPO_REPORT, byte_offset: TYPO.the.length + 1 };
    await using sandbox = await testdir({ 'sample.txt': `${TYPO.the}\n` });
    const check = getShippedCheck('spelling/typos');
    const paths = { root: sandbox.path, cwd: sandbox.path };
    expect(() => {
        const toolOutput = buildToolOutput(check, JSON.stringify(output), '', paths);
        return formatFindings(check, OUTPUT_FORMATS[check.output.format].parse(toolOutput), paths);
    }).toThrow(matchFields<CheckStop>({ name: 'CheckStop', status: 'error' }));
});

test.each(TYPOS_FINDING_CASES)('typos reads $name', async ({ report, source, expected }) => {
    await using sandbox = await testdir({ [report.path]: source });
    const check = getShippedCheck('spelling/typos');
    const paths = { root: sandbox.path, cwd: sandbox.path };
    const toolOutput = buildToolOutput(check, JSON.stringify(report), '', paths);
    expect(formatFindings(check, OUTPUT_FORMATS[check.output.format].parse(toolOutput), paths)).toStrictEqual([
        { check: check.id, ...expected },
    ]);
});
