import { test, expect } from 'bun:test';
import { join, dirname } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { changeSandbox } from '#tests/setup/sandboxes/changes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';
import { VALE_INI, PROSE_SANDBOX, CONCRETE_RULE, PROSE_COMMENT_CASES } from '#tests/config/integration/prose.ts';

const EXAMPLE_STYLE_FOLDER = `${dirname(GSPOT_PATHS.valeConfig)}/styles/Example`;

test('prose/vale reports a finding in a .sh file and passes after the fix', async () => {
    const sandbox = installedSandbox();
    const path = 'sample.sh';
    await using _change = await changeSandbox(sandbox, {
        files: {
            'gspot.toml': buildSandboxSettings(['prose', 'bash', 'markdown'], { level: 'all' }),
            [GSPOT_PATHS.valeConfig]: VALE_INI,
            [`${EXAMPLE_STYLE_FOLDER}/Concrete.yml`]: CONCRETE_RULE,
            [path]: '# We delve into the records.\n',
        },
    });
    const failedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'prose/vale', '--json'], {
        cwd: sandbox.root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(listFindingRows(failed.report)).toStrictEqual([{ file: path, line: 1, rule: 'Example.Concrete' }]);
    await writeFile(join(sandbox.root, path), '# We inspect the records.\n');
    const correctedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'prose/vale', '--json'], {
        cwd: sandbox.root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const corrected = { ...correctedOutput, report: runReportSchema.parse(JSON.parse(correctedOutput.stdout)) };
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    expect(corrected.report.checks).toMatchObject([{ scope: '', status: 'passed', findings: [] }]);
});

test('Vale parses Markdown in ts comments without treating source strings as prose', async () => {
    const sandbox = installedSandbox();
    const path = 'source.ts';
    await using _change = await changeSandbox(sandbox, {
        files: {
            [path]: [
                '// Pass `whitelist` to the command.',
                '// This whitelist holds the records.',
                'const text = "whitelist";',
                '// @param whitelist the command name',
                '// @param value This whitelist holds the records.',
                '',
            ].join('\n'),
        },
    });
    const resultOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'prose/vale', '--json'], {
        cwd: sandbox.root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const result = { ...resultOutput, report: runReportSchema.parse(JSON.parse(resultOutput.stdout)) };
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(listFindingRows(result.report).filter(({ rule }) => rule === 'gspot.conscious-language')).toStrictEqual([
        { file: path, line: 2, rule: 'gspot.conscious-language' },
        { file: path, line: 5, rule: 'gspot.conscious-language' },
    ]);
});

test.each([...PROSE_COMMENT_CASES])(
    'prose/vale keeps the language and the scope path of $name, which it sends on stdin',
    async ({ extension, marker, code }) => {
        const sandbox = installedSandbox();
        const path = extension === '' ? 'source' : `source.${extension}`;
        const prefix = extension === '' ? '#!/usr/bin/env bash\n' : '';
        const source = `${prefix}${marker} We delve into records.\n${code}\n`;
        await using _change = await changeSandbox(sandbox, {
            files: {
                'gspot.toml': buildSandboxSettings(['prose', 'bash'], { level: 'all' }),
                [GSPOT_PATHS.valeConfig]: `${VALE_INI}[**/british/**]\nExample.Concrete = NO\n`,
                [`${EXAMPLE_STYLE_FOLDER}/Concrete.yml`]: CONCRETE_RULE,
                [path]: source,
                [`british/${path}`]: source,
            },
        });
        const resultOutput = await spawnCommand(
            [process.execPath, CLI_BIN, 'check', '--only', 'prose/vale', '--json'],
            { cwd: sandbox.root, env: { ...GSPOT_ENVIRONMENT } },
        );
        const result = { ...resultOutput, report: runReportSchema.parse(JSON.parse(resultOutput.stdout)) };
        expect(result.code, result.stdout + result.stderr).toBe(1);
        expect(result.report.checks.flatMap(({ findings }) => findings)).toStrictEqual([
            matchFields({
                file: path,
                line: extension === '' ? 2 : 1,
                column: marker === '//' ? 7 : 6,
                rule: 'Example.Concrete',
            }),
        ]);
        await writeFile(join(sandbox.root, path), `${prefix}${marker} We inspect records.\n${code}\n`);
        const correctedOutput = await spawnCommand(
            [process.execPath, CLI_BIN, 'check', '--only', 'prose/vale', '--json'],
            { cwd: sandbox.root, env: { ...GSPOT_ENVIRONMENT } },
        );
        const corrected = { ...correctedOutput, report: runReportSchema.parse(JSON.parse(correctedOutput.stdout)) };
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
        expect(corrected.report.checks).toMatchObject([{ scope: '', status: 'passed', findings: [] }]);
    },
);

const installedSandbox = createSharedSandbox(PROSE_SANDBOX);
