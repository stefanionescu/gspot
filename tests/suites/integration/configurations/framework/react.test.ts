import { test, expect } from 'bun:test';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { WEB_TSCONFIG, REACT_SAMPLE, CLEAN_COMPONENT } from '#tests/config/integration/components.ts';

const installedSandbox = createSharedSandbox({
    ...({
        configurations: ['typescript', 'react-dom'],
        json: { 'tsconfig.json': WEB_TSCONFIG },
        files: { 'src/Greeting.tsx': CLEAN_COMPONENT },
    } as const),
    dependencies: {
        '@types/react': SANDBOX_PACKAGES['@types/react'],
        react: SANDBOX_PACKAGES.react,
        'react-dom': SANDBOX_PACKAGES['react-dom'],
    },
});

test('javascript/eslint reports react-hooks/rules-of-hooks and passes after the fix', async () => {
    const { check, expected, corrected } = REACT_SAMPLE;
    const failedOutput = await runCheckOnChanges(installedSandbox(), REACT_SAMPLE);
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks.flatMap(({ findings }) => findings)).toMatchObject([expected]);
    const passedOutput = await runCheckOnChanges(installedSandbox(), { ...corrected, check });
    const passed = { ...passedOutput, report: runReportSchema.parse(JSON.parse(passedOutput.stdout)) };
    expect(passed.code, passed.stdout + passed.stderr).toBe(0);
    expect(passed.report.checks).toMatchObject([{ check, status: 'passed', findings: [] }]);
});
