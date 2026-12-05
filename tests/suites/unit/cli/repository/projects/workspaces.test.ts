import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { createRunCache } from '#cli/system/cache.ts';
import { symlink, writeFile } from 'node:fs/promises';
import { compareText } from '#cli/system/text/order.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { UNCLOSED_PACKAGES } from '#tests/config/setup/languages.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { WORKSPACE_FILE_CASES } from '#tests/config/repository/projects.ts';
import { listWorkspaceMembers } from '#cli/repository/projects/workspaces.ts';

const INACTIVE_LERNA_FILES = {
    'package.json': '{}',
    'pnpm-workspace.yaml': 'packages: ["packages/*"]\n',
    'lerna.json': 'malformed inactive configuration',
    'packages/app/package.json': '{"name":"inside"}',
} as const;

const NESTED_WORKSPACE_FILES = {
    'package.json': '{"workspaces":["packages/*"]}',
    'pnpm-workspace.yaml': 'packages: ["packages/*"]',
    'packages/parent/package.json': '{"name":"parent"}',
    'child/package.json': '{}',
    'empty/source.py': '',
} as const;

const OUTSIDE_WORKSPACE_FILES = [
    ['package.json', '{"workspaces":["../*"]}', 'A path pattern cannot leave its folder: ../*', ''],
    ['pnpm-workspace.yaml', 'packages: ["../outside"]\n', 'A path pattern cannot leave its folder: ../outside', ''],
    [
        'rush.json',
        '{"projects":[{"packageName":"outside","projectFolder":"packages/linked"}]}',
        `Workspace package ${join('packages/linked')} in rush.json `,
        '',
    ],
    [
        'tools/package.json',
        '{"workspaces":["../../outside"]}',
        'A path pattern cannot leave its folder: ../outside',
        'tools',
    ],
    ['tools/package.json', '{"workspaces":["/etc/*"]}', 'A path pattern cannot leave its folder: /etc/*', 'tools'],
    [
        'tools/package.json',
        '{"workspaces":["packages/*","!../../x"]}',
        'A path pattern cannot leave its folder: ../x',
        'tools',
    ],
    [
        'tools/package.json',
        '{"workspaces":["../packages/*"]}',
        `Workspace package ${join('../packages/linked')} in tools/package.json `,
        'tools',
    ],
] as const;

test.each([...WORKSPACE_FILE_CASES])('each workspace file lists its package folders: %j', async (files) => {
    await using sandbox = await createGitSandbox({
        ...files,
        'packages/api/package.json': '{"dependencies":{"express":"5.0.0"}}',
        'packages/lint/package.json': '{"devDependencies":{"eslint":"10.0.0"}}',
    });

    expect(listWorkspaceMembers(createRunCache(sandbox.path)).toSorted(compareText)).toStrictEqual([
        'packages/api',
        'packages/lint',
    ]);
});

test('workspace detection stays inside the folder', async () => {
    await using sandbox = await testdir(NESTED_WORKSPACE_FILES);

    for (const folder of ['child', 'empty']) {
        const root = join(sandbox.path, folder);
        expect(listWorkspaceMembers(createRunCache(root))).toStrictEqual([]);
    }
    await writeFile(join(sandbox.path, 'pnpm-workspace.yaml'), UNCLOSED_PACKAGES);
    const cache = createRunCache(join(sandbox.path, 'empty'));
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
            Promise.try(() => listWorkspaceMembers(createRunCache(root), workspaceFolder)),
        );
        expect(refusal).toMatchObject({ name: 'GspotError', code: 'filesystem' });
        expect(refusal.message).toContain(message);
    },
);

test('a nested workspace lists a member outside its folder but inside the repository', async () => {
    await using sandbox = await testdir({
        'tools/package.json': '{"workspaces":["site","../shared"]}',
        'tools/site/package.json': '{}',
        'shared/package.json': '{}',
    });
    expect(listWorkspaceMembers(createRunCache(sandbox.path), 'tools')).toStrictEqual(['shared', 'tools/site']);
});

test('a workspace package.json that starts with a byte order mark stays a workspace folder', async () => {
    await using sandbox = await testdir({
        'package.json': '{}',
        'pnpm-workspace.yaml': 'packages: ["packages/*"]\n',
        'packages/marked/package.json': '\u{FEFF}{"name":"marked"}',
        'packages/plain/package.json': '{"name":"plain"}',
    });

    expect(listWorkspaceMembers(createRunCache(sandbox.path))).toStrictEqual(['packages/marked', 'packages/plain']);
});

test('a ** workspace pattern leaves out .gspot', async () => {
    await using sandbox = await testdir({
        'package.json': '{"workspaces":["**"]}',
        'packages/app/package.json': '{"name":"application"}',
        '.gspot/package.json': '{"name":"private-tools"}',
    });

    expect(listWorkspaceMembers(createRunCache(sandbox.path))).toStrictEqual(['packages/app']);
});

test('workspace detection does not parse an unused lower-priority file', async () => {
    await using sandbox = await testdir(INACTIVE_LERNA_FILES);

    expect(listWorkspaceMembers(createRunCache(sandbox.path))).toStrictEqual(['packages/app']);
});

test('an invalid pnpm-workspace.yaml is a GspotError that names the file', async () => {
    await using sandbox = await testdir({ 'package.json': '{}', 'pnpm-workspace.yaml': '{' });

    const invalid = await captureRejection(Promise.try(() => listWorkspaceMembers(createRunCache(sandbox.path))));
    expect(invalid).toMatchObject({ name: 'GspotError', code: 'filesystem', cause: expect.any(Error) as Error });
    expect(invalid.message).toContain('pnpm-workspace.yaml');
});

test('a pnpm-workspace.yaml that cannot be read as a file keeps its read error', async () => {
    await using sandbox = await testdir({ 'package.json': '{}', 'pnpm-workspace.yaml/.keep': '' });

    const unreadable = await captureRejection(Promise.try(() => listWorkspaceMembers(createRunCache(sandbox.path))));
    expect(unreadable).toMatchObject({ code: 'EISDIR' });
});
