import { test, expect } from 'bun:test';
import type { SampleRun } from '#tests/types/setup.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { createSandbox } from '#tests/setup/sandboxes/create.ts';
import { BASH_SANDBOX } from '#tests/config/configurations/shared.ts';
import { assertCheckSample, listReportedChecks } from '#tests/setup/cli/samples.ts';
import { UNUSED_FUNCTION_SAMPLE } from '#tests/config/configurations/language/bash.ts';

const changes: Record<string, (run: SampleRun) => void> = {
    'missing result': ({ report }) => {
        report.checks = [];
    },
    'another check': ({ report }) => {
        report.checks[0]!.check = 'bash/safety';
    },
    'another scope': ({ report }) => {
        report.checks[0]!.scope = 'child';
    },
    'tool error': ({ report }) => {
        report.checks[0]!.status = 'error';
    },
    'unexpected skip': ({ report }) => {
        report.checks[0]!.status = 'skipped';
    },
    'process exit': (run) => {
        run.code = 2;
    },
    'report exit': ({ report }) => {
        report.exitCode = 1;
    },
};

for (const [name, change] of Object.entries(changes)) {
    test(`a corrected check sample rejects ${name}`, async () => {
        await using sandbox = await createSandbox(BASH_SANDBOX);
        const sample = assertCheckSample(
            sandbox,
            UNUSED_FUNCTION_SAMPLE,
            async (project, files) => {
                const run = await listReportedChecks(project, files);
                if (run.code === 0) change(run);
                return run;
            },
            BASH_SANDBOX.cleanSource,
        );
        const error = await captureRejection(sample);
        expect(error.message).toContain('toStrictEqual');
    });
}

test('a check sample rejects the right rule in the wrong file', async () => {
    await using sandbox = await createSandbox(BASH_SANDBOX);
    const sample = { ...UNUSED_FUNCTION_SAMPLE, expected: { ...UNUSED_FUNCTION_SAMPLE.expected, file: 'other.sh' } };
    const error = await captureRejection(
        assertCheckSample(sandbox, sample, listReportedChecks, BASH_SANDBOX.cleanSource),
    );
    expect(error.message).toContain('other.sh');
});
