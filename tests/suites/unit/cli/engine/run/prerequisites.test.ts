import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { mkdir, symlink, writeFile } from 'node:fs/promises';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { listDependencyFolders } from '#cli/engine/copies/dependencies.ts';
import { findMissingDependencies } from '#cli/engine/run/prerequisites.ts';

async function createDependencyEntry(kind: string, modules: string, root: string): Promise<void> {
    switch (kind) {
        case 'folder': {
            await mkdir(modules);
            break;
        }
        case 'file': {
            await writeFile(modules, '');
            break;
        }
        case 'link to a folder': {
            const folder = join(root, 'packages');
            await mkdir(folder);
            await symlink(folder, modules, 'junction');

            break;
        }
        case 'link to a file': {
            await symlink('source.ts', modules, 'file');
            break;
        }
        case 'broken link': {
            await symlink('missing', modules, 'dir');
            break;
        }
        case 'link loop': {
            await symlink('node_modules', modules, 'dir');
            break;
        }
        // No default
    }
}

test('a check that needs the dependencies of its scope is missing until its folder or one around it holds node_modules, and a scope of only gspot packages needs none', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript']),
        'package.json': '{"private":true,"type":"module","dependencies":{"zod":"4.0.0"}}',
        'tsconfig.json': '{"compilerOptions":{"strict":true},"include":["*.ts"]}',
        'source.ts': 'export const value = 1;\n',
        'app/package.json': '{"private":true,"dependencies":{"zod":"4.0.0"}}',
        'tools/package.json': '{"private":true,"devDependencies":{"@gspothq/cli":"0.0.0-test"}}',
    });
    using session = await openSession(sandbox.path);
    const planned = session.configuredChecks.find(({ check }) => check.id === 'typescript/tsc')!;
    expect(findMissingDependencies(session, planned)).toStrictEqual({
        status: 'missing',
        note: 'Install the project dependencies first: node_modules is missing in the repository root.',
        missing: 'environment',
    });
    expect(
        findMissingDependencies(session, { check: planned.check, scope: { ...planned.scope, path: 'app' } }),
    ).toMatchObject({ status: 'missing' });
    expect(
        findMissingDependencies(session, { check: planned.check, scope: { ...planned.scope, path: 'tools' } }),
    ).toBeUndefined();
    await mkdir(join(sandbox.path, 'node_modules'));
    expect(findMissingDependencies(session, planned)).toBeUndefined();
    expect(
        findMissingDependencies(session, { check: planned.check, scope: { ...planned.scope, path: 'app' } }),
    ).toBeUndefined();
});

test.each([
    ['missing', false],
    ['folder', true],
    ['link to a folder', true],
    ['broken link', false],
    ['file', false],
    ['link to a file', false],
    ['link loop', false],
] as const)('a node_modules entry of type %s agrees in the prerequisite and the copy', async (kind, installed) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript']),
        'package.json': '{"private":true,"dependencies":{"zod":"4.0.0"}}',
        'tsconfig.json': '{"include":["*.ts"]}',
        'source.ts': 'export const value = 1;',
        '.gitignore': 'node_modules/',
    });
    using session = await openSession(sandbox.path);
    const planned = session.configuredChecks.find(({ check }) => check.id === 'typescript/tsc')!;
    const modules = join(sandbox.path, 'node_modules');
    await createDependencyEntry(kind, modules, sandbox.path);
    const folders = listDependencyFolders(sandbox.path, ['']);
    const missing = findMissingDependencies(session, planned);
    expect(folders).toStrictEqual(installed ? ['.'] : []);
    const failure = { status: 'missing', missing: 'environment' } as const;
    const expected = installed ? { status: 'passed' } : failure;
    const blocked = missing === undefined ? undefined : { status: missing.status, missing: missing.missing };
    expect(blocked).toStrictEqual(installed ? undefined : failure);
    using spawn = fakeCommands('tsc', () =>
        Promise.resolve({ code: 0, end: 'exited', duration: 1, stdout: '', stderr: '' }),
    );
    using _tools = fakeToolExecutables(['tsc']);
    const { report } = await runSandboxChecks(session, { only: ['typescript/tsc'] });
    expect(report.checks).toMatchObject([{ check: 'typescript/tsc', findings: [], ...expected }]);
    expect(spawn).toHaveBeenCalledTimes(installed ? 1 : 0);
});
