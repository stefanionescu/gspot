import { test, expect } from 'bun:test';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';

const installedSandbox = createSharedSandbox({
    configurations: ['javascript', 'zod'],
    level: 'basic',
    dependencies: { zod: '*' },
    files: { 'schema.js': 'import { z } from "zod";\nexport const countSchema = z.number().int();\n' },
});

test('basic Zod checks report deprecated chained integer schemas', async () => {
    const { root } = installedSandbox();
    const resultOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'javascript/eslint', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const result = { ...resultOutput, report: runReportSchema.parse(JSON.parse(resultOutput.stdout)) };
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(listFindingRows(result.report).filter(({ file }) => file === 'schema.js')).toStrictEqual([
        { file: 'schema.js', line: 2, rule: 'zod/no-number-schema-with-int' },
    ]);
});
