import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import type { GspotError } from '#cli/system/errors.ts';
import { runCheckCode } from '#cli/engine/run/checks.ts';
import { SHIPPED_RUN } from '#tests/setup/cli/checks.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import type { CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { getManifestTarget } from '#tests/setup/cli/generated-files.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { matchFields, captureRejection } from '#tests/setup/cli/matchers.ts';
import { listCopyFiles, getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';

/**
Write the files of a sandbox that selects markdown, and plan its markdownlint check in a check session.
*/
async function planMarkdownlint(root: string): Promise<{ session: CheckSession; planned: PlannedCheck }> {
    await createFileTree(root, { 'gspot.toml': buildSandboxSettings(['markdown']), 'README.md': '# Example\n' });
    const session = { ...(await openSession(root)), generation: CHECK_GENERATION };
    const planned = planChecks(session, { stage: 'commit', only: ['markdown/markdownlint'] })[0]!;
    return { session, planned };
}

test('a Markdown command run in a copy keeps the config files its manifest writes', async () => {
    await using sandbox = await createGitSandbox({});
    const { session, planned } = await planMarkdownlint(sandbox.path);
    expect(listCopyFiles(session, planned, planned.check.command!)).toStrictEqual([
        'README.md',
        getManifestTarget('markdown', 'markdownlint-cli2.mjs'),
        getManifestTarget('markdown', 'markdownlint.jsonc'),
    ]);
    expect(() => listCopyFiles(session, planned, ['markdownlint-cli2', '{config_file:absent}'])).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'settings',
            message: expect.stringContaining('{config_file:absent}') as string,
        }),
    );
});

test('a command check that names the config of an unselected configuration names that configuration', async () => {
    await using sandbox = await createGitSandbox({});
    const { session, planned } = await planMarkdownlint(sandbox.path);
    const command = ['markdownlint-cli2', '{config_file:eslint}'];
    const code = SHIPPED_RUN.selectCheckCode(planned.check);
    const error = await captureRejection(runCheckCode(session, { ...planned, command }, code, {}));
    expect(error).toMatchObject({
        name: 'GspotError',
        code: 'settings',
        message:
            '{config_file:eslint} in markdown/markdownlint belongs to javascript, which no scope selects. Run gspot add javascript.',
    });
});

test('a config name that several configurations write comes from the configuration that a scope selects', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['flask']),
        'app.py': 'PORT = 8080\n',
    });
    const session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const planned = planChecks(session, { stage: 'push', only: ['security/semgrep'] })[0]!;
    expect(getConfigPath(session, planned, 'semgrep')).toBe(getManifestTarget('flask', 'semgrep.yml'));
});

test('a check in each scope gets the semgrep.yml of the configuration that its scope selects', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [
                { path: 'api', configurations: ['flask'] },
                { path: 'web', configurations: ['django'] },
            ],
        }),
        'api/app.py': 'PORT = 8080\n',
        'web/app.py': 'PORT = 8080\n',
    });
    const session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const plannedChecks = planChecks(session, { stage: 'push', only: ['security/semgrep'] });
    const scopeChecks = ['api', 'web'].map((path) => plannedChecks.find(({ scope }) => scope.path === path)!);
    expect(scopeChecks.map((planned) => getConfigPath(session, planned, 'semgrep'))).toStrictEqual([
        getManifestTarget('flask', 'semgrep.yml'),
        getManifestTarget('django', 'semgrep.yml'),
    ]);
});
