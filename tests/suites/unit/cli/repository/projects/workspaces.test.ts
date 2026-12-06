import { join } from 'node:path';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { RunCache } from '#cli/types/system.ts';
import { symlink, writeFile } from 'node:fs/promises';
import { testdir, type DirectoryJSON } from 'testdirs';
import type { GspotError } from '#cli/system/errors.ts';
import { compareText } from '#cli/system/text/order.ts';
import { UNCLOSED_PACKAGES } from '#tests/config/setup/languages.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { matchFields, captureRejection } from '#tests/setup/cli/matchers.ts';
import { listPackageFiles, listWorkspaceMembers } from '#cli/repository/projects/workspaces.ts';

import {
    OUTSIDE_PATTERNS,
    WORKSPACE_FILE_CASES,
    INACTIVE_LERNA_FILES,
    NESTED_WORKSPACE_FILES,
} from '#tests/config/repository/projects.ts';

const OUTSIDE_WORKSPACE_FILES = [
    ['package.json', '{"workspaces":["../*"]}', 'Workspace glob ../* in package.json ', ''],
    ['pnpm-workspace.yaml', 'packages: ["../outside"]\n', 'Workspace glob ../outside in pnpm-workspace.yaml ', ''],
    [
        'rush.json',
        '{"projects":[{"packageName":"outside","projectFolder":"packages/linked"}]}',
        `Workspace package ${join('packages/linked')} in rush.json `,
        '',
    ],
    [
        'tools/package.json',
        '{"workspaces":["../../outside"]}',
        'Workspace glob ../../outside in tools/package.json ',
        'tools',
    ],
    ['tools/package.json', '{"workspaces":["/etc/*"]}', 'Workspace glob /etc/* in tools/package.json ', 'tools'],
    [
        'tools/package.json',
        '{"workspaces":["packages/*","!../../x"]}',
        'Workspace glob !../../x in tools/package.json ',
        'tools',
    ],
    [
        'tools/rush.json',
        '{"projects":[{"packageName":"outside","projectFolder":"../packages/linked"}]}',
        `Workspace package ${join('../packages/linked')} in tools/rush.json `,
        'tools',
    ],
] as const;

async function listSandboxMembers(files: DirectoryJSON, workspaceFolder?: string): Promise<string[]> {
    await using sandbox = await testdir(files);
    const root = realpathSync(sandbox.path);
    const cache: RunCache = { root, sources: new Map(), texts: new WeakMap(), values: new Map() };
    return listWorkspaceMembers(cache, workspaceFolder);
}

test.each([...WORKSPACE_FILE_CASES])('each workspace file lists its package folders: %j', async (files) => {
    await using sandbox = await createGitSandbox({
        ...files,
        'packages/api/package.json': '{"dependencies":{"express":"5.0.0"}}',
        'packages/lint/package.json': '{"devDependencies":{"eslint":"10.0.0"}}',
    });

    const root = realpathSync(sandbox.path);
    const members = listWorkspaceMembers({ root, sources: new Map(), texts: new WeakMap(), values: new Map() });
    expect(members.toSorted(compareText)).toStrictEqual(['packages/api', 'packages/lint']);
});

test('workspace detection stays inside the folder', async () => {
    await using sandbox = await testdir(NESTED_WORKSPACE_FILES);

    for (const folder of ['child', 'empty']) {
        const root = realpathSync(join(sandbox.path, folder));
        expect(
            listWorkspaceMembers({ root, sources: new Map(), texts: new WeakMap(), values: new Map() }),
        ).toStrictEqual([]);
    }
    await writeFile(join(sandbox.path, 'pnpm-workspace.yaml'), UNCLOSED_PACKAGES);
    const empty = realpathSync(join(sandbox.path, 'empty'));
    const cache: RunCache = { root: empty, sources: new Map(), texts: new WeakMap(), values: new Map() };
    expect(listWorkspaceMembers(cache)).toStrictEqual([]);
});

test.each([...OUTSIDE_WORKSPACE_FILES])(
    'workspace detection refuses a package folder outside the repository, listed in %s, and names what leaves it',
    async (path, declaration, message, workspaceFolder) => {
        await using sandbox = await testdir({
            'project/package.json': '{}',
            [`project/${path}`]: declaration,
            'project/packages/.keep': '',
            'outside/package.json': '{"name":"outside"}',
            'outside/app/package.json': '{"name":"outside-app"}',
        });

        const root = join(sandbox.path, 'project');
        await symlink('../../outside', join(root, 'packages/linked'), 'dir');
        const refusal = await captureRejection(
            Promise.try(() =>
                listWorkspaceMembers(
                    { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() },
                    workspaceFolder,
                ),
            ),
        );
        expect(refusal).toMatchObject({ name: 'GspotError', code: 'filesystem' });
        expect(refusal.message).toContain(message);
    },
);

test.each([...OUTSIDE_PATTERNS])('an npm files entry that leaves its package folder is refused: %s', async (entry) => {
    await using sandbox = await testdir({
        'pkg/package.json': JSON.stringify({ files: ['src', entry] }),
        'pkg/src/a.ts': 'export {};\n',
    });

    expect(() => listPackageFiles(sandbox.path, ['pkg/package.json'])).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'filesystem',
            message: expect.stringContaining(`${entry} in pkg/package.json `) as string,
        }),
    );
});

test('an npm files entry that starts with !( leaves out what it names', async () => {
    await using sandbox = await testdir({
        'pkg/package.json': '{"files":["lib","!(internal)"]}',
        'pkg/lib/a.js': '',
        'pkg/other.js': '',
    });

    expect(listPackageFiles(sandbox.path, ['pkg/package.json'])).toStrictEqual(['pkg/lib/a.js']);
});

test('a nested workspace lists a member outside its folder but inside the repository', async () => {
    const files = {
        'tools/package.json': '{"workspaces":["site","../shared"]}',
        'tools/site/package.json': '{}',
        'shared/package.json': '{}',
    };
    expect(await listSandboxMembers(files, 'tools')).toStrictEqual(['shared', 'tools/site']);
});

test('a workspace package.json that starts with a byte order mark stays a workspace folder', async () => {
    const members = await listSandboxMembers({
        'package.json': '{}',
        'pnpm-workspace.yaml': 'packages: ["packages/*"]\n',
        'packages/marked/package.json': '\u{FEFF}{"name":"marked"}',
        'packages/plain/package.json': '{"name":"plain"}',
    });
    expect(members).toStrictEqual(['packages/marked', 'packages/plain']);
});

test('a ** workspace pattern leaves out .gspot', async () => {
    const members = await listSandboxMembers({
        'package.json': '{"workspaces":["**"]}',
        'packages/app/package.json': '{"name":"application"}',
        '.gspot/package.json': '{"name":"private-tools"}',
    });
    expect(members).toStrictEqual(['packages/app']);
});

test('workspace detection does not parse an unused lower-priority file', async () => {
    expect(await listSandboxMembers(INACTIVE_LERNA_FILES)).toStrictEqual(['packages/app']);
});

test('an invalid pnpm-workspace.yaml is a GspotError that names the file', async () => {
    const invalid = await captureRejection(listSandboxMembers({ 'package.json': '{}', 'pnpm-workspace.yaml': '{' }));
    expect(invalid).toMatchObject({ name: 'GspotError', code: 'filesystem', cause: expect.any(Error) as Error });
    expect(invalid.message).toContain('pnpm-workspace.yaml');
});

test('a pnpm-workspace.yaml that cannot be read as a file keeps its read error', async () => {
    const unreadable = await captureRejection(
        listSandboxMembers({ 'package.json': '{}', 'pnpm-workspace.yaml/.keep': '' }),
    );
    expect(unreadable).toMatchObject({ code: 'EISDIR' });
});
