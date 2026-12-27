import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CLI_BIN, parseRunResult, listFindingRows } from '#tests/setup/cli/commands.ts';

test("deptry ignores gspot's tool folder and reads the authored exclude settings again after they change", async () => {
    await using sandbox = await createGitSandbox({});
    const project = `[project]
name = "dependency-example"
version = "1.0.0"
dependencies = []
`;
    const exclusions = `
[tool.deptry]
exclude = ["^generated/"]
extend_exclude = ["^vendor/"]
`;
    await createFileTree(sandbox.path, {
        'gspot.toml': buildSandboxSettings(['python']),
        'pyproject.toml': project + exclusions,
        'src/main.py': 'import undeclared_example\n',
        'generated/client.py': 'import generated_dependency\n',
        'vendor/client.py': 'import vendor_dependency\n',
    });

    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], options);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    await spawnCommand(['uv', 'venv', '.venv'], { cwd: sandbox.path });
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'python/deptry', '--json'];
    const failed = await spawnCommand(command, options);
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const failedRows = listFindingRows(parseRunResult(failed).report);
    expect(failedRows).toStrictEqual([{ file: 'src/main.py', line: 1, rule: 'DEP001' }]);
    await writeFile(join(sandbox.path, 'src/main.py'), 'import json\nprint(json.dumps({"ready": True}))\n');
    const corrected = await spawnCommand(command, options);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    const correctedChecks = parseRunResult(corrected).report.checks;
    expect(correctedChecks).toMatchObject([{ status: 'passed', findings: [] }]);
    await writeFile(join(sandbox.path, 'pyproject.toml'), project + exclusions.replace('"^vendor/"', '"^other/"'));
    const changed = await spawnCommand(command, options);
    expect(changed.code, changed.stdout + changed.stderr).toBe(1);
    const changedRows = listFindingRows(parseRunResult(changed).report);
    expect(changedRows).toStrictEqual([{ file: 'vendor/client.py', line: 1, rule: 'DEP001' }]);
});
