import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { getTool } from '#cli/manifests/tools.ts';
import { test, expect, describe } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import type { Sandbox } from '#tests/types/setup.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { listFindingRows } from '#tests/setup/cli/commands.ts';
import { changeSandbox } from '#tests/setup/sandboxes/changes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { host, findMissingBuild } from '#cli/tools/host-builds.ts';
import { BROKEN_IF_SCRIPT } from '#tests/config/setup/languages.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { SEMGREP_SANDBOX, BASE_INSTALLED_PATHS } from '#tests/config/integration/general.ts';

import {
    REPOSITORY_RULE,
    REPOSITORY_BASH_RULE,
    MALFORMED_SEMGREP_RESULTS,
} from '#tests/config/integration/security.ts';

const hasSemgrepBuild = findMissingBuild(getTool(readConfigurations().values(), 'semgrep'), host) === undefined;

async function applyStagedSandboxChanges(sandbox: Sandbox, files: Record<string, string>): Promise<AsyncDisposable> {
    await using resources = new AsyncDisposableStack();
    const removed = BASE_INSTALLED_PATHS.filter((path) => !Object.hasOwn(files, path));
    resources.use(await changeSandbox(sandbox, { files, removed }));
    runGitStep(sandbox.root, ['add', '--all']);
    using generationSession = await openSession(sandbox.root);
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.root));
    return resources.move();
}

describe.skipIf(!hasSemgrepBuild)('semgrep', () => {
    const installedSandbox = createSharedSandbox(SEMGREP_SANDBOX);

    test('Semgrep reports a Bash file it cannot parse as a finding at its position', async () => {
        const sandbox = installedSandbox();
        const sourceFiles = {
            'gspot.toml': buildSandboxSettings(['bash', 'security'], {
                tables: '[security]\nsemgrep_rules = ["security/own.yml"]\n',
            }),
            'scripts/café build.sh': BROKEN_IF_SCRIPT,
            'security/own.yml': REPOSITORY_BASH_RULE,
        };
        await using _sourceChange = await applyStagedSandboxChanges(sandbox, sourceFiles);
        const malformed = await sandbox.run(sandbox.root, ['check', '--only', 'security/semgrep', '--json']);
        expect(malformed.code, malformed.stdout + malformed.stderr).toBe(1);
        expect(runReportSchema.parse(JSON.parse(malformed.stdout)).checks).toMatchObject([
            ...MALFORMED_SEMGREP_RESULTS,
        ]);
        await writeFile(join(sandbox.root, 'scripts/café build.sh'), 'printf "%s\\n" ready\n');
        const corrected = await sandbox.run(sandbox.root, ['check', '--only', 'security/semgrep', '--json']);
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
        const correctedChecks = runReportSchema.parse(JSON.parse(corrected.stdout)).checks;
        expect(correctedChecks).toMatchObject([{ check: 'security/semgrep', status: 'passed', findings: [] }]);
    });

    test('an authored rule file reports a finding through security/semgrep and passes after the fix', async () => {
        const sandbox = installedSandbox();
        const sourceFiles = {
            'gspot.toml': buildSandboxSettings(['typescript', 'security'], {
                tables: '[security]\nsemgrep_rules = ["security/own.yml"]\n',
            }),
            'src/index.ts': `export function double(value: number): number {
    return value * 2;
}
`,
            'src/use.ts': "import { double } from './index.ts';\n\nexport const four = double(2);\n",
            'security/own.yml': REPOSITORY_RULE,
        };
        await using _sourceChange = await applyStagedSandboxChanges(sandbox, sourceFiles);
        const own = await sandbox.run(sandbox.root, ['check', '--only', 'security/semgrep', '--json']);
        expect(own.code, own.stdout + own.stderr).toBe(1);
        const ownReport = runReportSchema.parse(JSON.parse(own.stdout));
        expect(ownReport.checks).toMatchObject([{ check: 'security/semgrep', status: 'failed' }]);
        expect(listFindingRows(ownReport)).toStrictEqual([{ file: 'src/use.ts', line: 3, rule: 'test-no-double' }]);
        await writeFile(join(sandbox.root, 'src/use.ts'), 'export const four = 4;\n');
        const corrected = await sandbox.run(sandbox.root, ['check', '--only', 'security/semgrep', '--json']);
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
        const correctedChecks = runReportSchema.parse(JSON.parse(corrected.stdout)).checks;
        expect(correctedChecks).toMatchObject([{ check: 'security/semgrep', status: 'passed', findings: [] }]);
    });
});
