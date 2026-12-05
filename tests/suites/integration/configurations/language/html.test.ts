import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { shareInstalledSandbox } from '#tests/setup/sandboxes/create.ts';
import { spawnGspot, parseCheckReport } from '#tests/setup/cli/commands.ts';
import { buildSandboxChanges, writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

import {
    OUTLOOK_EMAIL_FILES,
    OUTLOOK_EMAIL_RULES,
    BASE_INSTALLED_FILES,
    OUTLOOK_EMAIL_IGNORES,
} from '#tests/config/integration/general.ts';

const AUTOPLAY_PAGE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Example</title></head>
<body>
<main>
<h1>Example</h1>
<audio src="sound.ogg" autoplay controls></audio>
<video src="movie.mp4" autoplay controls></video>
</main>
</body>
</html>
`;

const CONTROLLED_PLAYBACK_PAGE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Example</title></head>
<body>
<main>
<h1>Example</h1>
<audio src="sound.ogg" controls></audio>
<video src="movie.mp4" controls></video>
</main>
</body>
</html>
`;

const HTML_SANDBOX = {
    configurations: ['html'],
    level: 'all',
    files: BASE_INSTALLED_FILES,
} as const;

const installedSandbox = shareInstalledSandbox(HTML_SANDBOX);

test('html/html-validate reports audio and video autoplay and accepts user-controlled playback', async () => {
    const { root } = installedSandbox();
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['html'], { level: 'all' }),
        'index.html': AUTOPLAY_PAGE,
    };
    await using _sourceChange = await writeSandboxChanges(
        installedSandbox(),
        buildSandboxChanges(HTML_SANDBOX.files, sourceFiles),
    );

    const command = ['check', 'index.html', '--json', '--only', 'html/html-validate'];
    const checked = parseCheckReport(await spawnGspot(root, command));
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    expect(checked.report.checks).toMatchObject([
        {
            check: 'html/html-validate',
            scope: '',
            status: 'failed',
            findings: [
                matchFields({ file: 'index.html', line: 7, column: 24, rule: 'no-autoplay' }),
                matchFields({ file: 'index.html', line: 8, column: 24, rule: 'no-autoplay' }),
            ],
        },
    ]);
    await writeFile(join(root, 'index.html'), CONTROLLED_PLAYBACK_PAGE);
    const corrected = parseCheckReport(await spawnGspot(root, command));
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    expect(corrected.report.checks).toMatchObject([
        { check: 'html/html-validate', scope: '', status: 'passed', findings: [] },
    ]);
});

test('html/html-validate reports the Outlook markup of an email at level all, and path ignores of its rules pass it', async () => {
    const { root } = installedSandbox();
    const sourceFiles = { 'gspot.toml': buildSandboxSettings(['html'], { level: 'all' }), ...OUTLOOK_EMAIL_FILES };
    await using _sourceChange = await writeSandboxChanges(
        installedSandbox(),
        buildSandboxChanges(HTML_SANDBOX.files, sourceFiles),
    );

    const command = ['check', '--json', '--only', 'html/html-validate'];
    const checked = parseCheckReport(await spawnGspot(root, command));
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    const rules = checked.report.checks.flatMap(({ findings }) => findings.map(({ rule }) => rule));
    expect(new Set(rules)).toStrictEqual(new Set(OUTLOOK_EMAIL_RULES));
    await using _ignoreChange = await writeSandboxChanges(installedSandbox(), {
        files: {},
        settings: OUTLOOK_EMAIL_IGNORES,
    });
    const ignored = parseCheckReport(await spawnGspot(root, command));
    expect(ignored.code, ignored.stdout + ignored.stderr).toBe(0);
    expect(ignored.report.checks).toMatchObject([
        { check: 'html/html-validate', scope: '', status: 'passed', findings: [] },
    ]);
});
