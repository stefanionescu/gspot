import { test, expect } from 'bun:test';
import { planInit } from '#cli/generation/setup/planner.ts';
import { GSPOT_SCAN, GSPOT_PATHS } from '#cli/config/manifests.ts';
import { getConfigPath } from '#tests/setup/cli/generated-files.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { convertRule } from '#cli/generation/setup/carryover/rules.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { PRINTED_RULE_TOOLS, NOT_COMPARED_MESSAGE } from '#cli/config/generation/setup.ts';
import { readUserRules, compareInstalledRules } from '#cli/generation/setup/carryover/installed-rules.ts';

async function writePrinter(root: string, rules: unknown): Promise<void> {
    const printed = Buffer.from(JSON.stringify({ rules })).toString('hex');
    await writeProgramCommand(root, `${GSPOT_PATHS.nodeModules}/.bin/eslint`, 'fakes/tool', '--stdout-hex', printed);
}

test('scan sorts the ESLint rules of the repository by what gspot runs', async () => {
    await using sandbox = await createGitSandbox({ 'a.js': 'export const a = 1;\n' });
    await writePrinter(sandbox.path, {
        eqeqeq: [2, 'always'],
        semi: [2, 'always'],
        curly: [2],
        'max-depth': [2, { max: 3 }],
        'no-alert': [0],
    });
    const user = new Map(
        Object.entries({
            eqeqeq: [2, 'always'],
            semi: [2, 'never'],
            curly: [0],
            'max-depth': [2, { max: 9 }],
            'no-alert': [0],
            'acme/no-legacy': [2],
        }).map(([rule, value]) => [rule, convertRule(value, { hasSeverity: true })]),
    );
    const [definition] = PRINTED_RULE_TOOLS;
    const text = `export default [{ rules: ${JSON.stringify(Object.fromEntries(user))} }];\n`;
    const rows = await compareInstalledRules(sandbox.path, [
        { definition, path: 'eslint.config.js', others: [], text, sample: 'a.js', user },
    ]);
    expect(rows).toStrictEqual([
        {
            path: 'eslint.config.js',
            tool: 'eslint',
            covered: 2,
            carried: [],
            differing: ['semi ["never"]'],
            reasons: [
                "gspot ignore javascript/eslint --rule curly --reason 'Carried over from eslint.config.js.'",
                "gspot ignore javascript/eslint --rule max-depth --reason 'Carried over from eslint.config.js.'",
            ],
            plugins: ['acme/no-legacy []'],
            commandChecks: [],
            dropped: [],
        },
    ]);
});

test('scan offers no plugin record for a rule of a plugin that gspot loads', async () => {
    await using sandbox = await createGitSandbox({ 'a.js': 'export const a = 1;\n' });
    await writePrinter(sandbox.path, { curly: [2], 'unicorn/no-null': [2] });
    const user = new Map(
        ['unicorn/no-array-reduce', 'acme/no-legacy', 'curl/no-legacy'].map((rule) => [
            rule,
            convertRule([2], { hasSeverity: true }),
        ]),
    );
    const [definition] = PRINTED_RULE_TOOLS;
    const text = `export default [{ rules: ${JSON.stringify(Object.fromEntries(user))} }];\n`;
    const rows = await compareInstalledRules(sandbox.path, [
        { definition, path: 'eslint.config.js', others: [], text, sample: 'a.js', user },
    ]);
    expect(rows).toMatchObject([
        { plugins: ['acme/no-legacy []', 'curl/no-legacy []'], commandChecks: ['unicorn/no-array-reduce'] },
    ]);
});

test.each([
    { name: 'the config of the repository', printed: { semi: [2] }, user: undefined },
    {
        name: 'the tool of gspot',
        printed: undefined,
        user: new Map([['semi', convertRule([2], { hasSeverity: true })]]),
    },
])('scan says so when $name cannot print its rules', async ({ printed, user }) => {
    await using sandbox = await createGitSandbox({ 'a.js': 'export const a = 1;\n' });
    if (printed !== undefined) await writePrinter(sandbox.path, printed);
    const [definition] = PRINTED_RULE_TOOLS;
    const rows = await compareInstalledRules(sandbox.path, [
        { definition, path: 'eslint.config.js', others: [], text: '', sample: 'a.js', user },
    ]);
    expect(rows).toMatchObject([{ path: 'eslint.config.js', covered: 0, dropped: [NOT_COMPARED_MESSAGE] }]);
});

test('scan compares only the rules that the config file names, not the rules of its shared configs', async () => {
    await using sandbox = await createGitSandbox({ 'a.js': 'export const a = 1;\n' });
    await writePrinter(sandbox.path, { 'no-const-assign': [2], 'no-constant-binary-expression': [2, {}], semi: [2] });
    const user = new Map(
        Object.entries({
            'no-const-assign': [0],
            'no-constant-binary-expression': [2],
            semi: [0],
        }).map(([rule, value]) => [rule, convertRule(value, { hasSeverity: true })]),
    );
    const [definition] = PRINTED_RULE_TOOLS;
    const text = "import shared from 'shared-config';\nexport default [...shared, { rules: { semi: 'off' } }];\n";
    const rows = await compareInstalledRules(sandbox.path, [
        { definition, path: 'eslint.config.js', others: [], text, sample: 'a.js', user },
    ]);
    expect(rows).toMatchObject([
        {
            covered: 0,
            differing: [],
            reasons: ["gspot ignore javascript/eslint --rule semi --reason 'Carried over from eslint.config.js.'"],
        },
    ]);
});

test('scan names each other config of a tool, which the tool does not read beside the first one', async () => {
    await using sandbox = await createGitSandbox({
        '.eslintignore': 'dist/\n',
        '.eslintrc.yml': 'rules:\n  semi: off\n',
        '.eslintrc.json': '{"rules":{"semi":"off"}}\n',
        'eslint.config.mjs': 'export default [];\n',
        'package.json': '{"private":true,"type":"module"}\n',
        'src/a.js': 'export const a = 1;\n',
    });
    const reads = await readUserRules(await planInit(sandbox.path, {}, GSPOT_SCAN));
    expect(reads).toMatchObject([
        { path: 'eslint.config.mjs', others: ['.eslintrc.yml', '.eslintrc.json'], user: undefined },
    ]);
    const rows = await compareInstalledRules(sandbox.path, reads);
    expect(rows.map(({ path, dropped }) => [path, dropped])).toStrictEqual([
        ['eslint.config.mjs', [expect.stringContaining('print')]],
        ['.eslintrc.yml', [expect.stringContaining('eslint reads eslint.config.mjs instead')]],
        ['.eslintrc.json', [expect.stringContaining('eslint reads eslint.config.mjs instead')]],
    ]);
});

test('scan points Stylelint at the config that gspot writes for the scope of the sample', async () => {
    // site.css gives the root a Stylelint config, and Tailwind gives the app scope a Stylelint config of its own.
    await using sandbox = await createGitSandbox({
        '.stylelintrc.json': '{"rules":{}}\n',
        'app/main.css': 'a { color: red; }\n',
        'app/package.json': '{"devDependencies":{"tailwindcss":"4.1.0"}}\n',
        'site.css': 'a { color: red; }\n',
    });
    const planning = await planInit(sandbox.path, {}, GSPOT_SCAN);
    expect(await readUserRules(planning)).toMatchObject([
        {
            sample: 'app/main.css',
            definition: { gspotArguments: ['--config', getConfigPath(planning.session, 'stylelint', 'app')] },
        },
    ]);
});
