import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { BASE_INSTALLED_PATHS } from '#tests/config/integration/general.ts';
import { RUFF_SANDBOX, UNUSED_IMPORT_SOURCE, EXCLUSION_IGNORE_SAMPLE } from '#tests/config/integration/python.ts';

const installedSandbox = createSharedSandbox(RUFF_SANDBOX);

test('Ruff alone reports an unused import, and basedpyright still reports the type error', async () => {
    const { root, run } = installedSandbox();
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
        'sample.py': UNUSED_IMPORT_SOURCE,
    };
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
        removed: BASE_INSTALLED_PATHS.filter((path) => !Object.hasOwn(sourceFiles, path)),
    });

    const command = ['check', '--only', 'python/ruff,python/basedpyright', '--json'];
    const checked = await run(root, command);
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    expect(
        runReportSchema
            .parse(JSON.parse(checked.stdout))
            .checks.flatMap(({ findings }) =>
                findings.map(({ check, file, line, rule }) => ({ check, file, line, rule })),
            ),
    ).toStrictEqual([
        { check: 'python/ruff', file: 'sample.py', line: 3, rule: 'F401' },
        { check: 'python/basedpyright', file: 'sample.py', line: 5, rule: 'reportAssignmentType' },
    ]);
    await writeFile(
        join(root, 'sample.py'),
        `"""An example module."""

TOTAL: int = 1
`,
    );
    const corrected = await run(root, command);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
});

test('Ruff and basedpyright read the file that the ! path of an ignore puts back, and gspot drops the findings of its other files', async () => {
    const { tables, files, findings } = EXCLUSION_IGNORE_SAMPLE;
    const { root, run } = installedSandbox();
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['python'], { tables }),
        ...files,
    };
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
        removed: BASE_INSTALLED_PATHS.filter((path) => !Object.hasOwn(sourceFiles, path)),
    });
    const excluded = await run(root, ['check', '--only', 'python/ruff,python/basedpyright', '--json']);
    expect(excluded.code, excluded.stdout + excluded.stderr).toBe(1);
    const excludedChecks = runReportSchema.parse(JSON.parse(excluded.stdout)).checks;
    expect(excludedChecks.flatMap((result) => result.findings)).toMatchObject([...findings]);
});
