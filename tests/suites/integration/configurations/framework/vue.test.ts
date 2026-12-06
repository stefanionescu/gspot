import { test, expect } from 'bun:test';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { VUE_CASES, VUE_SANDBOX } from '#tests/config/integration/components.ts';

const installedSandbox = createSharedSandbox({
    ...VUE_SANDBOX,
    dependencies: { vue: SANDBOX_PACKAGES.vue },
});

test.each([...VUE_CASES])('$check reports $expected.rule and passes after the fix', async (sample) => {
    const { check, expected, corrected } = sample;
    const failedOutput = await runCheckOnChanges(installedSandbox(), sample);
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks.flatMap(({ findings }) => findings)).toMatchObject([expected]);
    const passedOutput = await runCheckOnChanges(installedSandbox(), { ...corrected, check });
    const passed = { ...passedOutput, report: runReportSchema.parse(JSON.parse(passedOutput.stdout)) };
    expect(passed.code, passed.stdout + passed.stderr).toBe(0);
    expect(passed.report.checks).toMatchObject([{ check, status: 'passed', findings: [] }]);
});
