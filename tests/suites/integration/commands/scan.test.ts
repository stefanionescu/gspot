import { test, expect } from 'bun:test';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { readTree } from '#tests/setup/system/files.ts';
import { scanOutputSchema } from '#tests/schemas/setup.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { API_TOKEN } from '#tests/config/integration/general.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('scan installs the tools in its copy, reports a committed secret, and changes nothing', async () => {
    await using sandbox = await createGitSandbox({
        'credential.txt': `api_key = "${API_TOKEN}"\n`,
        'package.json': '{ "name": "example", "private": true, "type": "module" }\n',
        'source.js': 'export const value = {enabled:true}\n',
    });
    commitAll(sandbox.path);
    const before = await readTree(sandbox.path);
    const result = await spawnCommand([process.execPath, CLI_BIN, 'scan', '--json'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const report = scanOutputSchema.parse(JSON.parse(result.stdout));
    expect(report.notRun).toStrictEqual([]);
    expect(report.leftOut).toContain('javascript/knip');
    expect(report.checks.map(({ check }) => check)).not.toContain('javascript/knip');
    expect(report.categories[0]?.name).toBe('Secrets');
    expect(report.categories[0]?.examples).toMatchObject([
        { check: 'secrets/gitleaks-staged', file: 'credential.txt' },
    ]);
    expect(report.cost.megabytes).toBeGreaterThan(0);
    expect(report.cost.perTool.map(({ name }) => name)).toContain('gitleaks');
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});
