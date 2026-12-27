import { test, expect } from 'bun:test';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { CLEAN_BASH_SCRIPT } from '#tests/config/setup/languages.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('explain names the ignores of a check and the removals of a configuration, with the command that undoes each', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], {
            tables: [
                '[removed_configurations]',
                'markdown = "The project keeps no Markdown files."',
                '[[ignore]]',
                'check = "bash/shellcheck"',
                'rule = "SC2086"',
                'paths = ["entry.sh"]',
                'reason = "The script splits words on purpose."',
                '[[ignore]]',
                'check = "bash/shellcheck"',
                'reason = "Upstream checks these scripts."',
                '',
            ].join('\n'),
        }),
        'entry.sh': CLEAN_BASH_SCRIPT,
    });
    const check = await runGspot(sandbox.path, ['explain', 'bash/shellcheck']);
    expect(check.code, check.stdout + check.stderr).toBe(0);
    expect(check.stdout).toEndWith(
        [
            'Ignored in this repository:',
            '  rule SC2086 in entry.sh: The script splits words on purpose.  (undo: gspot unignore bash/shellcheck --rule SC2086 --paths entry.sh)',
            '  everywhere: Upstream checks these scripts.  (undo: gspot unignore bash/shellcheck)',
            '',
        ].join('\n'),
    );
    const configuration = await runGspot(sandbox.path, ['explain', 'markdown']);
    expect(configuration.code, configuration.stdout + configuration.stderr).toBe(0);
    expect(configuration.stdout).toEndWith(
        'Removed in this repository: The project keeps no Markdown files.  (undo: gspot add markdown)\n',
    );
});

test('explain site identifies dependencies that exclude a static site', async () => {
    await using sandbox = await createGitSandbox({});
    const result = await runGspot(sandbox.path, ['explain', 'site']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('Exclusions');
    expect(result.stdout).toContain('unless the scope depends on next, nuxt, @sveltejs/kit');
});
