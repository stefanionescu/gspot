import { expect } from 'bun:test';
import { compareText } from '#cli/system/text/order.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { parseRunResult } from '#tests/setup/cli/commands.ts';
import type { Finding, CheckResult } from '#cli/types/engine.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { changeSandbox, writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import type { Sandbox, SampleFix, SampleRun, CheckSample, SandboxChanges } from '#tests/types/setup.ts';

function getSampleFix(sample: CheckSample, cleanSource?: string): SampleFix {
    if (sample.corrected !== undefined) return sample.corrected;
    if (cleanSource === undefined) return { files: {} };
    const files = Object.fromEntries(Object.keys(sample.files).map((path) => [path, cleanSource]));
    return { files };
}

export async function listReportedChecks(
    sandbox: Sandbox,
    sample: SandboxChanges & Pick<CheckSample, 'check' | 'apply'>,
): Promise<SampleRun> {
    await using resources = new AsyncDisposableStack();
    const change = sample.apply === true ? writeSandboxChanges : changeSandbox;
    resources.use(await change(sandbox, sample));
    using _environment = overrideEnvironment(GSPOT_ENVIRONMENT);
    const { report } = await runSandboxChecks(sandbox.root, { cwd: sandbox.root, only: [sample.check], verbose: true });
    return { code: report.exitCode, report };
}

/**
Keep the process status independent of the JSON status. A tool failure can produce a valid report.
*/
export async function runCheckOnChanges(
    sandbox: Sandbox,
    changes: SandboxChanges & Pick<CheckSample, 'check' | 'apply'>,
): Promise<SampleRun> {
    await using resources = new AsyncDisposableStack();
    const change = changes.apply === true ? writeSandboxChanges : changeSandbox;
    resources.use(await change(sandbox, changes));
    const result = await sandbox.run(sandbox.root, ['check', '--only', changes.check, '--json', '--verbose']);
    const { code, report } = parseRunResult(result);
    return { code, report };
}

/**
A missing result and a passing result both have no findings. Require an actual result for both inputs.
*/
export async function assertCheckSample(
    sandbox: Sandbox,
    sample: CheckSample,
    listChecks: typeof listReportedChecks = listReportedChecks,
    cleanSource?: string,
): Promise<void> {
    const sampleFix = getSampleFix(sample, cleanSource);
    const failed = await listChecks(sandbox, sample);
    const corrected = await listChecks(sandbox, {
        check: sample.check,
        apply: sample.apply,
        files: sampleFix.files,
        settings: sampleFix.settings ?? sample.settings,
        executable: sample.executable,
        removed: sampleFix.removed,
    });
    const { check, scope = '', noFiles = [] } = sample;
    const scopes = [scope, ...noFiles].toSorted(compareText);
    const findings = (sample.findings ?? [sample.expected]).map((finding) => ({ check, ...finding }));
    expect([failed.code, failed.report.exitCode, corrected.code, corrected.report.exitCode]).toStrictEqual([
        1, 1, 0, 0,
    ]);
    for (const [status, report] of [
        ['failed', failed.report],
        ['passed', corrected.report],
    ] as const) {
        const expected = scopes.map((name) => {
            if (name !== scope)
                return matchFields<CheckResult>({
                    check,
                    scope: name,
                    status: 'skipped',
                    cause: 'no-files',
                    findings: [],
                });
            return matchFields<CheckResult>({
                check,
                scope,
                status,
                findings: status === 'failed' ? matchFields<Finding[]>(findings) : [],
            });
        });
        expect(report.checks).toStrictEqual(expected);
    }
}
