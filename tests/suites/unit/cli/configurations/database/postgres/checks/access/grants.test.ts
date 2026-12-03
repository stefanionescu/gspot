import { test, expect } from 'bun:test';
import { matchFields } from '#tests/setup/matchers.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { PUBLIC_LEVEL_CASES, CALLER_GRANT_CASES } from '#tests/config/configurations/database/postgres/grants.ts';

import {
    GRANT_ALL_CASES,
    DEFAULT_GRANT_ALL_CASES,
} from '#tests/config/configurations/database/postgres/all-privileges.ts';
import {
    GRANT_ALL_DROP_CASES,
    GRANT_ALL_RENAME_CASES,
} from '#tests/config/configurations/database/postgres/target-changes.ts';

test('grants reports GRANT ALL in both direct and default privileges', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        'migrations/1_grants.sql': `GRANT ALL ON TABLE orders TO app_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO app_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO app_reader;
`,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings).toStrictEqual(
        [1, 2].map((line) => matchFields({ file: 'migrations/1_grants.sql', line, rule: 'grant-all' })),
    );
});

test('grants reports a GRANT ALL of a frozen migration until a later migration revokes it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables: '[postgres]\nfrozen_through = "2"\n' }),
        'migrations/V1_orders.sql': 'GRANT ALL ON TABLE orders TO authenticated;\n',
        'migrations/V2_items.sql': 'GRANT ALL ON TABLE "public"."items" TO "authenticated";\n',
        'migrations/V3_revoke.sql': 'REVOKE ALL ON TABLE items FROM authenticated;\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: 'migrations/V1_orders.sql', line: 1, rule: 'grant-all' },
    ]);
});

test.each([
    ...CALLER_GRANT_CASES,
    ...GRANT_ALL_CASES,
    ...DEFAULT_GRANT_ALL_CASES,
    ...GRANT_ALL_DROP_CASES,
    ...GRANT_ALL_RENAME_CASES,
])('grants with $name', async ({ migrations, findings: expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        ...Object.fromEntries(migrations.map((sql, index) => [`migrations/${String(index + 1)}_change.sql`, sql])),
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([...expected]);
});

test.each([...PUBLIC_LEVEL_CASES])('grants with $name', async ({ level, migrations, findings: expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level }),
        ...Object.fromEntries(migrations.map((sql, index) => [`migrations/${String(index + 1)}_change.sql`, sql])),
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([...expected]);
});
