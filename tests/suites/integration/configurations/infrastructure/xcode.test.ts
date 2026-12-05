import { test, expect, describe } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { isMacos } from '#tests/setup/system/platform.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { buildCheckSession } from '#cli/engine/run/checks.ts';
import { runCommand } from '#tests/setup/system/processes.ts';
import { parseCheckReport } from '#tests/setup/cli/commands.ts';
import { runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { shareInstalledSandbox } from '#tests/setup/sandboxes/create.ts';
import { expandCommand } from '#cli/engine/run/tool-runs/placeholders.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { parseCommandFindings } from '#cli/engine/run/tool-runs/output.ts';

const PLUTIL_SAMPLE = {
    check: 'xcode/plutil',
    files: { 'app/Info.plist': '<plist><dict><key>A</key></plist>\n' },
    expected: { file: 'app/Info.plist' },
    corrected: {
        files: {
            'app/Info.plist':
                '<?xml version="1.0"?><plist version="1.0"><dict><key>A</key><string>value</string></dict></plist>\n',
        },
    },
} as const;

describe.skipIf(!isMacos)('Xcode samples', () => {
    const installedSandbox = shareInstalledSandbox({
        install: false,
        configurations: ['xcode'],
        files: {},
    });
    test('xcode/plutil reports app/Info.plist and passes after the fix', async () => {
        const { check, expected, corrected } = PLUTIL_SAMPLE;
        const failed = parseCheckReport(await runCheckOnChanges(installedSandbox(), PLUTIL_SAMPLE));
        expect(failed.code, failed.stdout + failed.stderr).toBe(1);
        expect(failed.report.checks.flatMap(({ findings }) => findings)).toMatchObject([expected]);
        const passed = parseCheckReport(await runCheckOnChanges(installedSandbox(), { ...corrected, check }));
        expect(passed.code, passed.stdout + passed.stderr).toBe(0);
        expect(passed.report.checks).toMatchObject([{ check, status: 'passed', findings: [] }]);
    });

    test('xcode/plutil turns a parse error beside a missing file into a note that names both files', async () => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['xcode']),
            'bad.plist': '<plist><dict>',
        });

        const session = buildCheckSession(await openSession(sandbox.path), CHECK_GENERATION);
        const planned = planChecks(session, { stage: 'commit', only: ['xcode/plutil'] })[0]!;
        const paths = { cwd: sandbox.path, root: sandbox.path };
        const command = expandCommand(session, planned, planned.check.command!, {
            files: ['bad.plist', 'missing.plist'],
            scopePath: '',
            root: sandbox.path,
        }).filter((argument) => typeof argument === 'string');
        const mixed = await runCommand(command, { cwd: sandbox.path });
        expect(mixed.code).toBe(1);
        const { findings, note = '' } = parseCommandFindings(planned, mixed, paths, {});
        expect(findings).toBeUndefined();
        expect(note).toContain('bad.plist: ');
        expect(note).toContain('\nmissing.plist: ');
    });
});
