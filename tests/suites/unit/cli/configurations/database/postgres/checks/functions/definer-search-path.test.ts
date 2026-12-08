import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

import {
    DEFINER_REPAIRS,
    DEFINER_FUNCTION_SQL,
    DEFINER_REASON_CASES,
    SECURITY_ALTERATIONS,
    DEFINER_PATH_MESSAGES,
    DEFINER_REASON_MESSAGE,
} from '#tests/config/configurations/database/postgres/definer-search-path.ts';

test.each([...DEFINER_REPAIRS])('definer-search-path accepts a later $name migration', async ({ sql }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        'migrations/1_definer.sql': DEFINER_FUNCTION_SQL,
        'migrations/2_repair.sql': sql,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/definer-search-path')).toStrictEqual([]);
});

test('definer-search-path keeps an unsafe overload when another signature is repaired', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        'migrations/1_definer.sql': DEFINER_FUNCTION_SQL,
        'migrations/2_overload.sql':
            '-- The admin page grants access to one account.\nCREATE FUNCTION public.grant_access(account_id int) RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1 $$;\n',
        'migrations/3_repair.sql': "ALTER FUNCTION public.grant_access() SET search_path = '';\n",
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/definer-search-path');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: 'migrations/2_overload.sql', line: 2, rule: 'search-path' },
    ]);
});

test('definer-search-path reports a SECURITY DEFINER function without search_path and passes once it sets one', async () => {
    const path = 'migrations/1_access.sql';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        [path]: DEFINER_FUNCTION_SQL,
    });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/definer-search-path');
    expect(reported.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: path, line: 2, rule: 'search-path' },
    ]);
    await writeFile(
        join(sandbox.path, path),
        "-- The invite form grants access to teams that the caller cannot read.\nCREATE FUNCTION grant_access() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
    );
    expect(await runSandboxCheck(sandbox.path, 'postgres/definer-search-path')).toStrictEqual([]);
});

test.each([...SECURITY_ALTERATIONS])(
    'definer-search-path replays ALTER FUNCTION $change',
    async ({ change, initial, unsafe }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
            'migrations/1_create.sql': `-- The access check reads the rows of every team.\nCREATE FUNCTION access() RETURNS int LANGUAGE sql ${initial} AS $$ SELECT 1 $$;`,
            'migrations/2_alter.sql': `ALTER FUNCTION access() ${change};`,
        });
        const findings = await runSandboxCheck(sandbox.path, 'postgres/definer-search-path');
        expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual(
            unsafe ? [{ file: 'migrations/2_alter.sql', rule: 'search-path' }] : [],
        );
    },
);

test.each([...DEFINER_PATH_MESSAGES])(
    'definer-search-path reports a SECURITY DEFINER function with $clause',
    async ({ clause, message }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
            'migrations/1_access.sql': `-- The invite form grants access to teams that the caller cannot read.\nCREATE FUNCTION grant_access() RETURNS void LANGUAGE sql SECURITY DEFINER ${clause} AS $$ SELECT 1 $$;\n`,
        });
        const findings = await runSandboxCheck(sandbox.path, 'postgres/definer-search-path');
        expect(
            findings.map(({ rule, fingerprint, message: reported }) => ({ rule, fingerprint, message: reported })),
        ).toStrictEqual([{ rule: 'search-path', fingerprint: 'public.grant_access()', message }]);
    },
);

test('definer-search-path reports a SECURITY DEFINER function that resets search_path', async () => {
    const path = 'migrations/1_access.sql';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        [path]: '-- The invite form grants access to teams that the caller cannot read.\nCREATE FUNCTION grant_access() RETURNS void LANGUAGE sql SECURITY DEFINER RESET search_path AS $$ SELECT 1 $$;\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/definer-search-path');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: path, line: 2, rule: 'search-path' },
    ]);
});

test.each([...DEFINER_REASON_CASES])('definer-reason with $name', async ({ tables, files, findings }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables }),
        ...files,
    });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/definer-search-path');
    expect(
        reported.map(({ file, line, rule, fingerprint, message }) => ({ file, line, rule, fingerprint, message })),
    ).toStrictEqual(
        findings.map((finding) => ({
            ...finding,
            rule: 'definer-reason',
            message: `${finding.fingerprint}: ${DEFINER_REASON_MESSAGE}`,
        })),
    );
});

test('an ignore record of definer-reason drops the finding of a SECURITY DEFINER function without a reason', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            tables: `[[ignore]]
check = "postgres/definer-search-path"
rule = "definer-reason"
reason = "The team owner wrote the reason in the docs of the invite form."
`,
        }),
        'migrations/1_create.sql':
            "CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
    });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/definer-search-path');
    expect(reported.map(({ rule }) => rule)).toStrictEqual(['definer-reason']);
    const { report } = await runSandboxChecks(sandbox.path, { only: ['postgres/definer-search-path'] });
    expect(report.checks.map(({ status, findings }) => ({ status, findings }))).toStrictEqual([
        { status: 'passed', findings: [] },
    ]);
});
