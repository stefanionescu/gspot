import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { unlink, writeFile } from 'node:fs/promises';
import { runGitStep } from '#tests/setup/system/git.ts';
import { pathOutputSchema } from '#tests/schemas/setup.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { SITE_BUILD } from '#tests/setup/system/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { spawnGspot, parseRunResult, parsePassingReport } from '#tests/setup/cli/commands.ts';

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
        const failed = parseRunResult(await spawnGspot(root, ['check', '--only', check, '--json']));
        expect(failed.code, failed.stdout + failed.stderr).toBe(1);
        expect(
            failed.report.checks
                .flatMap((result) => result.findings)
                .map((finding) => ({ ...finding, message: finding.message.replaceAll(fileUrl, '{file-url}') })),
        ).toMatchObject([...findings]);
        for (const [path, text] of Object.entries(corrected)) await writeFile(join(root, path), text);
        const passedOutput = await spawnGspot(root, ['check', '--only', check, '--json']);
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

        const checked = parseRunResult(await spawnGspot(root, ['check', '--json', '--only', 'site/html-validate']));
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
        const corrected = parseRunResult(await spawnGspot(root, ['check', '--json', '--only', 'site/html-validate']));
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

    const failed = parseRunResult(await spawnGspot(root, ['check', '--only', 'site/html-validate', '--json']));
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
const SITE_CHECK_ARGUMENTS = ['check', '--only', 'site/build', '--verbose', '--json'];

test.each([
    { name: 'the root', scope: '', page: 'src/index.html', files: 2 },
    { name: 'a child scope', scope: 'child', page: 'child/src/index.html', files: 1 },
])('site/build explains and runs for an HTML change in $name', async ({ scope, page, files }) => {
    await using sandbox = await createGitSandbox(siteFiles, { commit: true });

    const output = await spawnGspot(sandbox.path, ['explain', page, '--json']);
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
    for (const { paths, count } of [
        { paths: [page], count: 1 },
        { paths: ['--staged'], count: 1 },
        { paths: [], count: files },
    ]) {
        const result = await spawnGspot(sandbox.path, [...SITE_CHECK_ARGUMENTS, ...paths]);
        expect(result.code, result.stdout + result.stderr).toBe(1);
        const { checks } = parseRunResult(result).report;
        const row = checks.find((each) => each.scope === scope);
        expect(row).toMatchObject({
            check: 'site/build',
            status: 'failed',
            fileCount: count,
            findings: [{ message: expect.stringContaining(marker) as string }],
        });
    }
});

test('site/build skips files in a scope that removed the site configuration', async () => {
    await using sandbox = await createGitSandbox(siteFiles, { commit: true });
    const unrelated = await spawnGspot(sandbox.path, [...SITE_CHECK_ARGUMENTS, 'other/readme.txt']);
    expect(unrelated.code, unrelated.stdout + unrelated.stderr).toBe(0);
    expect(parseRunResult(unrelated).report.checks.filter((row) => row.status !== 'skipped')).toStrictEqual([]);
});

test.each(['', 'child/'])('site/build runs for a staged HTML deletion under %s', async (prefix) => {
    const page = `${prefix}src/index.html`;
    const scope = prefix.slice(0, -1);
    await using sandbox = await createGitSandbox(siteFiles, { commit: true });
    await unlink(join(sandbox.path, page));
    runGitStep(sandbox.path, ['add', '-u', page]);
    const deleted = await spawnGspot(sandbox.path, [...SITE_CHECK_ARGUMENTS, '--staged']);
    expect(deleted.code, deleted.stdout + deleted.stderr).toBe(1);
    const report = parseRunResult(deleted).report;
    expect(report.checks.find((row) => row.scope === scope)).toMatchObject({
        status: 'failed',
        fileCount: 1,
        findings: [{ message: expect.stringContaining('Page deleted') as string }],
    });
});
