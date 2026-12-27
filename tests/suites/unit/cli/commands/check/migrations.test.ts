import { test, expect } from 'bun:test';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.each([
    { arguments: ['--only', 'postgres/grants'] },
    { arguments: ['--only', 'postgres/definer-search-path'] },
    { arguments: ['--only', 'postgres/grants,postgres/definer-search-path'] },
    { arguments: ['--only', 'postgres/migration-order,postgres/grants', '--skip', 'postgres/migration-order'] },
])('check $arguments fails once in each scope with malformed SQL', async ({ arguments: commandArguments }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { scopes: [{ path: 'app', configurations: ['postgres'] }] }),
        'migrations/1_invalid.sql': 'CREATE TABLE ;\n',
        'app/migrations/1_invalid.sql': 'CREATE TABLE ;\n',
    });
    const result = await runGspot(sandbox.path, ['check', ...commandArguments, '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(result.stdout));
    const syntax = report.checks.flatMap(({ check, scope, status, findings }) =>
        findings
            .filter(({ rule }) => rule === 'syntax' && check.startsWith('postgres/'))
            .map(({ file, line, column }) => ({ scope, status, file, line, column })),
    );
    expect(syntax).toStrictEqual([
        { scope: '', status: 'failed', file: 'migrations/1_invalid.sql', line: 1, column: 14 },
        { scope: 'app', status: 'failed', file: 'app/migrations/1_invalid.sql', line: 1, column: 14 },
    ]);
});
