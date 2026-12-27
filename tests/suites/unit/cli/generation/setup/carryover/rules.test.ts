import { test, expect } from 'bun:test';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { UNREAD_CONFIG_MESSAGE } from '#cli/config/generation/setup.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { readPrintedRules } from '#cli/generation/setup/carryover/rules.ts';
import { MARKDOWNLINT_SCRIPT_SAMPLE, MARKDOWNLINT_FILE_ORDER_SAMPLE } from '#tests/config/generation/carryover.ts';

test('init compares the markdownlint table with what gspot runs', async () => {
    await using sandbox = await createGitSandbox({
        '.markdownlint.json': JSON.stringify({ MD018: true, MD001: false, MD024: { siblings_only: false } }),
        'README.md': '# Example\n',
    });
    const { plan, settings } = await planSandboxInit(sandbox.path);
    expect(settings['tools']).toStrictEqual({ markdownlint: { rules: { MD024: { siblings_only: false } } } });
    expect(settings['ignore']).toStrictEqual([
        { check: 'markdown/markdownlint', rule: 'MD001', reason: 'Carried over from .markdownlint.json.' },
    ]);
    expect(plan.carryover.find(({ path }) => path === '.markdownlint.json')).toMatchObject({
        covered: 1,
        carried: ['MD024', 'ignore MD001'],
        reasons: [],
    });
});

test('init carries .markdownlint.jsonc, which markdownlint-cli2 reads before .markdownlint.json', async () => {
    await using sandbox = await createGitSandbox({
        ...MARKDOWNLINT_FILE_ORDER_SAMPLE.files,
        'README.md': '# Example\n',
    });
    const { plan, settings } = await planSandboxInit(sandbox.path);
    expect(settings['tools']).toStrictEqual(MARKDOWNLINT_FILE_ORDER_SAMPLE.tools);
    expect(settings['ignore']).toBeUndefined();
    expect(plan.carryover.find(({ path }) => path === MARKDOWNLINT_FILE_ORDER_SAMPLE.unread)).toMatchObject({
        dropped: [UNREAD_CONFIG_MESSAGE],
    });
});

test('init replaces a markdownlint script config and names it unread', async () => {
    await using sandbox = await createGitSandbox({ ...MARKDOWNLINT_SCRIPT_SAMPLE.files, 'README.md': '# Example\n' });
    const { plan } = await planSandboxInit(sandbox.path);
    expect(plan.deleted.map(({ path }) => path)).toContain(MARKDOWNLINT_SCRIPT_SAMPLE.path);
    expect(plan.carryover.find(({ path }) => path === MARKDOWNLINT_SCRIPT_SAMPLE.path)).toMatchObject({
        tool: 'markdownlint-cli2',
        dropped: [UNREAD_CONFIG_MESSAGE],
    });
});

test('init asks for no reason for a markdownlint rule that markdownlint retired', async () => {
    await using sandbox = await createGitSandbox({
        '.markdownlint.json': '{ "MD002": false }',
        'README.md': '# Example\n',
    });
    const { plan } = await planSandboxInit(sandbox.path);
    expect(plan.carryover.find(({ path }) => path === '.markdownlint.json')).toMatchObject({ covered: 1, reasons: [] });
});

test('init compares the printed commitlint rules for .commitlintrc.yaml, which commitlint reads before .commitlintrc.yml', async () => {
    await using sandbox = await createGitSandbox({
        '.commitlintrc.yaml': '{}\n',
        '.commitlintrc.yml': '{}\n',
        '.gitignore': 'node_modules\n',
        'README.md': '# Example\n',
    });
    const printed = {
        rules: {
            'type-empty': [2, 'never'],
            'body-leading-blank': [0],
            'header-max-length': [2, 'always', 100],
            'subject-case': [2, 'always', 'lower-case'],
            'body-max-length': [2, 'always', 900],
            'type-enum': [2, 'always', ['special']],
        },
    };
    await writeProgramCommand(
        sandbox.path,
        'node_modules/.bin/commitlint',
        'fakes/tool',
        '--stdout',
        JSON.stringify(printed),
    );
    const { plan, settings } = await planSandboxInit(sandbox.path, { level: 'all' });
    expect(settings['tools']).toStrictEqual({
        commitlint: { rules: { 'subject-case': ['always', 'lower-case'] } },
    });
    expect(plan.carryover.find(({ path }) => path === '.commitlintrc.yaml')).toMatchObject({
        covered: 1,
        carried: ['subject-case', 'ignore body-leading-blank', 'ignore header-max-length'],
        reasons: [],
        dropped: ['body-max-length', 'type-enum'],
    });
});

test('a timed out rule reader stops after the setup timeout and supplies no settings', async () => {
    await using sandbox = await createGitSandbox({});
    using run = fakeCommands(undefined, () =>
        Promise.resolve({ code: 1, stdout: '', stderr: '', end: 'timed-out', duration: 60_000 }),
    );
    const printed = await readPrintedRules({
        root: sandbox.path,
        tool: process.execPath,
        search: { folders: [] },
        commandArguments: ['--print-config'],
        hasSeverity: true,
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]?.[1]?.timeoutSeconds).toBe(60);
    expect(printed).toBeUndefined();
});
