import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { join, toNamespacedPath } from 'node:path';
import { openSession } from '#cli/engine/session.ts';
import { unlink, writeFile } from 'node:fs/promises';
import { fakeNpmTool } from '#tests/setup/cli/tools.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { getManifestTarget } from '#tests/setup/cli/generated-files.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { JSCPD_SCOPE_FINDINGS } from '#tests/config/configurations/general/structure/code.ts';

async function prepareDuplicationSandbox(resources: AsyncDisposableStack): Promise<string> {
    const folder = resources.use(await createGitSandbox({}));
    await fakeNpmTool(folder.path, 'jscpd');
    await createFileTree(folder.path, {
        'gspot.toml': buildSandboxSettings(['bash', 'python'], { level: 'all' }),
        'sample.sh': 'echo example\n',
    });
    using generationSession = await openSession(folder.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(folder.path));
    return folder.path;
}

async function listImportCloneFindings(body: string, lines: number): Promise<Array<{ file: string; message: string }>> {
    await using resources = new AsyncDisposableStack();
    const root = await prepareDuplicationSandbox(resources);
    await createFileTree(root, {
        'first.py': [
            '"""Read one order."""',
            ...Array.from(
                { length: 6 },
                (_, index) => `import first_${String(index)}\n\nfrom first import (\n    b,\n)`,
            ),
            body,
        ].join('\n'),
        'second.py': [
            '"""Read one order."""',
            ...Array.from(
                { length: 6 },
                (_, index) => `import second_${String(index)}\n\nfrom second import (\n    b,\n)`,
            ),
            body,
        ].join('\n'),
    });
    using _spawn = fakeCommands('jscpd', async (command) => {
        const report = {
            duplicates: [
                {
                    lines,
                    firstFile: { name: join(root, 'first.py'), start: 1 },
                    secondFile: { name: join(root, 'second.py'), start: 1 },
                },
            ],
        };
        await writeFile(join(command[command.indexOf('--output') + 1]!, 'jscpd-report.json'), JSON.stringify(report));
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    const findings = await runSandboxCheck(root, 'structure/jscpd');
    return findings.map(({ file, message }) => ({ file, message }));
}

test.each([1, 0])(
    'jscpd exit %i without a report is a check error that keeps the jscpd output in its note and removes its temporary folder',
    async (code) => {
        await using resources = new AsyncDisposableStack();
        const root = await prepareDuplicationSandbox(resources);
        const folders: string[] = [];
        using _spawn = fakeCommands('jscpd', (command) => {
            folders.push(command[command.indexOf('--output') + 1]!);
            return Promise.resolve({
                code,
                stdout: 'The scanner could not write its report.\n',
                stderr: '',
                end: 'exited',
                duration: 1,
            });
        });
        const failed = await runSandboxChecks(root, { only: ['structure/jscpd'] });
        expect(folders, JSON.stringify(failed.report)).toHaveLength(1);
        expect(failed.report.checks).toMatchObject([{ check: 'structure/jscpd', status: 'error', findings: [] }]);
        expect(failed.report.checks[0]!.note).toContain('The scanner could not write its report.');
        expect(existsSync(folders[0]!)).toBe(false);
    },
);

test.each(['relative', 'absolute', 'namespaced'])(
    `%s clone paths are reported only for files the scope covers`,
    async (mode) => {
        await using resources = new AsyncDisposableStack();
        const root = await prepareDuplicationSandbox(resources);
        const absolute = mode === 'namespaced' ? toNamespacedPath(root) : root;
        const prefix = mode === 'relative' ? '' : absolute;
        const previous = { name: join(prefix, 'scripts', 'original.sh'), start: 7, end: 36 };
        const report = {
            duplicates: [
                {
                    lines: 30,
                    firstFile: previous,
                    secondFile: { name: join(prefix, 'scripts', 'café.sh'), start: 3, end: 32 },
                },
                {
                    lines: 30,
                    firstFile: previous,
                    secondFile: { name: join(prefix, 'vendor', 'copy.sh'), start: 1, end: 30 },
                },
            ],
        };
        await createFileTree(root, { 'scripts/café.sh': 'echo clone\n', 'vendor/copy.sh': 'echo vendor\n' });
        using _spawn = fakeCommands('jscpd', async (command) => {
            const work = command[command.indexOf('--output') + 1]!;
            await writeFile(join(work, 'jscpd-report.json'), JSON.stringify(report));
            return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
        });
        const findings = await runSandboxCheck(root, 'structure/jscpd');
        expect(findings.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual([
            ...JSCPD_SCOPE_FINDINGS,
        ]);
    },
);

test('a clone whose lines outside the ignored imports stay under min_duplicate_lines is not reported', async () => {
    expect(await listImportCloneFindings('\nif TYPE_CHECKING:\n    import late\nprint("done")\n', 35)).toStrictEqual(
        [],
    );
});

test('a clone that spans ignored imports is reported with the count of its other lines', async () => {
    const body = Array.from({ length: 8 }, (_, index) => `total += ${String(index)}`).join('\n');
    expect(await listImportCloneFindings(`${body}\n`, 39)).toStrictEqual([
        { file: 'second.py', message: '9 lines repeat first.py:1.' },
    ]);
});

test('jscpd identifies the missing generated file before running the tool', async () => {
    await using resources = new AsyncDisposableStack();
    const root = await prepareDuplicationSandbox(resources);
    const path = getManifestTarget('structure', 'jscpd.json');
    await unlink(join(root, path));
    using tool = fakeCommands('jscpd');
    const { report } = await runSandboxChecks(root, { only: ['structure/jscpd'], stage: 'push' });
    expect(report.checks).toMatchObject([
        {
            check: 'structure/jscpd',
            status: 'error',
            note: `The generated file ${path} is missing. Run gspot install.`,
        },
    ]);
    expect(tool).not.toHaveBeenCalled();
});
