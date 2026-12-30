import { test, expect } from 'bun:test';
import { testdir, createFileTree } from 'testdirs';
import { compareText } from '#cli/system/text/order.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import type { SelectorSample } from '#tests/types/configurations.ts';
import { prepareEslint, listLintFindings } from '#tests/setup/eslint/lint.ts';
import { BASE_SELECTOR_SAMPLES } from '#tests/config/configurations/language/javascript/base-selectors.ts';
import { CONFIGURATION_SELECTOR_SAMPLES } from '#tests/config/configurations/language/javascript/selectors.ts';

test.each<SelectorSample>([...BASE_SELECTOR_SAMPLES, ...CONFIGURATION_SELECTOR_SAMPLES])('$name', async (sample) => {
    await using sandbox = await testdir({
        'gspot.toml': buildSandboxSettings(sample.configurations, {
            level: sample.level,
            ...(sample.tables !== undefined && { tables: sample.tables }),
        }),
        ...sample.files,
    });
    const eslint = await prepareEslint(sandbox.path);
    const files = Object.keys(sample.files).filter((path) => /\.[jt]sx?$/u.test(path));
    const rule = 'gspot/restricted-syntax';
    const expected = Object.entries(sample.findings)
        .toSorted(([left], [right]) => compareText(left, right))
        .flatMap(([file, lines]) => lines.map((line) => ({ file, line, rule })));
    const target = sample.message === undefined ? rule : { rule, messagePrefix: sample.message };
    const results = [await listLintFindings(eslint, sandbox.path, files, [target])];
    if (sample.corrected !== undefined) {
        await createFileTree(sandbox.path, sample.corrected);
        results.push(await listLintFindings(eslint, sandbox.path, files, [target]));
    }
    expect(results).toStrictEqual(sample.corrected === undefined ? [expected] : [expected, []]);
});
