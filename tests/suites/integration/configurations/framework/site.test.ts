import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { unlink, writeFile } from 'node:fs/promises';
import { runGitStep } from '#tests/setup/system/git.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { pathOutputSchema } from '#tests/schemas/setup.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { SITE_BUILD } from '#tests/setup/system/programs.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CLI_BIN, parsePassingReport } from '#tests/setup/cli/commands.ts';

import {
    SITE_SANDBOX,
    OUTPUT_CASES,
    ALT_TEXT_PAGE,
    TWO_SITE_TABLES,
    MISSING_ALT_PAGE,
    BUILT_HTML_SITES,
    SITE_TRIGGER_BUILD,
} from '#tests/config/integration/sites.ts';

const installedSandbox = createSharedSandbox(SITE_SANDBOX);

test.each([...OUTPUT_CASES])(
    '$check reports its finding in the built site and passes after the fix: $name',
    async (scenario) => {
        const { check, level, tables, files, findings, corrected } = scenario;
        const { root } = installedSandbox();
        const buildCommand = [...SITE_BUILD, '--copy', 'pages=dist'];
        const settings = buildSandboxSettings(['site'], {
            level,
            tables: `[site]\nbuild_command = ${JSON.stringify(buildCommand)}\n${tables}`,
        });
        await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
            files: { 'gspot.toml': settings, ...files },
        });

        const fileUrl = isWindows ? 'file:///' : 'file://';
        const failedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', check, '--json'], {
            cwd: root,
            env: { ...GSPOT_ENVIRONMENT },
        });
        const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
        expect(failed.code, failed.stdout + failed.stderr).toBe(1);
        expect(
            failed.report.checks
                .flatMap((result) => result.findings)
                .map((finding) => ({ ...finding, message: finding.message.replaceAll(fileUrl, '{file-url}') })),
        ).toMatchObject([...findings]);
        for (const [path, text] of Object.entries(corrected)) await writeFile(join(root, path), text);
        const passedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', check, '--json'], {
            cwd: root,
            env: { ...GSPOT_ENVIRONMENT },
        });
        expect(parsePassingReport(passedOutput).checks).toMatchObject([{ check, scope: '' }]);
    },
);

test.each([...BUILT_HTML_SITES])(
    'an html-validate ignore on app/** leaves the same finding in the other site, with $name',
    async (repository) => {
        const { root } = installedSandbox();
        const build = [...SITE_BUILD, '--copy', 'page.html=dist/index.html'];
        const settings = buildSandboxSettings(repository.configurations, {
            level: 'all',
            tables: `[site]\nbuild_command = ${JSON.stringify(build)}\n${TWO_SITE_TABLES}`,
        });
        await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
            files: {
                'gspot.toml': settings,
                ...repository.files,
                'app/page.html': MISSING_ALT_PAGE,
                'other/page.html': MISSING_ALT_PAGE,
            },
        });

        const checkedOutput = await spawnCommand(
            [process.execPath, CLI_BIN, 'check', '--json', '--only', 'site/html-validate'],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
        expect(checked.code, checked.stdout + checked.stderr).toBe(1);
        expect(checked.report.checks).toMatchObject([
            { scope: 'app', status: 'passed', findings: [] },
            {
                scope: 'other',
                status: 'failed',
                findings: [matchFields({ file: 'other/dist/index.html', line: 7, rule: 'wcag/h37' })],
            },
        ]);
        await writeFile(join(root, 'other/page.html'), ALT_TEXT_PAGE);
        const correctedOutput = await spawnCommand(
            [process.execPath, CLI_BIN, 'check', '--json', '--only', 'site/html-validate'],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        const corrected = { ...correctedOutput, report: runReportSchema.parse(JSON.parse(correctedOutput.stdout)) };
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
        expect(corrected.report.checks).toMatchObject([
            { scope: 'app', status: 'passed', findings: [] },
            { scope: 'other', status: 'passed', findings: [] },
        ]);
    },
);

test('HTML Validate reports all 400 missing alt attributes in a built page', async () => {
    const { root } = installedSandbox();
    const buildCommand = [...SITE_BUILD, '--copy', 'pages=dist'];
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['site'], {
                level: 'all',
                tables: `[site]\nbuild_command = ${JSON.stringify(buildCommand)}\n`,
            }),
            'pages/index.html': `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Example</title></head><body>${'<img src="image.png">'.repeat(400)}</body></html>`,
        },
    });

    const failedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'site/html-validate', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const findings = failed.report.checks.flatMap((result) => result.findings);
    expect({ count: findings.length, last: findings.at(-1) }).toMatchObject({
        count: 400,
        last: { file: 'dist/index.html', rule: 'wcag/h37', line: 1 },
    });
});

const buildSettings = stringify({
    site: { build_command: [process.execPath, '-e', SITE_TRIGGER_BUILD] },
    scope: [
        { path: 'child', configurations: ['site'] },
        { path: 'other', configurations: [], removed_configurations: { site: 'No website sources.' } },
    ],
});
const siteFiles = {
    'gspot.toml': buildSandboxSettings(['site'], { tables: buildSettings }),
    'src/index.html': '<p>Root</p>',
    'child/src/index.html': '<p>Child</p>',
    'other/readme.txt': 'A separate project.',
};
const siteCheck = [process.execPath, CLI_BIN, 'check', '--only', 'site/build', '--verbose', '--json'];

test.each(['', 'child/'])('site/build explains and runs for an HTML change under %s', async (prefix) => {
    const page = `${prefix}src/index.html`;
    const scope = prefix.slice(0, -1);
    await using sandbox = await createGitSandbox(siteFiles, { commit: true });
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const output = await spawnCommand([process.execPath, CLI_BIN, 'explain', page, '--json'], options);
    expect(output.code, output.stdout + output.stderr).toBe(0);
    const explanation = pathOutputSchema.parse(JSON.parse(output.stdout));
    expect(explanation.scope).toBe(scope);
    expect(explanation.checks.find(({ check }) => check === 'site/build')).toMatchObject({
        status: 'on',
        runs: 'scope',
    });
    const marker = `marked ${page}`;
    await writeFile(join(sandbox.path, page), marker);
    runGitStep(sandbox.path, ['add', page]);
    for (const paths of [[page], ['--staged'], []]) {
        const result = await spawnCommand([...siteCheck, ...paths], options);
        expect(result.code, result.stdout + result.stderr).toBe(1);
        const { checks } = runReportSchema.parse(JSON.parse(result.stdout));
        const row = checks.find((each) => each.scope === scope);
        expect(row).toMatchObject({
            status: 'failed',
            findings: [{ message: expect.stringContaining(marker) as string }],
        });
        expect(row?.fileCount).toBeGreaterThan(0);
        if (paths.length > 0) expect(row?.fileCount).toBe(1);
    }
});

test('site/build skips files in a scope that removed the site configuration', async () => {
    await using sandbox = await createGitSandbox(siteFiles, { commit: true });
    const unrelated = await spawnCommand([...siteCheck, 'other/readme.txt'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(unrelated.code, unrelated.stdout + unrelated.stderr).toBe(0);
    expect(
        runReportSchema.parse(JSON.parse(unrelated.stdout)).checks.filter((row) => row.status !== 'skipped'),
    ).toStrictEqual([]);
});

test.each(['', 'child/'])('site/build runs for a staged HTML deletion under %s', async (prefix) => {
    const page = `${prefix}src/index.html`;
    const scope = prefix.slice(0, -1);
    await using sandbox = await createGitSandbox(siteFiles, { commit: true });
    await unlink(join(sandbox.path, page));
    runGitStep(sandbox.path, ['add', '-u', page]);
    const deleted = await spawnCommand([...siteCheck, '--staged'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(deleted.code, deleted.stdout + deleted.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(deleted.stdout));
    expect(report.checks.find((row) => row.scope === scope)).toMatchObject({
        status: 'failed',
        fileCount: 1,
        findings: [{ message: expect.stringContaining('Page deleted') as string }],
    });
});
