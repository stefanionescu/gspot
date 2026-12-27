import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { TOOL_NODE } from '#cli/config/tools/installers.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { listProjectInstallLines } from '#cli/generation/builders/ci/installs.ts';

const uv = readConfigurations()
    .get('python')!
    .tools.find(({ name }) => name === 'uv')?.version;

test('CI installs each lockfile with its own package manager and pin, and runs next typegen with the install of its scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [{ path: 'web', configurations: ['nextjs'] }],
        }),
        'package.json': '{"packageManager":"npm@11.10.1"}',
        'package-lock.json': '{"lockfileVersion":3}',
        'uv.lock': 'version = 1\n',
        'web/package.json': '{"packageManager":"pnpm@10.30.0"}',
        'web/pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
    });
    expect(listProjectInstallLines(await openSession(sandbox.path), TOOL_NODE)).toStrictEqual([
        `mise exec ${TOOL_NODE} npm@11.10.1 -- npm ci`,
        `mise exec ${TOOL_NODE} uv@${String(uv)} -- uv sync --locked`,
        `(cd web && mise exec ${TOOL_NODE} pnpm@10.30.0 -- pnpm install --frozen-lockfile)`,
        `(cd web && mise exec ${TOOL_NODE} pnpm@10.30.0 -- pnpm exec next typegen)`,
    ]);
});

test('a Next.js scope without a lockfile gets no setup line', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes: [{ path: 'web', configurations: ['nextjs'] }] }),
        'web/package.json': '{}',
    });
    expect(listProjectInstallLines(await openSession(sandbox.path), TOOL_NODE)).toStrictEqual([]);
});

test('a Next.js scope without a lockfile writes its route types after the install of the workspace that lists it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [
                { path: 'apps/web', configurations: ['nextjs'] },
                { path: 'site', configurations: ['nextjs'] },
            ],
        }),
        'package.json': '{"packageManager":"pnpm@10.30.0"}',
        'pnpm-workspace.yaml': 'packages:\n  - apps/*\n',
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
        'apps/web/package.json': '{}',
        'site/package.json': '{}',
    });
    expect(listProjectInstallLines(await openSession(sandbox.path), TOOL_NODE)).toStrictEqual([
        `mise exec ${TOOL_NODE} pnpm@10.30.0 -- pnpm install --frozen-lockfile`,
        `(cd apps/web && mise exec ${TOOL_NODE} pnpm@10.30.0 -- pnpm exec next typegen)`,
    ]);
});

test('a uv lockfile covers no Next.js scope, in the scope or above it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [
                { path: 'apps/web', configurations: ['nextjs'] },
                { path: 'services' },
                { path: 'services/web', configurations: ['nextjs'] },
            ],
        }),
        'package.json': '{"packageManager":"pnpm@10.30.0"}',
        'pnpm-workspace.yaml': 'packages:\n  - apps/*\n  - services/*\n',
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
        'apps/web/package.json': '{}',
        'apps/web/uv.lock': 'version = 1\n',
        'services/uv.lock': 'version = 1\n',
        'services/web/package.json': '{}',
    });
    expect(listProjectInstallLines(await openSession(sandbox.path), TOOL_NODE)).toStrictEqual([
        `mise exec ${TOOL_NODE} pnpm@10.30.0 -- pnpm install --frozen-lockfile`,
        `(cd apps/web && mise exec ${TOOL_NODE} uv@${String(uv)} -- uv sync --locked)`,
        `(cd apps/web && mise exec ${TOOL_NODE} pnpm@10.30.0 -- pnpm exec next typegen)`,
        `(cd services && mise exec ${TOOL_NODE} uv@${String(uv)} -- uv sync --locked)`,
        `(cd services/web && mise exec ${TOOL_NODE} pnpm@10.30.0 -- pnpm exec next typegen)`,
    ]);
});

test.each([
    {
        name: 'Yarn',
        files: {
            'package.json': '{"packageManager":"yarn@4.5.0","workspaces":["apps/*"]}',
            'yarn.lock': '__metadata:\n  version: 8\n',
        },
        lines: [
            `mise exec ${TOOL_NODE} yarn@4.5.0 -- yarn install --immutable`,
            `(cd apps/web && mise exec ${TOOL_NODE} yarn@4.5.0 -- yarn exec -- next typegen)`,
        ],
    },
    {
        name: 'Bun',
        files: {
            'package.json': '{"workspaces":["apps/*"]}',
            'bun.lock': '{"lockfileVersion":1}\n',
        },
        lines: ['bun install --frozen-lockfile', '(cd apps/web && bun x --no-install next typegen)'],
    },
])('a $name workspace generates route types with its own package manager', async ({ files, lines }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [{ path: 'apps/web', configurations: ['nextjs'] }],
        }),
        ...files,
        'apps/web/package.json': '{}',
    });
    using session = await openSession(sandbox.path);
    expect(listProjectInstallLines(session, TOOL_NODE)).toStrictEqual([...lines]);
});

test('a nested workspace covers its Next.js package when it also lists a package outside its folder', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [{ path: 'tools' }, { path: 'tools/site', configurations: ['nextjs'] }],
        }),
        'tools/package.json': '{"workspaces":["site","../shared"]}',
        'tools/package-lock.json': '{"lockfileVersion":3}',
        'tools/site/package.json': '{}',
        'shared/package.json': '{}',
    });
    expect(listProjectInstallLines(await openSession(sandbox.path), TOOL_NODE)).toStrictEqual([
        '(cd tools && npm ci)',
        '(cd tools/site && npm exec --no -- next typegen)',
    ]);
});

test('CI reads no local program version: npm runs bare, and an unpinned pnpm stays unpinned', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes: [{ path: 'web' }] }),
        'package.json': '{}',
        'package-lock.json': '{"lockfileVersion":3}',
        'web/package.json': '{}',
        'web/pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
    });
    expect(listProjectInstallLines(await openSession(sandbox.path), TOOL_NODE)).toStrictEqual([
        'npm ci',
        '(cd web && pnpm install --frozen-lockfile)',
    ]);
});

test.each([
    { lockfile: 'yarn.lock', packageManager: undefined, line: 'yarn install --frozen-lockfile' },
    {
        lockfile: 'yarn.lock',
        packageManager: 'yarn@1.22.0',
        line: `mise exec ${TOOL_NODE} yarn@1.22.0 -- yarn install --frozen-lockfile`,
    },
    {
        lockfile: 'yarn.lock',
        packageManager: 'yarn@2.0.0',
        line: `mise exec ${TOOL_NODE} yarn@2.0.0 -- yarn install --immutable`,
    },
    {
        lockfile: 'pnpm-lock.yaml',
        packageManager: 'pnpm@9.0.0',
        line: `mise exec ${TOOL_NODE} pnpm@9.0.0 -- pnpm install --frozen-lockfile`,
    },
])(
    'a yarn.lock installs with --immutable from Yarn 2 on, and another lockfile ignores the version: $lockfile $packageManager',
    async ({ lockfile, packageManager, line }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([]),
            'package.json': JSON.stringify({ packageManager }),
            [lockfile]: '',
        });
        using session = await openSession(sandbox.path);
        expect(listProjectInstallLines(session, TOOL_NODE)).toStrictEqual([line]);
    },
);
