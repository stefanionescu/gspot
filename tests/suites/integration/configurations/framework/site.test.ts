import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

import {
    SITE_SANDBOX,
    OUTPUT_CASES,
    ALT_TEXT_PAGE,
    TWO_SITE_TABLES,
    MISSING_ALT_PAGE,
    BUILT_HTML_SITES,
} from '#tests/config/integration/sites.ts';

const installedSandbox = createSharedSandbox(SITE_SANDBOX);

test.each([...OUTPUT_CASES])(
    '$check reports its finding in the built site and passes after the fix: $name',
    async (scenario) => {
        const { check, level, tables, files, findings, corrected } = scenario;
        const { root } = installedSandbox();
        const buildCommand = [
            process.execPath,
            join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/site-build.ts'),
            '--copy',
            'pages=dist',
        ];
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
        const passed = { ...passedOutput, report: runReportSchema.parse(JSON.parse(passedOutput.stdout)) };
        expect(passed.code, passed.stdout + passed.stderr).toBe(0);
        expect(passed.report.checks.flatMap((result) => result.findings)).toStrictEqual([]);
    },
);

test.each([...BUILT_HTML_SITES])(
    'an html-validate ignore on app/** leaves the same finding in the other site, with $name',
    async (repository) => {
        const { root } = installedSandbox();
        const build = [
            process.execPath,
            join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/site-build.ts'),
            '--copy',
            'page.html=dist/index.html',
        ];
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
    const buildCommand = [
        process.execPath,
        join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/site-build.ts'),
        '--copy',
        'pages=dist',
    ];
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
