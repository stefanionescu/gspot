import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { mkdir, symlink, readFile, writeFile } from 'node:fs/promises';
import { GSPOT_FOLDER, UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { readSuccessfulBuild } from '#cli/configurations/framework/site/checks/build.ts';
import { runSandboxCheck, planSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

const TOOL_BUILD_SETTINGS = buildSandboxSettings(['site'], {
    level: 'all',
    tables: `[site]\nbuild_command = ${JSON.stringify([process.execPath, join(import.meta.dir, '../../../../../../../setup/programs/fakes/tool.ts')])}\n`,
});

async function readBuiltFiles(root: string, links: Record<string, string>): Promise<string[]> {
    using _build = fakeCommands().mockImplementation(async (_argv, options) => {
        await createFileTree(options.cwd, { 'dist/local.txt': 'local', 'external.txt': 'external' });
        await mkdir(join(options.cwd, 'dist/pages'));
        for (const [path, target] of Object.entries(links)) await symlink(target, join(options.cwd, 'dist', path));
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    using session = await openSession(root);
    const build = await readSuccessfulBuild(
        { ...session, generation: CHECK_GENERATION },
        planSandboxCheck(session, 'site/build'),
    );
    return build.files;
}

test('build: a scope build reads the tracked files at the repository root in its copy', async () => {
    const command = [
        process.execPath,
        join(import.meta.dir, '../../../../../../../setup/programs/fakes/site-build.ts'),
        '--copy',
        '../README.md=dist/index.html',
    ];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            level: 'all',
            tables: `[[scope]]\npath = "docs"\nconfigurations = ["site"]\n[scope.site]\nbuild_command = ${JSON.stringify(command)}\n`,
        }),
        'README.md': '# Project\n',
        'docs/page.md': '# Page\n',
    });
    commitAll(sandbox.path);
    using session = await openSession(sandbox.path);
    const build = await readSuccessfulBuild(
        { ...session, generation: CHECK_GENERATION },
        planSandboxCheck(session, 'site/build', { scope: 'docs' }),
    );
    expect(await readFile(join(build.folder, 'index.html'), 'utf8')).toBe('# Project\n');
});

test('build: a build that reads an untracked file fails until the file is in the paths', async () => {
    const command = [
        process.execPath,
        join(import.meta.dir, '../../../../../../../setup/programs/fakes/site-build.ts'),
        '--copy',
        'local-input.txt=dist/index.html',
    ];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['site'], {
            level: 'all',
            tables: `[site]\nbuild_command = ${JSON.stringify(command)}\n`,
        }),
        'local-input.txt': 'Only available in the working tree.',
    });
    const findings = await runSandboxCheck(sandbox.path, 'site/build', { paths: [] });
    expect(findings).toMatchObject([{ rule: 'build', line: 1 }]);
    expect(findings[0]?.message).toContain(
        command
            .map((argument) =>
                UNQUOTED_ARGUMENT.test(argument) ? argument : `'${argument.replaceAll("'", "'\"'\"'")}'`,
            )
            .join(' '),
    );
    expect(await runSandboxCheck(sandbox.path, 'site/build', { paths: ['local-input.txt'] })).toStrictEqual([]);
});

test('build: a passing build runs in a copy that is removed afterwards and leaves committed dist files and Git status unchanged', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': TOOL_BUILD_SETTINGS,
        '.gitignore': `${GSPOT_FOLDER}/\n`,
        'dist/index.html': 'committed output\n',
    });
    commitAll(sandbox.path);

    let cwd = '';
    using resources = new DisposableStack();
    resources.use(
        fakeCommands().mockImplementation(async (_argv, options) => {
            cwd = options.cwd!;
            await mkdir(join(cwd, 'dist'), { recursive: true });
            await writeFile(join(cwd, 'dist/index.html'), 'isolated output');
            return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
        }),
    );
    using session = await openSession(sandbox.path);
    const result = await runSandboxChecks(session, { only: ['site/build'] });
    expect(result.report.checks).toMatchObject([{ check: 'site/build', status: 'passed' }]);
    session[Symbol.dispose]();
    expect(cwd).not.toBe('');
    expect(existsSync(cwd)).toBe(false);
    expect(runGitStep(sandbox.path, ['status', '--porcelain=v1'])).toBe('');
    expect(await readFile(join(sandbox.path, 'dist/index.html'), 'utf8')).toBe('committed output\n');
});

test('a site build whose output folder is a link stops with an error', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': TOOL_BUILD_SETTINGS, 'page.md': '# Page\n' });
    using _build = fakeCommands().mockImplementation(async (_argv, options) => {
        await mkdir(join(options.cwd, 'output'));
        await symlink('output', join(options.cwd, 'dist'));
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    const error = await captureRejection(runSandboxCheck(sandbox.path, 'site/build'));
    expect(error).toMatchObject({ name: 'CheckStop', status: 'error' });
});

test('build: a dist link that leaves the build folder is refused', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': TOOL_BUILD_SETTINGS, 'page.md': '# Page\n' });
    const outside = await captureRejection(readBuiltFiles(sandbox.path, { 'linked.txt': '../external.txt' }));
    expect(outside).toMatchObject({ name: 'CheckStop', status: 'error' });
    expect(outside.message).toContain('linked.txt');
    expect(await readBuiltFiles(sandbox.path, { 'linked.txt': 'local.txt' })).toStrictEqual([
        'linked.txt',
        'local.txt',
    ]);
    const folder = await captureRejection(readBuiltFiles(sandbox.path, { 'linked-pages': 'pages' }));
    expect(folder).toMatchObject({ name: 'CheckStop', status: 'error' });
    expect(folder.message).toContain('linked-pages');
});

test('build: a failed site build skips every check that reads the build', async () => {
    const failing = [
        process.execPath,
        join(import.meta.dir, '../../../../../../../setup/programs/fakes/tool.ts'),
        '--stderr',
        'Test build failure\n',
        '--exit',
        '1',
    ];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['site'], {
            level: 'all',
            tables: `[site]\nbuild_command = ${JSON.stringify(failing)}\n`,
        }),
        'page.html': '<!doctype html><html lang="en"><title>Example</title></html>',
    });
    const consumers = new Set(
        readConfigurations()
            .get('site')
            ?.checks.filter(({ id, needs }) => id !== 'site/build' && needs?.includes('build') === true)
            .map(({ id }) => id),
    );
    expect(consumers.size).toBeGreaterThan(0);
    const failed = await runSandboxChecks(sandbox.path, { only: ['site/build', ...consumers] });

    expect(
        failed.report.checks
            .map((result) => ({
                check: result.check,
                status: result.status,
                note: result.note,
                message: result.findings[0]?.message,
            }))
            .toSorted((left, right) => compareText(left.check, right.check)),
    ).toMatchObject(
        [
            {
                check: 'site/build',
                status: 'failed',
                message: expect.stringContaining('Test build failure') as string,
            },
            ...[...consumers].map((check) => ({
                check,
                status: 'skipped',
            })),
        ].toSorted((left, right) => compareText(left.check, right.check)),
    );
});

test('build: without site.build_command, the build script runs with the package manager of the repository', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['site'], { level: 'all' }),
        'bun.lock': '{"lockfileVersion":1,"workspaces":{},"packages":{}}\n',
        'package.json': '{"private":true,"scripts":{"build":"astro build"}}\n',
    });
    commitAll(sandbox.path);
    using commands = fakeCommands('bun');
    commands.mockImplementation(async (_argv, options) => {
        await mkdir(join(options.cwd, 'dist'), { recursive: true });
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    const result = await runSandboxChecks(sandbox.path, { only: ['site/build'] });
    expect(result.report.checks).toMatchObject([{ check: 'site/build', status: 'passed' }]);
    expect(commands.mock.calls.map(([command]) => command.slice(1))).toStrictEqual([['run', 'build']]);
});
