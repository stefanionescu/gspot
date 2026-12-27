import { test, expect, describe } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { isMacos } from '#tests/setup/system/platform.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { expandCommand } from '#cli/engine/run/tool-runs/placeholders.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { parseCommandFindings } from '#cli/engine/run/tool-runs/output.ts';
import { PLUTIL_SAMPLE } from '#tests/config/integration/infrastructure.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';

describe.skipIf(!isMacos)('Xcode samples', () => {
    const installedSandbox = createSharedSandbox({
        install: false,
        configurations: ['xcode'],
        files: {},
    });
    test('xcode/plutil reports app/Info.plist and passes after the fix', async () => {
        await assertCheckSample(installedSandbox(), PLUTIL_SAMPLE, runCheckOnChanges);
    });

    test('xcode/plutil turns a parse error beside a missing file into a note that names both files', async () => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['xcode']),
            'bad.plist': '<plist><dict>',
        });

        using opened = await openSession(sandbox.path);
        const session = { ...opened, generation: CHECK_GENERATION };
        const planned = planChecks(session, { stage: 'commit', only: ['xcode/plutil'] })[0]!;
        const folders = { cwd: sandbox.path, root: sandbox.path };
        const command = expandCommand(session, planned, planned.check.command!, {
            files: ['bad.plist', 'missing.plist'],
            scopePath: '',
            root: sandbox.path,
        }).filter((argument) => typeof argument === 'string');
        const mixed = await spawnCommand(command, { cwd: sandbox.path });
        expect(mixed.code).toBe(1);
        const { findings, note = '' } = parseCommandFindings(planned, mixed, folders, {});
        expect(findings).toBeUndefined();
        expect(note).toContain('bad.plist: ');
        expect(note).toContain('\nmissing.plist: ');
    });
});
