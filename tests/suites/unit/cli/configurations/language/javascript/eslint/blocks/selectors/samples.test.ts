import type { ESLint } from 'eslint';
import { test, expect } from 'bun:test';
import { sep, relative } from 'node:path';
import { testdir, createFileTree } from 'testdirs';
import { prepareEslint } from '#tests/setup/eslint/lint.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import type { SelectorSample } from '#tests/types/configurations.ts';
import { BASE_SELECTOR_SAMPLES } from '#tests/config/configurations/language/javascript/base-selectors.ts';
import { CONFIGURATION_SELECTOR_SAMPLES } from '#tests/config/configurations/language/javascript/selectors.ts';

async function listSelectorLines(
    eslint: ESLint,
    root: string,
    sample: SelectorSample,
): Promise<Record<string, readonly number[]>> {
    const results = await eslint.lintFiles(Object.keys(sample.files).filter((path) => /\.[jt]sx?$/u.test(path)));
    const lines: Record<string, readonly number[]> = {};
    for (const { filePath, messages } of results) {
        const reported = messages.filter(
            ({ ruleId, message, fatal }) =>
                fatal === true || (ruleId === 'gspot/restricted-syntax' && message.startsWith(sample.message ?? '')),
        );
        if (reported.length === 0) continue;
        const relativePath = relative(root, filePath);
        lines[sep === '/' ? relativePath : relativePath.split(sep).join('/')] = reported.map(({ line }) => line);
    }
    return lines;
}

test.each<SelectorSample>([...BASE_SELECTOR_SAMPLES, ...CONFIGURATION_SELECTOR_SAMPLES])('$name', async (sample) => {
    await using sandbox = await testdir({
        'gspot.toml': buildSandboxSettings(sample.configurations, {
            level: sample.level,
            ...(sample.tables !== undefined && { tables: sample.tables }),
        }),
        ...sample.files,
    });
    const eslint = await prepareEslint(sandbox.path);
    expect(await listSelectorLines(eslint, sandbox.path, sample)).toStrictEqual(sample.findings);
    if (sample.corrected === undefined) return;
    await createFileTree(sandbox.path, sample.corrected);
    expect(await listSelectorLines(eslint, sandbox.path, sample)).toStrictEqual({});
});
