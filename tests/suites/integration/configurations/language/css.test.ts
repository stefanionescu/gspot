import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { listFindingRows } from '#tests/setup/cli/commands.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

import {
    STYLESHEETS,
    TAILWIND_FILES,
    CORRECTED_STYLESHEETS,
    ALL_LEVEL_STYLELINT_TABLES,
} from '#tests/config/integration/languages.ts';

const STYLELINT_COMMAND = ['check', '--only', 'css/stylelint', '--json'] as const;

const installedSandbox = createSharedSandbox({
    configurations: ['css'],
    level: 'all',
    files: { 'package.json': '{"private":true}\n', ...STYLESHEETS },
});

test("Stylelint at level all applies each scope's lint rule options and no other lint rules", async () => {
    const { root, run } = installedSandbox();
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['css'], {
                level: 'all',
                tables: ALL_LEVEL_STYLELINT_TABLES,
            }),
            'package.json': '{"private":true}\n',
            ...STYLESHEETS,
        },
    });
    const failed = await run(root, STYLELINT_COMMAND);
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const failedReport = runReportSchema.parse(JSON.parse(failed.stdout));
    expect(failedReport.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual([
        { scope: '', status: 'failed' },
        { scope: 'app', status: 'failed' },
    ]);
    const rows = [
        { line: 2, rule: 'color-hex-length' },
        { line: 3, rule: 'number-max-precision' },
        { line: 4, rule: 'property-no-vendor-prefix' },
    ];
    expect(listFindingRows(failedReport)).toStrictEqual(
        ['build/site.css', 'app/site.css'].flatMap((file) => rows.map((row) => ({ file, ...row }))),
    );
    await createFileTree(root, CORRECTED_STYLESHEETS);
    const corrected = await run(root, STYLELINT_COMMAND);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    expect(runReportSchema.parse(JSON.parse(corrected.stdout)).checks).toMatchObject([
        { check: 'css/stylelint', scope: '', status: 'passed', findings: [] },
        { check: 'css/stylelint', scope: 'app', status: 'passed', findings: [] },
    ]);
});

test("Stylelint run by an editor finds the scope's config file and checks the build folder", async () => {
    const root = installedSandbox().root;
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['css'], { level: 'all', tables: ALL_LEVEL_STYLELINT_TABLES }),
            'package.json': '{"private":true}\n',
            ...STYLESHEETS,
        },
    });

    const tool = join(root, `${GSPOT_PATHS.nodeModules}/.bin/stylelint`);
    const failed = await spawnCommand([tool, '--formatter', 'json', 'build/site.css'], { cwd: root });
    expect(failed.code, failed.stdout + failed.stderr).toBe(2);
    const [result] = JSON.parse(failed.stderr) as Array<{ warnings: Array<{ rule: string; line: number }> }>;
    expect(result!.warnings.map(({ rule, line }) => ({ rule, line }))).toStrictEqual([
        { rule: 'color-hex-length', line: 2 },
        { rule: 'number-max-precision', line: 3 },
        { rule: 'property-no-vendor-prefix', line: 4 },
    ]);
    await createFileTree(root, CORRECTED_STYLESHEETS);
    for (const folder of ['', 'app']) {
        // Bun sets NODE_ENV=test, and Stylelint then stops its config search at the working folder. An editor does not.
        const native = await spawnCommand([tool, folder === '' ? 'build/site.css' : 'site.css'], {
            cwd: join(root, folder),
            env: { NODE_ENV: undefined },
        });
        expect(native.code, native.stdout + native.stderr).toBe(0);
    }
});

test('Stylelint loads a plugin module in a full run and in a staged run', async () => {
    const { root, run } = installedSandbox();
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['css'], {
                tables: '[[tools.stylelint.plugins]]\npath = "tools/lint/plugin.mjs"\nrules = { "acme/no-red" = true }\n',
            }),
            'tools/lint/plugin.mjs': `const ruleName = 'acme/no-red';
const rule = () => (root, result) => {
    root.walkDecls('color', (node) => {
        if (node.value === 'red') result.warn(\`Do not use red. (\${ruleName})\`, { node, rule: ruleName });
    });
};
rule.ruleName = ruleName;
rule.messages = {};
export default { ruleName, rule };
`,
            'a.css': 'a {\n    color: red;\n}\n',
        },
        removed: Object.keys(STYLESHEETS),
    });
    const rows = [{ file: 'a.css', line: 2, rule: 'acme/no-red' }];
    const workingTree = await run(root, STYLELINT_COMMAND);
    expect(workingTree.code, workingTree.stdout + workingTree.stderr).toBe(1);
    const workingTreeRows = listFindingRows(runReportSchema.parse(JSON.parse(workingTree.stdout)));
    expect(workingTreeRows).toStrictEqual(rows);
    runGitStep(root, ['add', '-A']);
    const staged = await run(root, [...STYLELINT_COMMAND, '--staged']);
    expect(staged.code, staged.stdout + staged.stderr).toBe(1);
    const stagedRows = listFindingRows(runReportSchema.parse(JSON.parse(staged.stdout)));
    expect(stagedRows).toStrictEqual(rows);
});

test('Stylelint accepts Tailwind syntax only in the scope that declares Tailwind', async () => {
    const { root, run } = installedSandbox();
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['css', 'nextjs'], {
                level: 'all',
                scopes: [
                    { path: 'app', configurations: ['css'] },
                    { path: 'other', configurations: ['css'] },
                ],
            }),
            ...TAILWIND_FILES,
        },
    });
    const mixed = await run(root, STYLELINT_COMMAND);
    expect(mixed.code, mixed.stdout + mixed.stderr).toBe(1);
    const mixedReport = runReportSchema.parse(JSON.parse(mixed.stdout));
    expect(mixedReport.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual([
        { scope: '', status: 'failed' },
        { scope: 'app', status: 'passed' },
        { scope: 'other', status: 'failed' },
    ]);
    expect(listFindingRows(mixedReport)).toStrictEqual(
        ['build/site.css', 'other/site.css'].flatMap((file) => [
            { file, line: 1, rule: 'at-rule-no-unknown' },
            { file, line: 4, rule: 'declaration-property-value-no-unknown' },
            { file, line: 4, rule: 'function-no-unknown' },
        ]),
    );
    await writeFile(join(root, 'app/site.css'), 'a { color: #ggg; }\n');
    const invalidValue = await run(root, ['check', 'app', '--only', 'css/stylelint', '--json']);
    expect(invalidValue.code, invalidValue.stdout + invalidValue.stderr).toBe(1);
    const invalidValueRows = listFindingRows(runReportSchema.parse(JSON.parse(invalidValue.stdout)));
    expect(invalidValueRows).toStrictEqual([
        { file: 'app/site.css', line: 1, rule: 'declaration-property-value-no-unknown' },
    ]);
    await writeFile(join(root, 'app/site.css'), TAILWIND_FILES['app/site.css']);
    await writeFile(join(root, 'build/site.css'), 'a { color: red; }\n');
    await writeFile(join(root, 'other/site.css'), 'a { color: red; }\n');
    const corrected = await run(root, STYLELINT_COMMAND);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    expect(runReportSchema.parse(JSON.parse(corrected.stdout)).checks).toMatchObject([
        { scope: '', status: 'passed', findings: [] },
        { scope: 'app', status: 'passed', findings: [] },
        { scope: 'other', status: 'passed', findings: [] },
    ]);
});
