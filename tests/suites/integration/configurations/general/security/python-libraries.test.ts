import { getTool } from '#cli/manifests/tools.ts';
import { test, expect, describe } from 'bun:test';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { host, findMissingBuild } from '#cli/tools/host-builds.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SEMGREP_SANDBOX } from '#tests/config/integration/general.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { PYTHON_LIBRARY_CASES } from '#tests/config/integration/security.ts';

const hasSemgrepBuild = findMissingBuild(getTool(readConfigurations().values(), 'semgrep'), host) === undefined;

describe.skipIf(!hasSemgrepBuild)('semgrep', () => {
    const installedSandbox = createSharedSandbox(SEMGREP_SANDBOX);
    test.each([...PYTHON_LIBRARY_CASES])(
        'the $configuration rules at level $level report each unsafe call and leave its safe variant',
        async ({ configuration, level, dependency, files, findings }) => {
            const sandbox = installedSandbox();
            const sourceFiles = {
                'gspot.toml': buildSandboxSettings([configuration, 'security'], { level }),
                'pyproject.toml': `[project]\nname = "example"\nversion = "1.0.0"\ndependencies = ["${dependency}"]\n`,
                ...files,
            };
            await using _change = await writeSandboxChanges(sandbox, {
                files: sourceFiles,
                removed: Object.keys(SEMGREP_SANDBOX.files).filter(
                    (path) => path !== '.gitignore' && !Object.hasOwn(sourceFiles, path),
                ),
            });
            const checkedOutput = await spawnCommand(
                [process.execPath, CLI_BIN, 'check', '--only', 'security/semgrep', '--json'],
                { cwd: sandbox.root, env: { ...GSPOT_ENVIRONMENT } },
            );
            const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
            expect(checked.code, checked.stdout + checked.stderr).toBe(1);
            expect(listFindingRows(checked.report)).toStrictEqual(
                findings.map(([file, line, rule]) => ({ file, line, rule })),
            );
        },
    );
});
