import { parse } from 'yaml';
import { test, expect } from 'bun:test';
import { GspotError } from '#cli/system/errors.ts';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_CHECK } from '#cli/config/manifests.ts';
import type { Pipeline } from '#cli/types/generation.ts';
import { CI_NODE } from '#cli/config/tools/installers.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import type { GithubWorkflow, GitlabPipeline } from '#tests/types/setup.ts';
import { LINUX_PIPELINE, TESTS_PIPELINE } from '#tests/config/generation/builders.ts';
import { buildGithubWorkflow, buildGitlabWorkflow, listProjectInstallLines } from '#cli/generation/builders/ci.ts';

import {
    CI_PINS,
    CI_STEP_NAMES,
    CI_BASE_ARGUMENTS,
    GITHUB_EXPRESSION_MESSAGE,
} from '#cli/config/generation/builders.ts';

const uv = readConfigurations()
    .get('python')!
    .tools.find(({ name }) => name === 'uv')?.version;

test.each<Partial<Pipeline>>([
    { setupCommand: ['echo', '${{ secrets.DEPLOY_KEY }}'] },
    { projectInstall: ['(cd ${{ github.token }} && npm ci)'] },
])('the GitHub workflow refuses a GitHub expression in %j', (commands) => {
    expect(() => buildGithubWorkflow({ ...LINUX_PIPELINE, ...commands })).toThrow(
        new GspotError('settings', GITHUB_EXPRESSION_MESSAGE),
    );
});

test('each operating system gets a lint job and a tests job on the runner of that system', () => {
    const { jobs } = parse(
        buildGithubWorkflow({
            ...LINUX_PIPELINE,
            operatingSystems: ['linux', 'macos'],
            testChecks: ['vitest/tests'],
        }).content,
    ) as GithubWorkflow;
    const { linux, macos } = CI_PINS.githubRunners;
    expect(Object.entries(jobs).map(([key, job]) => [key, job.name, job['runs-on']])).toStrictEqual([
        ['lint-linux', 'lint (linux)', linux.label],
        ['lint-macos', 'lint (macos)', macos.label],
        ['tests-linux', 'tests (linux)', linux.label],
        ['tests-macos', 'tests (macos)', macos.label],
    ]);
});

test('test checks run in full with no base, in the Test step of the tests job and last in the GitLab job', () => {
    const { jobs } = parse(buildGithubWorkflow(TESTS_PIPELINE).content) as GithubWorkflow;
    expect(Object.keys(jobs)).toStrictEqual(['lint', 'tests']);
    expect(jobs['lint']!.steps.at(-1)?.run).toEndWith(
        ` -- ${GSPOT_CHECK} ${CI_BASE_ARGUMENTS} --skip jest/tests,pytest/tests\n`,
    );
    const tests = jobs['tests']!.steps.at(-1)!;
    expect(tests.run).toEndWith(` -- ${GSPOT_CHECK} --only jest/tests,pytest/tests\n`);
    expect([tests.name, tests.env]).toStrictEqual([CI_STEP_NAMES.test, undefined]);
    expect(jobs['tests']!.steps.slice(0, -1)).toStrictEqual(jobs['lint']!.steps.slice(0, -1));
    const { script } = (parse(buildGitlabWorkflow(TESTS_PIPELINE).content) as GitlabPipeline).gspot;
    expect(script.at(-2)).toEndWith(` -- ${GSPOT_CHECK} ${CI_BASE_ARGUMENTS} --skip jest/tests,pytest/tests`);
    expect(script.at(-1)).toEndWith(` -- ${GSPOT_CHECK} --only jest/tests,pytest/tests`);
});

test('a selected testing configuration gets a tests job on GitHub and one job on GitLab', async () => {
    const files = {
        'package.json': '{"private":true,"devDependencies":{"jest":"30.0.0"}}',
        'source.js': 'export const value = 1;\n',
    };
    await using github = await createGitSandbox({
        ...files,
        'gspot.toml': buildSandboxSettings(['javascript', 'jest'], { tables: '[ci]\nenabled = true\n' }),
    });
    const workflow = parse(
        buildGeneratedFiles(await openSession(github.path)).files.find(
            ({ path }) => path === '.github/workflows/gspot.yml',
        )!.content,
    ) as GithubWorkflow;
    expect(workflow.jobs['lint']?.steps.at(-1)?.run).toEndWith(
        ` -- ${GSPOT_CHECK} ${CI_BASE_ARGUMENTS} --skip jest/tests\n`,
    );
    expect(workflow.jobs['tests']?.steps.at(-1)?.run).toEndWith(` -- ${GSPOT_CHECK} --only jest/tests\n`);
    await using gitlab = await createGitSandbox({
        ...files,
        'gspot.toml': buildSandboxSettings(['javascript', 'jest'], {
            tables: '[ci]\nenabled = true\nprovider = "gitlab"\n',
        }),
    });
    const pipeline = parse(
        buildGeneratedFiles(await openSession(gitlab.path)).files.find(({ path }) => path === '.gitlab/ci/gspot.yml')!
            .content,
    ) as GitlabPipeline;
    expect(Object.keys(pipeline)).toStrictEqual(['gspot']);
    expect(pipeline.gspot.script.at(-1)).toEndWith(`${GSPOT_CHECK} --only jest/tests`);
});

test('a scope with the swift configuration runs the CI jobs on Linux and macOS, with swift/tests in the tests jobs', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], {
            tables: '[ci]\nenabled = true\n',
            scopes: [{ path: 'ios', configurations: ['swift'] }],
        }),
        'ios/Package.swift': '// swift-tools-version: 6.0\n',
    });
    const workflow = parse(
        buildGeneratedFiles(await openSession(sandbox.path)).files.find(
            ({ path }) => path === '.github/workflows/gspot.yml',
        )!.content,
    ) as GithubWorkflow;
    expect(Object.keys(workflow.jobs)).toStrictEqual(['lint-linux', 'lint-macos', 'tests-linux', 'tests-macos']);
    expect(workflow.jobs['lint-macos']?.steps.at(-1)?.run).toEndWith(
        ` -- ${GSPOT_CHECK} ${CI_BASE_ARGUMENTS} --skip swift/tests\n`,
    );
    expect(workflow.jobs['tests-macos']?.steps.at(-1)?.run).toEndWith(` -- ${GSPOT_CHECK} --only swift/tests\n`);
});

test('the GitHub workflow pins each action to a full commit and names its version in a comment', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: '[ci]\nenabled = true\nprovider = "github"\n' }),
    });
    const content = buildGeneratedFiles(await openSession(sandbox.path)).files.find(
        ({ path }) => path === '.github/workflows/gspot.yml',
    )!.content;
    const workflow = parse(content) as GithubWorkflow;
    const actions = Object.values(workflow.jobs).flatMap(({ steps }) => steps.filter(({ uses }) => uses !== undefined));
    const lines = content.split('\n').filter((line) => /\buses:/u.test(line));
    expect(lines).toHaveLength(actions.length);
    for (const line of lines)
        expect(line).toMatch(/^\s+(?:- )?uses: [\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+(?:\.\d+)*$/u);
});

test('a repository without a Node.js pin in mise.toml runs the CI checks under mise exec with the Node.js that gspot is tested with', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: '[ci]\nenabled = true\n' }),
    });
    const { jobs } = parse(
        buildGeneratedFiles(await openSession(sandbox.path)).files.find(
            ({ path }) => path === '.github/workflows/gspot.yml',
        )!.content,
    ) as GithubWorkflow;
    expect(jobs['lint']?.steps.at(-1)?.run).toStartWith(`mise exec ${CI_NODE} `);
});

test('CI runs the checks with the Node.js that .config/mise.toml pins, and leaves out the pin of mise.local.toml', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: '[ci]\nenabled = true\n' }),
        'mise.local.toml': '[tools]\nnode = "20"\n',
        '.config/mise.toml': '[tools]\nnode = "22"\n',
    });
    const { jobs } = parse(
        buildGeneratedFiles(await openSession(sandbox.path)).files.find(
            ({ path }) => path === '.github/workflows/gspot.yml',
        )!.content,
    ) as GithubWorkflow;
    expect(jobs['lint']?.steps.at(-1)?.run).toStartWith('mise exec node@22 ');
});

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
    expect(listProjectInstallLines(await openSession(sandbox.path), CI_NODE)).toStrictEqual([
        `mise exec ${CI_NODE} npm@11.10.1 -- npm ci`,
        `mise exec ${CI_NODE} uv@${String(uv)} -- uv sync --locked`,
        `(cd web && mise exec ${CI_NODE} pnpm@10.30.0 -- pnpm install --frozen-lockfile)`,
        `(cd web && mise exec ${CI_NODE} pnpm@10.30.0 -- pnpm exec next typegen)`,
    ]);
});

test('a Next.js scope without a lockfile gets no setup line', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes: [{ path: 'web', configurations: ['nextjs'] }] }),
        'web/package.json': '{}',
    });
    expect(listProjectInstallLines(await openSession(sandbox.path), CI_NODE)).toStrictEqual([]);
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
    expect(listProjectInstallLines(await openSession(sandbox.path), CI_NODE)).toStrictEqual([
        `mise exec ${CI_NODE} pnpm@10.30.0 -- pnpm install --frozen-lockfile`,
        `(cd apps/web && mise exec ${CI_NODE} pnpm@10.30.0 -- pnpm exec next typegen)`,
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
    expect(listProjectInstallLines(await openSession(sandbox.path), CI_NODE)).toStrictEqual([
        `mise exec ${CI_NODE} pnpm@10.30.0 -- pnpm install --frozen-lockfile`,
        `(cd apps/web && mise exec ${CI_NODE} uv@${String(uv)} -- uv sync --locked)`,
        `(cd apps/web && mise exec ${CI_NODE} pnpm@10.30.0 -- pnpm exec next typegen)`,
        `(cd services && mise exec ${CI_NODE} uv@${String(uv)} -- uv sync --locked)`,
        `(cd services/web && mise exec ${CI_NODE} pnpm@10.30.0 -- pnpm exec next typegen)`,
    ]);
});

test('a Yarn workspace writes the route types of its Next.js package with yarn exec', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [{ path: 'apps/web', configurations: ['nextjs'] }],
        }),
        'package.json': '{"packageManager":"yarn@4.5.0","workspaces":["apps/*"]}',
        'yarn.lock': '__metadata:\n  version: 8\n',
        'apps/web/package.json': '{}',
    });
    expect(listProjectInstallLines(await openSession(sandbox.path), CI_NODE)).toStrictEqual([
        `mise exec ${CI_NODE} yarn@4.5.0 -- yarn install --immutable`,
        `(cd apps/web && mise exec ${CI_NODE} yarn@4.5.0 -- yarn exec -- next typegen)`,
    ]);
});

test('a Bun workspace writes the route types of its Next.js package with bun x --no-install', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [{ path: 'apps/web', configurations: ['nextjs'] }],
        }),
        'package.json': '{"workspaces":["apps/*"]}',
        'bun.lock': '{"lockfileVersion":1}\n',
        'apps/web/package.json': '{}',
    });
    expect(listProjectInstallLines(await openSession(sandbox.path), CI_NODE)).toStrictEqual([
        'bun install --frozen-lockfile',
        '(cd apps/web && bun x --no-install next typegen)',
    ]);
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
    expect(listProjectInstallLines(await openSession(sandbox.path), CI_NODE)).toStrictEqual([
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
    expect(listProjectInstallLines(await openSession(sandbox.path), CI_NODE)).toStrictEqual([
        'npm ci',
        '(cd web && pnpm install --frozen-lockfile)',
    ]);
});
