import { expect } from 'bun:test';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import type { Finding, CheckResult } from '#cli/types/engine.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { changeSandbox, writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import type { Sandbox, SampleFix, CheckSample, SandboxChanges } from '#tests/types/setup.ts';

export async function listReportedChecks(
    sandbox: Sandbox,
    sample: SandboxChanges & Pick<CheckSample, 'check' | 'apply'>,
): Promise<readonly CheckResult[]> {
    await using resources = new AsyncDisposableStack();
    const change = sample.apply === true ? writeSandboxChanges : changeSandbox;
    resources.use(await change(sandbox, sample));
    using _environment = overrideEnvironment(GSPOT_ENVIRONMENT);
    const { report } = await runSandboxChecks(sandbox.root, { cwd: sandbox.root, only: [sample.check] });
    return report.checks;
}

/**
Change the sandbox, run `gspot check --only <check> --json` through `sandbox.run`, and restore the sandbox after the
run.
*/
export async function runCheckOnChanges(
    sandbox: Sandbox,
    changes: SandboxChanges & Pick<CheckSample, 'check' | 'apply'>,
): Promise<readonly CheckResult[]> {
    await using resources = new AsyncDisposableStack();
    const change = changes.apply === true ? writeSandboxChanges : changeSandbox;
    resources.use(await change(sandbox, changes));
    const output = await sandbox.run(sandbox.root, ['check', '--only', changes.check, '--json']);
    return runReportSchema.parse(JSON.parse(output.stdout)).checks;
}

/**
Run a sample and its fix with the lister of its runs, and keep the checks that fail or report findings. The sample run
keeps one failed check with the findings of the sample, and the fix run keeps none.
*/
export async function assertCheckSample(
    sandbox: Sandbox,
    sample: CheckSample,
    listChecks: typeof listReportedChecks = listReportedChecks,
    cleanSource?: string,
): Promise<void> {
    const sampleFix: SampleFix = sample.corrected ?? {
        files:
            cleanSource === undefined
                ? {}
                : Object.fromEntries(Object.keys(sample.files).map((path) => [path, cleanSource])),
    };
    const runs = [
        await listChecks(sandbox, sample),
        await listChecks(sandbox, {
            check: sample.check,
            apply: sample.apply,
            files: sampleFix.files,
            settings: sampleFix.settings ?? sample.settings,
            executable: sample.executable,
            removed: sampleFix.removed,
        }),
    ];
    const [failed, passed] = runs.map((checks) =>
        checks.filter(({ status, findings }) => status !== 'passed' || findings.length > 0),
    );
    const findings = (sample.findings ?? [sample.expected]).map((finding) => ({ check: sample.check, ...finding }));
    expect({ failed, passed }).toStrictEqual({
        failed: [
            matchFields<CheckResult>({
                check: sample.check,
                status: 'failed',
                findings: matchFields<Finding[]>(findings),
            }),
        ],
        passed: [],
    });
}
