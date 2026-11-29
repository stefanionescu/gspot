import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { VALUE_ROW_CASES, VALUE_ROW_PASSES } from '#tests/config/configurations/database/postgres/value-rows.ts';

import {
    CHECK_CONSTRAINT_CASES,
    CHECK_CONSTRAINT_PASSES,
} from '#tests/config/configurations/database/postgres/check-constraints.ts';
import {
    CLAUSE_LINE_CASES,
    CLAUSE_LINE_PASSES,
    STATEMENT_COMMENT_CASES,
} from '#tests/config/configurations/database/postgres/clause-lines.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all', tables: '[format]\nprint_width = 80\n' });
const MIGRATION = 'migrations/1_change.sql';

test.each([...CLAUSE_LINE_CASES, ...CHECK_CONSTRAINT_CASES, ...VALUE_ROW_CASES])(
    'statement-layout reports and fixes $name',
    async ({ sql, rules, fixed }) => {
        await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [MIGRATION]: sql });
        const findings = await runSandboxCheck(sandbox.path, 'postgres/statement-layout');
        expect(findings.map(({ rule, fixable }) => ({ rule, fixable }))).toStrictEqual(
            rules.map((rule) => ({ rule, fixable: true })),
        );
        const options = buildRunOptions({ only: ['postgres/statement-layout'] });
        const run = await runChecks(await openSession(sandbox.path), { ...options, fix: true });
        expect(run.fixes?.results).toMatchObject([{ status: 'changed', changed: [MIGRATION] }]);
        expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(fixed);
        expect(await runSandboxCheck(sandbox.path, 'postgres/statement-layout')).toStrictEqual([]);
    },
);

test.each([...CLAUSE_LINE_PASSES, ...CHECK_CONSTRAINT_PASSES, ...VALUE_ROW_PASSES])(
    'statement-layout passes $name',
    async ({ sql }) => {
        await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [MIGRATION]: sql });
        expect(await runSandboxCheck(sandbox.path, 'postgres/statement-layout')).toStrictEqual([]);
    },
);

test.each([...STATEMENT_COMMENT_CASES])('statement-layout reports $name, without a fix', async ({ sql, comment }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [MIGRATION]: sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/statement-layout');
    const lines = sql.split('\n');
    const index = lines.findIndex((text) => text.includes(comment));
    expect(findings.map(({ rule, line, column, fixable }) => ({ rule, line, column, fixable }))).toStrictEqual([
        {
            rule: 'statement-comment',
            line: index + 1,
            column: (lines[index] ?? '').indexOf(comment) + 1,
            fixable: false,
        },
    ]);
});
