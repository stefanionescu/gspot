import { test, expect } from 'bun:test';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';

const installedSandbox = createSharedSandbox({ configurations: ['xml'], files: {} });

test('xml/xmllint reports a malformed XML file and passes after the fix', async () => {
    const check = 'xml/xmllint';
    const path = 'settings/feed.xml';
    const failedOutput = await runCheckOnChanges(installedSandbox(), {
        check,
        files: { [path]: '<feed>&missing;</feed>\n' },
    });
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks.flatMap(({ findings }) => findings)).toMatchObject([{ file: path, line: 1 }]);
    const passedOutput = await runCheckOnChanges(installedSandbox(), {
        check,
        files: { [path]: '<feed>&amp;</feed>\n' },
    });
    const passed = { ...passedOutput, report: runReportSchema.parse(JSON.parse(passedOutput.stdout)) };
    expect(passed.code, passed.stdout + passed.stderr).toBe(0);
    expect(passed.report.checks).toMatchObject([{ check, status: 'passed', findings: [] }]);
});
