import { test, spyOn, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import * as revision from '#cli/engine/copies/revision.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { CLEAN_BASH_SCRIPT } from '#tests/config/setup/languages.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('a staged check with nothing staged prints that and exits 0 without copying the index', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'source.sh': CLEAN_BASH_SCRIPT,
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFiles(sandbox.path));
    commitAll(sandbox.path);
    using copies = spyOn(revision, 'copyRevision');
    const output = await runGspot(sandbox.path, ['check', '--staged', '--json']);
    const checked = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
    expect(checked.code, checked.stdout + checked.stderr).toBe(0);
    expect(checked.report.checks).toStrictEqual([]);
    expect(checked.report.notes).toStrictEqual(['Nothing is staged.']);
    const printed = await runGspot(sandbox.path, ['check', '--staged']);
    expect({ code: printed.code, stdout: printed.stdout }).toStrictEqual({ code: 0, stdout: 'Nothing is staged.\n' });
    expect(copies).not.toHaveBeenCalled();
});
