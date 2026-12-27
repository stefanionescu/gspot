import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import type { SpawnResult } from '#cli/types/system.ts';
import { BASE_CHECK } from '#tests/config/engine/run.ts';
import { BROKEN_TOOL_ADVICE } from '#cli/config/engine.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { getShippedCheck } from '#tests/setup/cli/manifests.ts';
import { parseCommandFindings } from '#cli/engine/run/tool-runs/output.ts';
import { ASTRO_CHECK_OUTPUT, TYPE_ERROR_MESSAGE, ASTRO_CHECK_SUMMARY } from '#tests/config/engine/outputs.ts';

test('a crash note leads with the error output of the tool, and only --verbose adds its report', async () => {
    await using sandbox = await testdir();
    const check = { ...BASE_CHECK, needs: ['network' as const], exit_codes: [0] };
    const result: SpawnResult = {
        code: 2,
        stdout: '{"Results":[]}',
        stderr: 'scan log\nrequest refused\n',
        end: 'exited',
        duration: 1,
    };
    const folders = { cwd: sandbox.path, root: sandbox.path };
    expect(parseCommandFindings({ check }, result, folders, {}).note).toBe(
        `${check.id} failed (exit 2):\nscan log\nrequest refused`,
    );
    expect(parseCommandFindings({ check }, result, folders, { verbose: true }).note).toBe(
        `${check.id} failed (exit 2):\nscan log\nrequest refused\n{"Results":[]}`,
    );
    const silent: SpawnResult = {
        code: 2,
        stdout: 'Unexpected token in package.json',
        stderr: '',
        end: 'exited',
        duration: 1,
    };
    expect(parseCommandFindings({ check }, silent, folders, {}).note).toBe(
        `${check.id} failed (exit 2):\nUnexpected token in package.json`,
    );
});

test('astro check reads a TypeScript diagnostic from colored output, and its crash note holds no color codes', async () => {
    await using sandbox = await testdir({ 'src/env.ts': "export const count: number = 'three';\n" });
    const check = getShippedCheck('astro/astro-check');
    const planned = { check, configuration: readConfigurations().get('astro')! };
    const folders = { cwd: sandbox.path, root: sandbox.path };
    const reported = parseCommandFindings(
        planned,
        { code: 1, stdout: ASTRO_CHECK_OUTPUT, stderr: '', end: 'exited', duration: 1 },
        folders,
        {},
    );
    expect(reported.findings).toMatchObject([
        {
            file: 'src/env.ts',
            line: 1,
            column: 14,
            rule: 'ts(2322)',
            message: TYPE_ERROR_MESSAGE,
        },
    ]);
    const crashed = parseCommandFindings(
        planned,
        { code: 1, stdout: ASTRO_CHECK_SUMMARY, stderr: '', end: 'exited', duration: 1 },
        folders,
        {},
    );
    expect(crashed).toStrictEqual({ note: 'astro/astro-check failed (exit 1):\nResult (1 file): \n- 1 error' });
});

test.each([
    { name: 'a module of a tool that fails to load', advice: true },
    { name: 'a tool that fails at run time', advice: false },
])('a crash note names gspot install only for $name', async ({ advice }) => {
    await using sandbox = await testdir();
    const check = { ...BASE_CHECK, exit_codes: [2] };
    const module = `file://${sandbox.path}/.gspot/node_modules/prettier/internal/cli.mjs:12`;
    const stderr = advice
        ? `${module}\nSyntaxError: The requested module '../index.mjs' does not provide an export named 'format'\n    at ModuleJob._instantiate (node:internal/modules/esm/module_job:180:21)\n`
        : `${module}\nTypeError: Cannot read properties of undefined\n    at run (${module}:4)\n`;
    const note = parseCommandFindings(
        { check },
        { code: 1, stdout: '', stderr, end: 'exited', duration: 1 },
        { cwd: sandbox.path, root: sandbox.path },
        {},
    ).note;
    expect(note?.endsWith(`\n${BROKEN_TOOL_ADVICE}`)).toBe(advice);
});
