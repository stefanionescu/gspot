import { test, expect } from 'bun:test';
import type { RuleTable } from '#cli/types/generation.ts';
import { planInit } from '#cli/generation/setup/planner.ts';
import { GSPOT_SCAN, GSPOT_PATHS } from '#cli/config/manifests.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getSandboxConfigPath } from '#tests/setup/cli/generated-files.ts';
import { USER_RULE_READ_SAMPLES } from '#tests/config/generation/carryover.ts';
import { PRINTED_RULE_TOOLS, NOT_COMPARED_MESSAGE } from '#cli/config/generation/setup.ts';
import { readUserRules, compareInstalledRules } from '#cli/generation/setup/carryover/installed-rules.ts';

/**
Compare the rules of an ESLint config at eslint.config.js in a sandbox whose ESLint prints the given rules, or prints
nothing without them.
*/
async function compareEslintRules(printed: unknown, config: { text: string; user: RuleTable | undefined }) {
    await using sandbox = await createGitSandbox({ 'a.js': 'export const a = 1;\n' });
    if (printed !== undefined) {
        const printedHex = Buffer.from(JSON.stringify({ rules: printed })).toString('hex');
        const program = `${GSPOT_PATHS.nodeModules}/.bin/eslint`;
        await writeProgramCommand(sandbox.path, program, 'fakes/tool', '--stdout-hex', printedHex);
    }
    const [definition] = PRINTED_RULE_TOOLS;
    return await compareInstalledRules(sandbox.path, [
        { definition, path: 'eslint.config.js', others: [], sample: 'a.js', ...config },
    ]);
}

test('scan sorts the ESLint rules of the repository by what gspot runs', async () => {
    const printed = {
        eqeqeq: [2, 'always'],
        semi: [2, 'always'],
        curly: [2],
        'max-depth': [2, { max: 3 }],
        'no-alert': [0],
    };
    const user: RuleTable = new Map([
        ['eqeqeq', { on: true, options: ['always'] }],
        ['semi', { on: true, options: ['never'] }],
        ['curly', { on: false, options: [] }],
        ['max-depth', { on: true, options: [{ max: 9 }] }],
        ['no-alert', { on: false, options: [] }],
        ['acme/no-legacy', { on: true, options: [] }],
    ]);
    const text = `export default [{ rules: ${JSON.stringify(Object.fromEntries(user))} }];\n`;
    expect(await compareEslintRules(printed, { text, user })).toStrictEqual([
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
    const printed = { curly: [2], 'unicorn/no-null': [2] };
    const user: RuleTable = new Map(
        ['unicorn/no-array-reduce', 'acme/no-legacy', 'curl/no-legacy'].map((rule) => [
            rule,
            { on: true, options: [] },
        ]),
    );
    const text = `export default [{ rules: ${JSON.stringify(Object.fromEntries(user))} }];\n`;
    expect(await compareEslintRules(printed, { text, user })).toMatchObject([
        { plugins: ['acme/no-legacy []', 'curl/no-legacy []'], commandChecks: ['unicorn/no-array-reduce'] },
    ]);
});

test.each([
    { name: 'the config of the repository', printed: { semi: [2] }, user: undefined },
    {
        name: 'the tool of gspot',
        printed: undefined,
        user: new Map([['semi', { on: true, options: [] }]]),
    },
])('scan says so when $name cannot print its rules', async ({ printed, user }) => {
    expect(await compareEslintRules(printed, { text: '', user })).toMatchObject([
        { path: 'eslint.config.js', covered: 0, dropped: [NOT_COMPARED_MESSAGE] },
    ]);
});

test('scan compares only the rules that the config file names, not the rules of its shared configs', async () => {
    const printed = { 'no-const-assign': [2], 'no-constant-binary-expression': [2, {}], semi: [2] };
    const user: RuleTable = new Map([
        ['no-const-assign', { on: false, options: [] }],
        ['no-constant-binary-expression', { on: true, options: [] }],
        ['semi', { on: false, options: [] }],
    ]);
    const text = "import shared from 'shared-config';\nexport default [...shared, { rules: { semi: 'off' } }];\n";
    expect(await compareEslintRules(printed, { text, user })).toMatchObject([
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
    const planned = await planInit(sandbox.path, {}, GSPOT_SCAN);
    using _session = planned.session;
    const reads = await readUserRules(planned);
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

test.each([...USER_RULE_READ_SAMPLES])(
    'scan reads the config that Stylelint reads for its sample from $name',
    async ({ files, path, others }) => {
        await using sandbox = await createGitSandbox({ ...files, 'site.css': 'a { color: red; }\n' });
        const planned = await planInit(sandbox.path, {}, GSPOT_SCAN);
        using _session = planned.session;
        const reads = await readUserRules(planned);
        expect(reads).toMatchObject([{ path, others }]);
    },
);

test('scan points Stylelint at the config that gspot writes for the scope of the sample', async () => {
    // site.css gives the root a Stylelint config, and Tailwind gives the app scope a Stylelint config of its own.
    await using sandbox = await createGitSandbox({
        '.stylelintrc.json': '{"rules":{}}\n',
        'app/main.css': 'a { color: red; }\n',
        'app/package.json': '{"devDependencies":{"tailwindcss":"4.1.0"}}\n',
        'site.css': 'a { color: red; }\n',
    });
    const planned = await planInit(sandbox.path, {}, GSPOT_SCAN);
    using _session = planned.session;
    expect(await readUserRules(planned)).toMatchObject([
        {
            sample: 'app/main.css',
            definition: { gspotArguments: ['--config', getSandboxConfigPath(planned.session, 'stylelint', 'app')] },
        },
    ]);
});
