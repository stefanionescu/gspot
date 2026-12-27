import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import type { LinkFailure } from '#tests/types/integration.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CLI_BIN, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { LINK_PAGE, ROOT_LINK_FILES, LINK_SCOPE_TABLES } from '#tests/config/integration/general.ts';

async function assertLinkFailures(root: string, checkId: string, failures: readonly LinkFailure[]): Promise<void> {
    const checkedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', checkId, '--json'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    expect(checked.code, checked.stdout + checked.stderr).toBe(failures.length === 0 ? 0 : 1);
    expect(checked.report.checks).toMatchObject(
        ['', 'app'].map((scope) => {
            const expected = failures.filter((failure) => failure.scope === scope);
            return {
                check: checkId,
                scope,
                status: expected.length === 0 ? 'passed' : 'failed',
                findings: expected.map(({ file, rule }) => matchFields({ file, rule, line: 3, column: 6 })),
            };
        }),
    );
}

async function assertTextLinks(root: string, checkId: string, target: string): Promise<void> {
    for (const { text, failures } of [
        { text: 'absent', failures: [{ scope: '', file: 'root.md', rule: 'ERROR' }] },
        { text: 'Current%20setup', failures: [] },
    ] as const) {
        await writeFile(join(root, 'root.md'), `# Links\n\nRead [the page](${target}#:~:text=${text}).\n`);
        await assertLinkFailures(root, checkId, failures);
    }
}

test('docs/lychee checks local links, and docs/lychee-external checks web links, fragments, and allowed URLs per scope', async () => {
    const requests: string[] = [];
    using server = Bun.serve({
        hostname: '127.0.0.1',
        port: 0,
        fetch(request) {
            const { pathname } = new URL(request.url);
            requests.push(pathname);
            return pathname === '/page'
                ? new Response(LINK_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
                : new Response('Missing endpoint', { status: 404 });
        },
    });
    const url = server.url.href;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: LINK_SCOPE_TABLES }),
        'root.md': `# Links\n\nRead [the page](${url}missing).\n\n[Root endpoint](${url}root-only)\n`,
        'app/guide.md': `# Links\n\nRead [the page](${url}page#setup).\n\n[Child endpoint](${url}child-only)\n`,
        'page.html': LINK_PAGE,
    });
    commitAll(sandbox.path);
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    await assertLinkFailures(sandbox.path, 'docs/lychee', []);
    expect(requests).toStrictEqual([]);
    await assertLinkFailures(sandbox.path, 'docs/lychee-external', [{ scope: '', file: 'root.md', rule: '404' }]);
    expect(requests.toSorted(compareText)).toStrictEqual(['/missing', '/page']);
    await writeFile(join(sandbox.path, 'root.md'), `# Links\n\nRead [the page](${url}child-only).\n`);
    await assertLinkFailures(sandbox.path, 'docs/lychee-external', [{ scope: '', file: 'root.md', rule: '404' }]);
    await writeFile(join(sandbox.path, 'root.md'), `# Links\n\nRead [the page](${url}page#setup).\n`);
    await assertLinkFailures(sandbox.path, 'docs/lychee-external', []);
    const selected = await spawnCommand([process.execPath, CLI_BIN, 'set', 'level', 'all'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(selected.code, selected.stdout + selected.stderr).toBe(0);
    await assertTextLinks(sandbox.path, 'docs/lychee-external', `${url}page`);
    requests.length = 0;
    await assertTextLinks(sandbox.path, 'docs/lychee', 'page.html');
    expect(requests).toStrictEqual([]);
});

test('docs/lychee reads a root-relative link from the repository root, and leaves a site route to the site', async () => {
    await using sandbox = await createGitSandbox({
        ...ROOT_LINK_FILES,
        'gspot.toml': buildSandboxSettings([], {
            level: 'basic',
            rules: true,
            scopes: [{ path: 'web', configurations: ['site'] }],
            tables: '[scope.site]\nbuild_command = ["node", "build.mjs"]\n',
        }),
    });

    commitAll(sandbox.path);
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const command = ['check', '--only', 'docs/lychee', '--json'];
    const passed = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(parsePassingReport(passed).checks).toMatchObject([
        { check: 'docs/lychee', scope: '' },
        { check: 'docs/lychee', scope: 'web' },
    ]);
    await writeFile(join(sandbox.path, 'root.md'), '# Links\n\nRead [the setup guide](/guides/missing.md).\n');
    const failedOutput = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks.flatMap(({ findings }) => findings)).toStrictEqual([
        matchFields({ file: 'root.md', line: 3, column: 6 }),
    ]);
});

test('docs/lychee passes a link that leaves the repository root, and still reports a broken link beside it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: LINK_SCOPE_TABLES }),
        'root.md': '# Links\n\nRead [the old version](../../../v0.1.0/README.md).\n',
        'app/guide.md': '# Guide\n',
    });
    commitAll(sandbox.path);
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    await assertLinkFailures(sandbox.path, 'docs/lychee', []);
    await writeFile(
        join(sandbox.path, 'root.md'),
        '# Links\n\nRead [gone](gone.md) and [old](../../../v0.1.0/README.md).\n',
    );
    const checkedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'docs/lychee', '--json'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    expect(checked.report.checks.flatMap(({ findings }) => findings)).toMatchObject([{ file: 'root.md', line: 3 }]);
});
