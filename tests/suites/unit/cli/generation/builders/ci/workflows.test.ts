import { parse } from 'yaml';
import { test, expect } from 'bun:test';
import { GspotError } from '#cli/system/errors.ts';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_CHECK } from '#cli/config/manifests.ts';
import type { Pipeline } from '#cli/types/generation.ts';
import { TOOL_NODE } from '#cli/config/tools/installers.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { TESTS_PIPELINE } from '#tests/config/generation/builders.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { buildGithubWorkflow } from '#cli/generation/builders/ci/github.ts';
import { buildGitlabWorkflow } from '#cli/generation/builders/ci/gitlab.ts';
import type { GithubWorkflow, GitlabPipeline } from '#tests/types/setup.ts';
import { LINUX_PIPELINE, GITHUB_CI_SETTINGS } from '#tests/config/setup/configurations.ts';

import {
    CI_PINS,
    CI_STEP_NAMES,
    CI_BASE_ARGUMENTS,
    GITHUB_EXPRESSION_MESSAGE,
} from '#cli/config/generation/builders.ts';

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
            tables: `[ci]
enabled = true
provider = "gitlab"
`,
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
        'gspot.toml': buildSandboxSettings([], { tables: GITHUB_CI_SETTINGS }),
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
    expect(jobs['lint']?.steps.at(-1)?.run).toStartWith(`mise exec ${TOOL_NODE} `);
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

test('GitLab keys the mise cache on the tool project and effective runtime pins while GitHub uses a fresh runner', () => {
    const key = (node: string, version: string) => {
        const job = parse(buildGitlabWorkflow({ ...LINUX_PIPELINE, node, version }).content) as {
            gspot: { cache: { key: { files: string[]; prefix: string }; paths: string[] } };
        };
        expect(job.gspot.cache.paths).toStrictEqual(['.cache/mise/']);
        expect(job.gspot.cache.key.files).toStrictEqual(['.gspot/mise.toml', '.gspot/mise.lock']);
        return job.gspot.cache.key.prefix;
    };
    const first = key('node@22', '0.4.9');
    expect(first).toBeTruthy();
    expect(first).toBe(key('node@22', '0.4.9'));
    expect(first).not.toBe(key('node@24', '0.4.9'));
    expect(first).not.toBe(key('node@22', '0.5.0'));
    for (const node of ['node@22', 'node@24']) {
        const workflow = buildGithubWorkflow({ ...LINUX_PIPELINE, node, version: '0.5.0' }).content;
        expect(workflow).toContain('cache: false');
        expect(workflow).toContain(node);
    }
});

test('GitHub and GitLab preserve spaces, single quotes and empty setup arguments', () => {
    const pipeline = { ...LINUX_PIPELINE, setupCommand: ['scripts/setup', 'two words', "Ada's", ''] };
    const expected = `scripts/setup 'two words' 'Ada'"'"'s' ''`;
    const github = parse(buildGithubWorkflow(pipeline).content) as GithubWorkflow;
    const gitlab = parse(buildGitlabWorkflow(pipeline).content) as GitlabPipeline;
    const steps = github.jobs['lint']!.steps.filter((step) => step.name === CI_STEP_NAMES.setup);
    expect(steps.map((step) => step.run?.trimEnd())).toStrictEqual([expected]);
    expect(gitlab.gspot.script.filter((command) => command.startsWith('scripts/setup'))).toStrictEqual([expected]);
});

test('both CI providers install each project once before installing gspot', () => {
    const projectInstall = ['npm ci', '(cd web && pnpm install --frozen-lockfile)'];
    const pipeline = { ...LINUX_PIPELINE, projectInstall };
    const github = parse(buildGithubWorkflow(pipeline).content) as GithubWorkflow;
    const gitlab = parse(buildGitlabWorkflow(pipeline).content) as GitlabPipeline;
    const githubLines = github.jobs['lint']!.steps.flatMap((step) => step.run?.split('\n') ?? []);
    for (const lines of [githubLines, gitlab.gspot.script]) {
        const index = lines.indexOf('gspot install');
        expect(index).toBeGreaterThanOrEqual(projectInstall.length);
        expect(lines.filter((line) => projectInstall.includes(line))).toStrictEqual(projectInstall);
        expect(lines.slice(0, index)).toContain(projectInstall[1]!);
    }
});
