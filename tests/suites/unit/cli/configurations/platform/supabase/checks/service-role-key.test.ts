import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { listFindingRows } from '#tests/setup/cli/commands.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SERVICE_KEY_SETTINGS } from '#tests/config/configurations/platform/supabase.ts';

test("service role keys are allowed in each scope's test files and refused in client files", async () => {
    const reader = 'export const key = process.env.SUPABASE_SERVICE_ROLE_KEY;\n';
    await using sandbox = await createGitSandbox({
        'gspot.toml': SERVICE_KEY_SETTINGS,
        'qa/entry.ts': reader,
        'tests/default.ts': reader,
        'client.ts': reader,
        'apps/web/verification/entry.ts': reader,
        'apps/web/qa/entry.ts': reader,
        'apps/web/client.ts': reader,
    });

    const result = await runChecks(
        await openSession(sandbox.path),
        buildRunOptions({ only: ['supabase/service-role-key'] }),
    );

    expect(
        result.report.checks.flatMap(({ findings }) => findings.map(({ file, rule }) => ({ file, rule }))),
    ).toStrictEqual([
        { file: 'client.ts', rule: 'service-role-key' },
        { file: 'tests/default.ts', rule: 'service-role-key' },
        { file: 'apps/web/client.ts', rule: 'service-role-key' },
    ]);
});

test('service role keys are refused in component and module clients and allowed in the functions folder', async () => {
    const settings = buildSandboxSettings(['supabase'], { tables: '[supabase]\nfunctions_folder = "server"\n' });
    await using sandbox = await createGitSandbox({
        'gspot.toml': settings,
        'client.vue': '<script setup>const key = process.env.SUPABASE_SERVICE_ROLE_KEY;</script>\n',
        'client.mts': 'export const key = process.env.SUPABASE_SERVICE_ROLE_KEY;\n',
        'server/allowed.ts': 'export const key = process.env.SUPABASE_SERVICE_ROLE_KEY;\n',
        'notes.txt': 'SUPABASE_SERVICE_ROLE_KEY\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'supabase/service-role-key');
    expect(findings.map(({ file }) => file)).toStrictEqual(['client.mts', 'client.vue']);
});

test('service role keys are allowed in a functions folder whose name holds glob characters', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase'], { tables: '[supabase]\nfunctions_folder = "fn[1]"\n' }),
        'fn[1]/allowed.ts': 'export const key = process.env.SUPABASE_SERVICE_ROLE_KEY;\n',
        'fn1/client.ts': 'export const key = process.env.SUPABASE_SERVICE_ROLE_KEY;\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'supabase/service-role-key');
    expect(findings.map(({ file }) => file)).toStrictEqual(['fn1/client.ts']);
});

test('a secret Supabase key is refused in client files', async () => {
    const settings = buildSandboxSettings(['supabase'], {
        tables: 'test_files = ["qa/**"]\n[supabase]\nfunctions_folder = "server"\n[[scope]]\npath = "apps/web"\nconfigurations = ["supabase"]\n[scope.supabase]\nfunctions_folder = "server"\n',
    });
    const source = 'export const key = "sb_secret_example";\n';
    const allowed = {
        'server/admin.ts': source,
        'qa/admin.ts': source,
        'apps/web/server/admin.ts': source,
        'publishable.ts': 'export const key = "sb_publishable_example";\n',
    };
    const clients = ['client.ts', 'apps/web/client.ts'];
    await using sandbox = await createGitSandbox({
        'gspot.toml': settings,
        ...allowed,
        ...Object.fromEntries(clients.map((path) => [path, source])),
    });

    const failed = await runChecks(
        await openSession(sandbox.path),
        buildRunOptions({ only: ['supabase/service-role-key'] }),
    );

    expect(listFindingRows(failed.report)).toStrictEqual(
        clients.map((file) => ({ file, line: 1, rule: 'service-role-key' })),
    );
});

test('a node script without an extension that reads the service role key is reported', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'bin/admin': '#!/usr/bin/env node\nconsole.log(process.env.SUPABASE_SERVICE_ROLE_KEY);\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'supabase/service-role-key');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'bin/admin', rule: 'service-role-key' },
    ]);
});
