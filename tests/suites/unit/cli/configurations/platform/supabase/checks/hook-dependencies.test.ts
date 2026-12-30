import { test, expect } from 'bun:test';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SUPABASE_CONFIG_PATH } from '#tests/config/setup/sandboxes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

import {
    HOOK_SQL,
    HOOK_VIEW,
    AUTH_HOOK,
    HOOK_TABLE,
    HOOK_GRANT,
    HOOK_OWNER,
    HOOK_USAGE,
    HOOK_REVOKE,
    HOOK_DEFAULTS,
    HOOK_MIGRATION,
    TOKEN_FUNCTION,
    HOOK_SIGNATURES,
    HOOK_COLUMN_TYPES,
    HOOK_SCHEMA_GRANT,
} from '#tests/config/configurations/platform/supabase.ts';

async function checkHook(sql: string, project: string | null = AUTH_HOOK) {
    const settings = buildSandboxSettings(['supabase'], { level: 'all' });
    await using sandbox = await createGitSandbox({
        'gspot.toml': settings,
        [HOOK_MIGRATION]: sql,
        ...(project !== null && { [SUPABASE_CONFIG_PATH]: project }),
    });
    return await runSandboxCheck(sandbox.path, 'supabase/hook-dependencies');
}

test.each(HOOK_SIGNATURES)('the hook requires the exact function signature instead of %s', async (sql) => {
    const findings = await checkHook(`CREATE SCHEMA accounts;\n${sql}`);
    expect(findings).toMatchObject([{ rule: 'hook-target', file: SUPABASE_CONFIG_PATH, line: 3, column: 3 }]);
    expect(findings[0]!.message).toContain('accounts.set_token_role(jsonb) returning jsonb');
    expect(findings[0]!.message).toContain(`${HOOK_MIGRATION}:2:1`);
});

test('a hook and its grant use the column type in the signature', async () => {
    expect(await checkHook(HOOK_COLUMN_TYPES)).toStrictEqual([]);
    const view = HOOK_COLUMN_TYPES.replace(HOOK_TABLE, () => HOOK_VIEW);
    const findings = await checkHook(view);
    expect(findings).toMatchObject([{ rule: 'needs-evidence', file: SUPABASE_CONFIG_PATH, line: 3, column: 3 }]);
    expect(findings[0]!.message).toContain('accounts.set_token_role');
});

test('a hook sees grants on its own overload and the final names, including a rolled-back revoke', async () => {
    expect(await checkHook(HOOK_SQL)).toStrictEqual([]);
    const rolledBack = `${HOOK_SQL}\nSAVEPOINT s; ${HOOK_REVOKE} ROLLBACK TO s;`;
    expect(await checkHook(rolledBack)).toStrictEqual([]);
    const replaced = TOKEN_FUNCTION.replace('CREATE', 'CREATE OR REPLACE');
    expect(await checkHook(`${HOOK_SQL}\n${replaced}`)).toStrictEqual([]);
    const other = `${HOOK_SQL}\n${HOOK_REVOKE}\n${HOOK_SIGNATURES[1]}\n${HOOK_GRANT.replace('jsonb', 'text')}`;
    const findings = await checkHook(other);
    expect(findings).toMatchObject([{ rule: 'hook-access', file: SUPABASE_CONFIG_PATH, line: 3, column: 3 }]);
    expect(findings[0]!.message).toContain('EXECUTE');
    expect(findings[0]!.message).toContain('supabase_auth_admin');
    const renamed = `${HOOK_SQL}\nALTER SCHEMA accounts RENAME TO profiles;`;
    expect(await checkHook(renamed)).toMatchObject([{ rule: 'hook-target', line: 3 }]);
    expect(await checkHook(renamed, AUTH_HOOK.replace('accounts', 'profiles'))).toStrictEqual([]);
});

test('schema access and execution are separate and a recreation starts with its own defaults', async () => {
    const findings = await checkHook(HOOK_SQL.replace(HOOK_USAGE, ''));
    expect(findings).toMatchObject([{ rule: 'hook-access', line: 3 }]);
    expect(findings[0]!.message).toContain('USAGE on schema accounts');
    const recreated = `${HOOK_SQL}
DROP FUNCTION accounts.set_token_role(jsonb);
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
${TOKEN_FUNCTION}`;
    expect(await checkHook(recreated)).toMatchObject([{ rule: 'hook-access', line: 3 }]);
    expect(await checkHook(`${recreated}\n${HOOK_GRANT}`)).toStrictEqual([]);
});

test('a schema grant applies to existing routines of the selected kind and schema', async () => {
    const sql = HOOK_SQL.replace(HOOK_GRANT, '');
    expect(await checkHook(`${sql}\n${HOOK_SCHEMA_GRANT}`)).toStrictEqual([]);
    for (const grant of [
        HOOK_SCHEMA_GRANT.replace('ROUTINES', 'PROCEDURES'),
        HOOK_SCHEMA_GRANT.replace('accounts', 'public'),
    ]) {
        const findings = await checkHook(`${sql}\n${grant}`);
        expect(findings).toMatchObject([{ rule: 'hook-access', file: SUPABASE_CONFIG_PATH, line: 3, column: 3 }]);
        expect(findings[0]!.message).toContain('EXECUTE');
    }
    const revoke = HOOK_SCHEMA_GRANT.replace('GRANT', 'REVOKE').replace(' TO ', ' FROM ');
    expect(await checkHook(`${HOOK_SQL}\n${revoke}`)).toMatchObject([{ rule: 'hook-access', line: 3 }]);
});

test('the current owner can run the hook until ownership changes or the schema drops', async () => {
    const owned = HOOK_SQL.replace(HOOK_GRANT, () => HOOK_OWNER);
    expect(await checkHook(owned)).toStrictEqual([]);
    const transfer = HOOK_OWNER.replace('supabase_auth_admin', 'postgres');
    expect(await checkHook(`${owned}\n${transfer}`)).toMatchObject([{ rule: 'hook-access', line: 3 }]);
    const recreated = `${owned}\nDROP SCHEMA accounts CASCADE; CREATE SCHEMA accounts; ${HOOK_USAGE}`;
    expect(await checkHook(recreated)).toMatchObject([{ rule: 'hook-target', line: 3 }]);
});

test('a creator default for an unrelated role does not grant the hook access', async () => {
    expect(await checkHook(HOOK_DEFAULTS)).toMatchObject([{ rule: 'hook-access' }]);
    expect(await checkHook(HOOK_DEFAULTS.replace('TO reader', 'TO supabase_auth_admin'))).toStrictEqual([]);
    expect(await checkHook(HOOK_DEFAULTS.replace('TO reader', 'TO PUBLIC'))).toStrictEqual([]);
    expect(await checkHook(`${HOOK_DEFAULTS}\nGRANT reader TO supabase_auth_admin;`)).toStrictEqual([]);
    const uncertain = HOOK_SQL.replace('jsonb) TO supabase_auth_admin', 'jsonb) TO CURRENT_USER');
    expect(await checkHook(uncertain)).toMatchObject([{ rule: 'needs-evidence' }]);
});

test('a default grant applies only in the schema named by the creator', async () => {
    const grants = HOOK_DEFAULTS.replace('owner GRANT', 'owner IN SCHEMA public GRANT').replace(
        'TO reader',
        'TO supabase_auth_admin',
    );
    const findings = await checkHook(grants);
    expect(findings).toMatchObject([{ rule: 'hook-access', file: SUPABASE_CONFIG_PATH, line: 3, column: 3 }]);
    expect(findings[0]!.message).toContain('EXECUTE');
    expect(await checkHook(grants.replace('IN SCHEMA public', 'IN SCHEMA accounts'))).toStrictEqual([]);
});

test('a membership grants execution only when the hook role inherits it', async () => {
    const role = 'supabase_auth_admin';
    const membership = `GRANT reader TO ${role}`;
    const restricted = `${HOOK_DEFAULTS}\nALTER ROLE ${role} NOINHERIT;`;
    expect(await checkHook(`${HOOK_DEFAULTS}\n${membership} WITH INHERIT FALSE;`)).toMatchObject([
        { rule: 'hook-access' },
    ]);
    expect(await checkHook(`${restricted}\n${membership};`)).toMatchObject([{ rule: 'hook-access' }]);
    expect(await checkHook(`${restricted}\n${membership} WITH INHERIT TRUE;`)).toStrictEqual([]);
});

test('disabled, absent and HTTP hooks do not need a database target', async () => {
    for (const project of [
        null,
        '[auth]',
        AUTH_HOOK.replace('enabled=true', 'enabled=false'),
        AUTH_HOOK.replace('pg-functions:', 'https:'),
    ]) {
        expect(await checkHook('SELECT 1;', project)).toStrictEqual([]);
    }
});

test('a malformed hook names the key without printing the address or a credential', async () => {
    const secret = 'do-not-print-this';
    const project = AUTH_HOOK.replace('postgres/', () => `user:${secret}@postgres/`);
    const findings = await checkHook(HOOK_SQL, project);
    expect(findings).toMatchObject([{ rule: 'hook-target', file: SUPABASE_CONFIG_PATH, line: 3, column: 3 }]);
    expect(findings[0]!.message).toContain('auth.hook.custom_access_token.uri');
    expect(JSON.stringify(findings)).not.toContain(secret);
    expect(JSON.stringify(findings)).not.toContain('pg-functions://');
    expect(await checkHook(HOOK_SQL, AUTH_HOOK.replace('postgres/', 'external/'))).toMatchObject([
        { rule: 'needs-evidence' },
    ]);
    expect(await checkHook(HOOK_SQL, '[broken')).toMatchObject([
        { rule: 'syntax', file: SUPABASE_CONFIG_PATH, line: 1 },
    ]);
});

test('a project-only change runs the hook check and a sibling grant cannot make the root pass', async () => {
    const check = 'supabase/hook-dependencies';
    const configurations = ['supabase'];
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(configurations, {
                level: 'all',
                scopes: [{ path: 'other', configurations }],
            }),
            [HOOK_MIGRATION]: HOOK_SQL.replace(HOOK_GRANT, ''),
            [SUPABASE_CONFIG_PATH]: AUTH_HOOK,
            [`other/${HOOK_MIGRATION}`]: HOOK_SQL,
            [`other/${SUPABASE_CONFIG_PATH}`]: AUTH_HOOK,
        },
        { commit: true },
    );
    const { report } = await runSandboxChecks(sandbox.path, { only: [check] });
    expect(report.checks).toMatchObject([
        { check, scope: '', status: 'failed', findings: [{ file: SUPABASE_CONFIG_PATH, rule: 'hook-access' }] },
        { check, scope: 'other', status: 'passed', findings: [] },
    ]);
    const staged = await runSandboxChecks(sandbox.path, {
        only: [check],
        stage: 'commit',
        selection: { content: 'index', paths: [SUPABASE_CONFIG_PATH] },
    });
    expect(staged.report.exitCode).toBe(1);
    expect(staged.report.checks.find((row) => row.scope === '')).toMatchObject({
        check,
        scope: '',
        status: 'failed',
        findings: [{ file: SUPABASE_CONFIG_PATH, rule: 'hook-access' }],
    });
});
