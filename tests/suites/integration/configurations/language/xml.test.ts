import { test, expect } from 'bun:test';
import { parseCheckReport } from '#tests/setup/cli/commands.ts';
import { runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { shareInstalledSandbox } from '#tests/setup/sandboxes/create.ts';

const installedSandbox = shareInstalledSandbox({ configurations: ['xml'], files: {} });

test('xml/xmllint reports a malformed XML file and passes after the fix', async () => {
    const check = 'xml/xmllint';
    const path = 'settings/feed.xml';
    const failed = parseCheckReport(
        await runCheckOnChanges(installedSandbox(), { check, files: { [path]: '<feed>&missing;</feed>\n' } }),
    );
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks.flatMap(({ findings }) => findings)).toMatchObject([{ file: path, line: 1 }]);
    const passed = parseCheckReport(
        await runCheckOnChanges(installedSandbox(), { check, files: { [path]: '<feed>&amp;</feed>\n' } }),
    );
    expect(passed.code, passed.stdout + passed.stderr).toBe(0);
    expect(passed.report.checks).toMatchObject([{ check, status: 'passed', findings: [] }]);
});
