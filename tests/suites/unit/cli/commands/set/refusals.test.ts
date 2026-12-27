import { test, expect } from 'bun:test';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { MARKDOWNLINT_INSTALLED_FILES } from '#tests/config/commands/lookup.ts';
import { runGspot, assertRefusalWithoutWrites } from '#tests/setup/cli/commands.ts';
import { REFUSAL_FILES, ABSENT_RULE_FILE_SAMPLE } from '#tests/config/commands/edits.ts';

test.each([
    { key: 'ignore', value: 'bash/shellcheck', named: 'gspot ignore' },
    { key: 'command_check', value: 'lint', named: '[[command_check]]' },
])('set refuses the record list $key and names where it goes', async ({ key, value, named }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const failure = await assertRefusalWithoutWrites(sandbox.path, ['set', key, value], 'arguments');
    expect(failure.message).toContain(named);
});

test('set refuses a one-word --reason before it reads gspot.toml, and names --reason', async () => {
    await using sandbox = await createGitSandbox({});
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['set', 'limits.max_file_lines', '500', '--reason', 'legacy'],
        'arguments',
    );
    expect(failure.message).toBe(
        'gspot set limits.max_file_lines --reason needs a reason of two or more words that says why: "legacy" is refused.',
    );
});

test('an unknown setting suggests the full key, which set takes', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const refusal = await assertRefusalWithoutWrites(sandbox.path, ['set', 'format.print_wide', '100'], 'arguments');
    expect(refusal.message).toContain('Did you mean format.print_width?');
    const accepted = await runGspot(sandbox.path, ['set', 'format.print_width', '100']);
    expect(accepted.code, accepted.stdout + accepted.stderr).toBe(0);
});

test('a naming key of a category names the parent key that takes the value, before it asks for a reason', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['typescript']) });
    const refusal = await assertRefusalWithoutWrites(
        sandbox.path,
        ['set', 'naming.typescript.classes.cases', 'camel'],
        'arguments',
    );
    expect(refusal.message).toContain('gspot set naming.typescript.types.cases');
    expect(refusal.message).not.toContain('--reason');
    const accepted = await runGspot(sandbox.path, [
        'set',
        'naming.typescript.types.cases',
        'camel',
        '--reason',
        'the team writes camel types',
    ]);
    expect(accepted.code, accepted.stdout + accepted.stderr).toBe(0);
});

test('set refuses a rule that the installed catalog does not hold and writes nothing', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown']),
        'guide.md': '# Guide\n',
        ...MARKDOWNLINT_INSTALLED_FILES,
    });
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['set', 'tools.markdownlint.rules', '{ MD999 = { punctuation = "." } }'],
        'arguments',
    );
    expect(failure.message).toBe('gspot does not know rule MD999 of markdown/markdownlint.');
});

test('set of a rule whose catalog is not installed names the install, and writes nothing', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown']),
        'guide.md': '# Guide\n',
    });
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['set', 'tools.markdownlint.rules', '{ MD026 = { punctuation = "." } }'],
        'tool',
    );
    expect(failure.message).toBe('Markdownlint is not installed. Run gspot install.');
});

test('set refuses an ESLint rule that does not exist and accepts one that does', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript']),
        'source.js': 'export const value = 1;\n',
        '.gspot/node_modules/eslint/package.json': '{"exports":{"./use-at-your-own-risk":"./index.cjs"}}',
        '.gspot/node_modules/eslint/index.cjs':
            'exports.builtinRules = new Map([["no-console", { meta: { docs: { description: "Disallow console" } } }]]);',
    });
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['set', 'tools.eslint.rules', '{ "no-consoles" = [] }'],
        'arguments',
    );
    expect(failure.message).toBe('gspot does not know rule no-consoles of javascript/eslint.');
    const accepted = await runGspot(sandbox.path, ['set', 'tools.eslint.rules', '{ "no-console" = [] }']);
    expect(accepted.code, accepted.stdout + accepted.stderr).toBe(0);
});

test.each([
    {
        name: 'a scope that no record declares',
        commandArguments: ['set', 'limits.max_file_lines', '100', '--scope', 'web'],
        message: 'There is no scope called web. Name a folder that has a [[scope]] record or holds a project file.',
    },
    {
        name: 'malformed TOML',
        commandArguments: ['set', 'ci.setup_command', '['],
        message:
            'The value [ is not a TOML inline value. Write a list as ["a", "b"] and a table as {key = "value"}, inside single quotes for the shell.',
    },
    {
        name: 'a list item without the reason of the list',
        commandArguments: ['set', 'site.allowed_unlisted_pages', 'admin/index.html'],
        message:
            'site.allowed_unlisted_pages already has the reason "The private page belongs outside the public site map.". Pass --reason with a reason that covers every item.',
    },
])('set refuses $name, names the fix, and writes nothing', async ({ commandArguments, message }) => {
    await using sandbox = await createGitSandbox(REFUSAL_FILES);
    const failure = await assertRefusalWithoutWrites(sandbox.path, commandArguments, 'arguments');
    expect(failure.message).toBe(message);
});

test('set refuses a value that gspot.toml cannot hold and names its line in the edited file', async () => {
    await using sandbox = await createGitSandbox(ABSENT_RULE_FILE_SAMPLE.files);
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['set', 'security.semgrep_rules', 'missing.yml'],
        'arguments',
    );
    expect(failure.message).toStartWith(ABSENT_RULE_FILE_SAMPLE.message);
});

test.each([
    { key: 'level', value: 'all', fix: ', then gspot ignore gspot/weakenings --rule level --reason "<why>"' },
    { key: 'spelling.locale', value: 'en-gb', fix: '' },
])(
    'set refuses --reason on $key, which holds no reason, and names the ignore that records it',
    async ({ key, value, fix }) => {
        await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
        const failure = await assertRefusalWithoutWrites(
            sandbox.path,
            ['set', key, value, '--reason', 'the team chose this'],
            'arguments',
        );
        expect(failure.message).toBe(`${key} holds no reason. Run the command without --reason${fix}.`);
    },
);

test('set identifies a table and names its settings without writing', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const failure = await assertRefusalWithoutWrites(sandbox.path, ['set', 'hooks', 'false'], 'arguments');
    expect(failure.message).toContain('hooks.enabled');
});

test('set refuses a scope override of the shared Vale rule without changing settings', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['prose'], { scopes: [{ path: 'app' }] }),
        'app/example.md': '# Example\n',
    });
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['set', 'prose.max_sentence_words', '40', '--reason', 'Long instructions', '--scope', 'app'],
        'arguments',
    );
    expect(failure.message).toBe('prose.max_sentence_words applies to the whole repository. Leave out --scope.');
});

test.each([
    { path: '.editorconfig', key: 'format.print_width', value: '101' },
    { path: '.github/workflows/gspot.yml', key: 'ci.enabled', value: 'true' },
])('set plans every destination before it could overwrite $path', async ({ path, key, value }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['sql'], { tables: '[ci]\nenabled = false\n' }),
        'query.sql': 'SELECT 1;\n',
        [path]: '# Handwritten file.\n',
    });
    const refused = await assertRefusalWithoutWrites(sandbox.path, ['set', key, value], 'writing');
    expect(refused.message).toContain(path);
    expect(refused.message).not.toContain('keeps this change');
});
