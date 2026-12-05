import { test, expect, describe } from 'bun:test';
import { hasToolBuild } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SEMGREP_SANDBOX } from '#tests/config/integration/general.ts';
import { shareInstalledSandbox } from '#tests/setup/sandboxes/create.ts';
import { PYTHON_LIBRARY_CASES } from '#tests/config/integration/security.ts';
import { spawnGspot, listFindingRows, parseCheckReport } from '#tests/setup/cli/commands.ts';
import { buildSandboxChanges, writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

describe.skipIf(!hasToolBuild('semgrep'))('semgrep', () => {
    const installedSandbox = shareInstalledSandbox(SEMGREP_SANDBOX);
    test.each([...PYTHON_LIBRARY_CASES])(
        'the $configuration rules at level $level report each unsafe call and leave its safe variant',
        async ({ configuration, level, dependency, files, findings }) => {
            const sandbox = installedSandbox();
            const sourceFiles = {
                'gspot.toml': buildSandboxSettings([configuration, 'security'], { level }),
                'pyproject.toml': `[project]\nname = "example"\nversion = "1.0.0"\ndependencies = ["${dependency}"]\n`,
                ...files,
            };
            await using _change = await writeSandboxChanges(
                sandbox,
                buildSandboxChanges(SEMGREP_SANDBOX.files, sourceFiles),
            );
            const checked = parseCheckReport(
                await spawnGspot(sandbox.root, ['check', '--only', 'security/semgrep', '--json']),
            );
            expect(checked.code, checked.stdout + checked.stderr).toBe(1);
            expect(listFindingRows(checked.report)).toStrictEqual(
                findings.map(([file, line, rule]) => ({ file, line, rule })),
            );
        },
    );
});
