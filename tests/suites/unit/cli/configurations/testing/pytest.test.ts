import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join, posix, resolve } from 'node:path';
import { openSession } from '#cli/engine/session.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import type { CheckResult } from '#cli/types/engine.ts';
import { runCheckCode } from '#cli/engine/run/checks.ts';
import { SHIPPED_RUN } from '#tests/setup/cli/checks.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    COVERAGE_FLAG,
    COVERAGE_PROJECT_FILES,
    COVERAGE_OMISSION_CASES,
} from '#tests/config/configurations/language/python.ts';

async function runPytest(root: string, scopePath: string): Promise<{ result: CheckResult; commands: string[][] }> {
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFileSystem(root));
    const session = await openSession(root);
    const planned = planChecks(session, { only: ['pytest/tests'], stage: 'push' }).find(
        ({ scope }) => scope.path === scopePath,
    )!;
    planned.tool = { name: process.execPath, kind: 'program', installers: {} };
    planned.secondaryTools = [];
    const commands: string[][] = [];
    using _spawn = fakeCommands(process.execPath, (command) => {
        commands.push([...command]);
        return Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
    });
    const result = await runCheckCode(
        { ...session, generation: CHECK_GENERATION },
        planned,
        SHIPPED_RUN.selectCheckCode(planned.check),
        {},
    );
    return { result, commands };
}

test.each(COVERAGE_PROJECT_FILES)(
    'pytest respects $name and only adds its generated omissions as a fallback',
    async ({ files, generated }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['pytest', 'python'], {
                level: 'all',
                tables: 'test_files = ["tests/test_*.py"]\n',
            }),
            'tests/test_example.py': 'def test_example():\n    assert True\n',
            '.venv/.keep': '',
            ...files,
        });
        const { result, commands } = await runPytest(sandbox.path, '');
        expect(result.status, result.note).toBe('passed');
        expect(commands).toHaveLength(1);
        expect(
            commands[0]?.find((argument) => argument.startsWith(COVERAGE_FLAG))?.slice(COVERAGE_FLAG.length) !==
                undefined,
        ).toBe(generated);
        for (const [path, content] of Object.entries(files))
            expect(await readFile(join(sandbox.path, path), 'utf8')).toBe(content);
    },
);

test('pytest gets its folder as a relative test path only in a folder whose name holds a [', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['pytest', 'python'], { tables: '[[scope]]\npath = "sites/[brand]"\n' }),
        'test_root.py': 'def test_root():\n    assert True\n',
        'sites/[brand]/test_brand.py': 'def test_brand():\n    assert True\n',
        '.venv/.keep': '',
    });
    const root = await runPytest(sandbox.path, '');
    const brand = await runPytest(sandbox.path, 'sites/[brand]');
    expect(root.commands[0]).not.toContain('.');
    expect(brand.commands[0]?.at(-1)).toBe('.');
});

test.each(COVERAGE_OMISSION_CASES)('the pytest coverage file $name', async ({ tables, scopePath, omitted }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['pytest', 'python'], { level: 'all', tables }),
        [posix.join(scopePath, 'tests/test_case.py')]: 'def test_case():\n    assert True\n',
        [posix.join(scopePath, 'tests/helpers.py')]: 'value = 2\n',
        [posix.join(scopePath, 'test_example.py')]: 'def test_example():\n    assert True\n',
        '.venv/.keep': '',
    });
    const { commands } = await runPytest(sandbox.path, scopePath);
    const text = await readFile(
        resolve(
            sandbox.path,
            commands[0]?.find((argument) => argument.startsWith(COVERAGE_FLAG))?.slice(COVERAGE_FLAG.length) ?? '',
        ),
        'utf8',
    );
    expect(text.split('\n').slice(text.split('\n').indexOf('omit =') + 1)).toStrictEqual([...omitted]);
});
