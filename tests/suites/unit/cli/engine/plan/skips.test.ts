import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { listPackagePins } from '#cli/tools/pins.ts';
import { hostPlatform } from '#cli/manifests/tools.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { listSettingReaders } from '#cli/engine/plan/skips.ts';
import { NEXT_INTL_PROJECTS } from '#tests/config/engine/plan.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { isMacos, isWindows } from '#tests/setup/system/platform.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('a check whose required setting is missing is skipped with a note naming the setting', async () => {
    const settings = buildSandboxSettings(['xcode'], { level: 'all' });
    await using sandbox = await createGitSandbox({
        'gspot.toml': settings,
        'App.entitlements':
            '<?xml version="1.0"?><plist><dict><key>aps-environment</key><string>development</string></dict></plist>',
    });

    const result = await runSandboxChecks(sandbox.path, { only: ['xcode/entitlements'] });
    expect(result.report.checks).toMatchObject([
        {
            check: 'xcode/entitlements',
            status: 'skipped',
            note: expect.stringContaining('xcode.allowed_entitlements') as string,
        },
    ]);
});

test.each([false, true])('the SQL test check looks for a run written only in a child (present %j)', async (present) => {
    const tables = present ? '[scope.postgres]\ntest_runs=[{name="ordinary", setup=["load.pgsql"]}]\n' : '';
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['postgres'], {
                level: 'all',
                scopes: [{ path: 'app', configurations: ['postgres'] }],
                tables,
            }),
            'app/load.pgsql': 'SELECT 1;',
        },
        { commit: true },
    );
    using session = await openSession(sandbox.path);
    const check = 'postgres/test-dependencies';
    const planned = planChecks(session, { stage: 'commit', only: [check] });
    expect(planned).toMatchObject([{ check: { id: check }, scope: { path: '' } }]);
    expect(planned[0]!.skip).toStrictEqual(
        present ? undefined : { cause: 'setting', note: expect.stringContaining('postgres.test_runs') as string },
    );
    const { report } = await runSandboxChecks(session, { only: [check] });
    expect(report.checks).toMatchObject([{ check, scope: '', status: present ? 'passed' : 'skipped', findings: [] }]);
});

test.each([...NEXT_INTL_PROJECTS])(
    'translations/messages runs only where the project depends on next-intl: $name (selected: $selected)',
    async ({ scope, files, selected }) => {
        await using sandbox = await createGitSandbox({
            ...files,
            'gspot.toml': buildSandboxSettings(['translations'], {
                tables: '[translations]\nmessages_folder = "messages"\n',
                scopes: [{ path: 'app' }, { path: 'app/deep' }, { path: 'sibling' }],
            }),
            'source.ts': 'export {};\n',
            'app/source.ts': 'export {};\n',
            'app/deep/source.ts': 'export {};\n',
            'sibling/source.ts': 'export {};\n',
        });
        using session = await openSession(sandbox.path);
        const plannedChecks = planChecks(session, { stage: 'push', only: ['translations/messages'] });
        const planned = plannedChecks.find((planned) => planned.scope.path === scope)!;
        expect(planned.skip).toStrictEqual(
            selected ? undefined : { cause: 'condition', note: expect.stringContaining('next-intl') as string },
        );
    },
);

test('vue/vue-tsc without the typescript configuration is skipped with its condition', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript', 'vue']),
        'src/App.vue': '<template><p>App</p></template>',
    });
    expect(
        planChecks(await openSession(sandbox.path), { stage: 'all', only: ['vue/vue-tsc'] }).map(({ check, skip }) => ({
            check: check.id,
            skip,
        })),
    ).toStrictEqual([
        { check: 'vue/vue-tsc', skip: { cause: 'condition', note: expect.stringContaining('typescript') as string } },
    ]);
});

test.skipIf(!isWindows)('a check whose tool has no Windows build is skipped on Windows', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], { tables: '[security]\nsemgrep_rules = ["rules.yml"]\n' }),
        'rules.yml': 'rules: []\n',
        'source.py': 'PORT = 8080\n',
    });
    using session = await openSession(sandbox.path);
    expect(planChecks(session, { stage: 'all', only: ['security/semgrep'] }).map(({ skip }) => skip)).toStrictEqual([
        { cause: 'system', note: expect.stringContaining('semgrep') as string },
    ]);
});

test.skipIf(isWindows).each([false, true])(
    'Semgrep tools follow local rules at plan time (custom rules: %p)',
    async (hasRuleFiles) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['python'], {
                tables: hasRuleFiles ? '[security]\nsemgrep_rules = ["rules.yml"]\n' : '',
            }),
            'rules.yml': 'rules: []\n',
            'source.py': 'PORT = 8080\n',
        });
        using session = await openSession(sandbox.path);
        const plannedChecks = planChecks(session, { stage: 'push', only: ['security/semgrep'] });
        expect(plannedChecks[0]?.skip).toStrictEqual(
            hasRuleFiles
                ? undefined
                : {
                      cause: 'setting',
                      note: expect.stringContaining('security.semgrep_rules') as string,
                  },
        );
        expect(listPackagePins(session.toolConfigurations).python.some((pin) => pin.startsWith('semgrep=='))).toBe(
            hasRuleFiles,
        );
    },
);

test.skipIf(isWindows)('shipped Semgrep rules select its tool', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['fastapi']),
        'pyproject.toml': '[project]\nname = "example"\nversion = "1.0.0"\ndependencies = ["fastapi"]\n',
        'source.py': 'PORT = 8080\n',
    });
    using session = await openSession(sandbox.path);
    expect(planChecks(session, { stage: 'push', only: ['security/semgrep'] })[0]?.skip).toBeUndefined();
    expect(listPackagePins(session.toolConfigurations).python.some((pin) => pin.startsWith('semgrep=='))).toBe(true);
});

test('generated and vendored test files do not satisfy a source-tag condition', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['swift']),
        '.gitattributes': 'Generated.swift linguist-generated\nVendored.swift linguist-vendored\n',
        'Generated.swift': 'import XCTest\n',
        'Vendored.swift': 'import Testing\n',
        'Source.swift': 'let value = 1\n',
    });
    using session = await openSession(sandbox.path);
    expect(
        planChecks(session, { stage: 'push', only: ['swift/tests'] }).map(({ check, skip }) => ({
            check: check.id,
            skip,
        })),
    ).toStrictEqual([
        {
            check: 'swift/tests',
            skip: { cause: 'condition', note: expect.stringContaining('swift-test') as string },
        },
    ]);
});

test('pytest/tests skips a scope that holds no test file', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python', 'pytest'], { scopes: [{ path: 'docs' }, { path: 'app' }] }),
        'docs/conf.py': 'project = "example"\n',
        'app/main.py': 'VALUE = 1\n',
        'app/tests/test_main.py': 'def test_value():\n    assert True\n',
    });
    const plannedChecks = planChecks(await openSession(sandbox.path), { stage: 'push', only: ['pytest/tests'] });
    expect(plannedChecks.map(({ scope, skip }) => ({ scope: scope.path, skip }))).toStrictEqual([
        { scope: '', skip: undefined },
        { scope: 'app', skip: undefined },
        {
            scope: 'docs',
            skip: { cause: 'condition', note: expect.stringContaining('conftest.py') as string },
        },
    ]);
});

test.skipIf(isMacos)('a check for other systems names the host in its skip note', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['swift'], { level: 'all' }),
        'main.swift': 'let value = 1\n',
    });
    const plannedChecks = planChecks(await openSession(sandbox.path), {
        stage: 'all',
        only: ['swift/swiftlint-analyze'],
    });
    expect(plannedChecks.map(({ skip }) => skip)).toStrictEqual([
        { cause: 'system', note: `Runs on macos only, and this machine runs ${hostPlatform}.` },
    ]);
});

test('limit readers belong to the requested language', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript', 'python', 'swift'], { level: 'all' }),
    });
    using session = await openSession(sandbox.path);
    expect(listSettingReaders(session.settings, session.scopes[0]!, 'limits.python.max_file_lines')).toStrictEqual([
        { check: 'structure/long-files', enabled: true },
    ]);
    expect(listSettingReaders(session.settings, session.scopes[0]!, 'limits.swift.max_file_lines')).toStrictEqual([
        { check: 'swift/swiftlint', enabled: true },
    ]);
});

test('an ignore of a parent folder turns the check off in a nested scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], {
            scopes: [{ path: 'apps/web' }],
            tables: '[[ignore]]\ncheck = "bash/shellcheck"\npaths = ["apps"]\nreason = "The applications lint their own scripts."\n',
        }),
        'run.sh': '#!/usr/bin/env bash\n',
        'apps/web/run.sh': '#!/usr/bin/env bash\n',
    });
    const plannedChecks = planChecks(await openSession(sandbox.path), { stage: 'commit', only: ['bash/shellcheck'] });
    expect(plannedChecks.map(({ scope, skip }) => ({ scope: scope.path, cause: skip?.cause }))).toStrictEqual([
        { scope: '', cause: undefined },
        { scope: 'apps/web', cause: 'ignore' },
    ]);
});
