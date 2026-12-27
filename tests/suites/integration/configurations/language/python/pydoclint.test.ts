import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { PYPROJECT, GOOGLE_PYPROJECT } from '#tests/config/setup/languages.ts';
import { listFindingRows, parsePassingReport } from '#tests/setup/cli/commands.ts';

import {
    PYTHON_SANDBOX,
    ARITHMETIC_MODULE,
    DOCSTRING_MODULES,
    ARITHMETIC_MODULE_PATH,
} from '#tests/config/integration/python.ts';

const PYDOCLINT_CHECK_ARGUMENTS = ['check', '--only', 'python/pydoclint', '--json'] as const;

const installedSandbox = createSharedSandbox(PYTHON_SANDBOX);

test('pydoclint finds the docstring style of each file and does not ask for types again', async () => {
    const { root, run } = installedSandbox();
    const files = Object.fromEntries(
        ['', 'app/'].flatMap((scope) => Object.entries(DOCSTRING_MODULES).map(([file, text]) => [scope + file, text])),
    );
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['python'], {
                level: 'all',
                scopes: [{ path: 'app', configurations: ['python'] }],
            }),
            'pyproject.toml': PYPROJECT,
            'app/pyproject.toml': PYPROJECT,
            ...files,
        },
    });
    const failed = await run(root, PYDOCLINT_CHECK_ARGUMENTS);
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const failedReport = runReportSchema.parse(JSON.parse(failed.stdout));
    expect(failedReport.checks.map(({ scope, status }) => [scope, status])).toStrictEqual([
        ['', 'failed'],
        ['app', 'failed'],
    ]);
    expect(listFindingRows(failedReport)).toStrictEqual(
        ['', 'app/'].flatMap((scope) => [
            { file: `${scope}google.py`, line: 1, rule: 'DOC103' },
            { file: `${scope}numpy.py`, line: 5, rule: 'DOC103' },
        ]),
    );
    for (const [file, text] of Object.entries(files))
        await writeFile(join(root, file), text.replace('amount', 'value'));
    const corrected = await run(root, PYDOCLINT_CHECK_ARGUMENTS);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    const correctedChecks = runReportSchema.parse(JSON.parse(corrected.stdout)).checks;
    expect(correctedChecks.map((check) => [check.scope, check.status, check.findings])).toStrictEqual([
        ['', 'passed', []],
        ['app', 'passed', []],
    ]);
});

test('pydoclint keeps the authored settings that ask for types in docstrings', async () => {
    const { root, run } = installedSandbox();
    const project = `${GOOGLE_PYPROJECT}arg-type-hints-in-docstring = true
check_return_types = true
check-yield-types = true
`;
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['python']),
            'pyproject.toml': project,
            'example/__init__.py': '',
            [ARITHMETIC_MODULE_PATH]: ARITHMETIC_MODULE,
        },
    });
    const untyped = await run(root, PYDOCLINT_CHECK_ARGUMENTS);
    expect(untyped.code, untyped.stdout + untyped.stderr).toBe(1);
    const untypedRows = listFindingRows(runReportSchema.parse(JSON.parse(untyped.stdout)));
    expect(untypedRows).toStrictEqual(
        [3, 15].flatMap((line) =>
            ['DOC109', 'DOC110', 'DOC105', 'DOC203'].map((rule) => ({ file: ARITHMETIC_MODULE_PATH, line, rule })),
        ),
    );
    await writeFile(
        join(root, ARITHMETIC_MODULE_PATH),
        ARITHMETIC_MODULE.replaceAll('value: The number.', 'value (int): The number.')
            .replace('Twice the number.', 'int: Twice the number.')
            .replace('Three times the number.', 'int: Three times the number.'),
    );
    const typed = await run(root, PYDOCLINT_CHECK_ARGUMENTS);
    expect(parsePassingReport(typed).checks).toMatchObject([{ check: 'python/pydoclint', scope: '' }]);
});
