import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { BROKEN_IF_SCRIPT } from '#tests/config/setup/languages.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { expandCommand } from '#cli/engine/run/tool-runs/placeholders.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { parseCommandFindings } from '#cli/engine/run/tool-runs/output.ts';
import { CLI_BIN, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { spawnCommand, spawnBlockingCommand } from '#tests/setup/system/processes.ts';

import {
    SYNTAX_FILES,
    DIALECT_FIXES,
    DIALECT_SOURCES,
    SHELLCHECK_DIALECT_FINDINGS,
} from '#tests/config/integration/languages.ts';

test('ShellCheck reports a finding in a filename that starts with a dash', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        '-f.sh': '#!/bin/sh\necho $1\n',
        'ok.sh': '#!/bin/sh\necho ok\n',
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const result = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'bash/shellcheck', '--json'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(runReportSchema.parse(JSON.parse(result.stdout)).checks).toMatchObject([
        { status: 'failed', fileCount: 2, findings: [{ file: '-f.sh', line: 2, rule: 'SC2086' }] },
    ]);
});

test.each([
    { level: 'basic', findings: [] },
    { level: 'all', findings: [{ file: 'deploy.sh', rule: 'SC2154' }] },
] as const)('ShellCheck at level $level skips the warnings that a bats file cannot avoid', async (row) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { level: row.level }),
        'deploy.sh': `#!/usr/bin/env bash\nprintf '%s\\n' "\${DEPLOY_TARGET}"\n`,
        'suite.bats': `#!/usr/bin/env bats

setup() {
  RESULT=ready
}

@test "changes the value" {
  NAME=changed
}

@test "reads the changed value" {
  run printf '%s\\n' "\${NAME}"
}

load_helper
load_helper() { :; }
`,
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const checked = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'bash/shellcheck', '--json'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const report = runReportSchema.parse(JSON.parse(checked.stdout));
    const code = row.findings.length === 0 ? 0 : 1;
    expect([checked.code, report.exitCode]).toStrictEqual([code, code]);
    expect(report.checks).toMatchObject([
        { check: 'bash/shellcheck', scope: '', status: code === 0 ? 'passed' : 'failed' },
    ]);
    const checkedFindings = report.checks.flatMap(({ findings }) => findings);
    expect(checkedFindings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([...row.findings]);
});

test('ShellCheck reports dialect findings by shebang', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { level: 'all', scopes: [{ path: 'app' }] }),
        ...DIALECT_SOURCES,
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'bash/shellcheck', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const dialects = await spawnCommand(command, options);
    expect(dialects.code, dialects.stdout + dialects.stderr).toBe(1);
    expect(
        runReportSchema
            .parse(JSON.parse(dialects.stdout))
            .checks.flatMap(({ findings }) => findings.map(({ file, rule }) => ({ file, rule })))
            .toSorted((left, right) => compareText(left.file, right.file)),
    ).toStrictEqual([...SHELLCHECK_DIALECT_FINDINGS]);
    await createFileTree(sandbox.path, DIALECT_FIXES);
    const corrected = await spawnCommand(command, options);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    expect(
        runReportSchema
            .parse(JSON.parse(corrected.stdout))
            .checks.filter(({ check }) => check === 'bash/shellcheck')
            .map(({ scope, status, fileCount, findings }) => ({ scope, status, fileCount, findings })),
    ).toStrictEqual([
        { scope: '', status: 'passed', fileCount: 2, findings: [] },
        { scope: 'app', status: 'passed', fileCount: 1, findings: [] },
    ]);
});

test('partial ShellCheck output beside an unreadable file gives a note that names the file', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'sample.sh': '#!/usr/bin/env bash\necho $unquoted\n',
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    using opened = await openSession(sandbox.path);
    const session = { ...opened, generation: CHECK_GENERATION };
    const planned = planChecks(session, { stage: 'commit', only: ['bash/shellcheck'] })[0]!;
    const command = expandCommand(session, planned, planned.check.command!, {
        files: ['sample.sh', 'missing.sh'],
        scopePath: '',
        root: sandbox.path,
    }).filter((argument) => typeof argument === 'string');
    const folders = { cwd: sandbox.path, root: sandbox.path };
    const broken = spawnBlockingCommand(command, { cwd: sandbox.path });
    expect(broken.code, broken.stderr).toBe(2);
    const note = parseCommandFindings(planned, broken, folders, {}).note ?? '';
    expect(note).toContain('missing.sh');
});

test.skipIf(isWindows)('bash/zsh-syntax accepts clean files and reports a syntax error in script.zsh', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { level: 'all' }),
        ...SYNTAX_FILES,
    });

    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'bash/zsh-syntax', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const clean = await spawnCommand(command, options);
    expect(clean.code, clean.stdout + clean.stderr).toBe(0);
    const cleanChecks = runReportSchema.parse(JSON.parse(clean.stdout)).checks;
    expect(cleanChecks).toMatchObject([{ status: 'passed', fileCount: 2, findings: [] }]);
    await writeFile(join(sandbox.path, 'script.zsh'), 'if then\n');
    const broken = await spawnCommand(command, options);
    expect(broken.code, broken.stdout + broken.stderr).toBe(1);
    expect(runReportSchema.parse(JSON.parse(broken.stdout)).checks).toMatchObject([
        {
            check: 'bash/zsh-syntax',
            status: 'failed',
            findings: [{ file: 'script.zsh', line: 2, message: expect.stringContaining('parse error') as string }],
        },
    ]);
});

test('shfmt reports a syntax error as a finding and passes after the script is repaired', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash', 'format']),
        'broken script.sh': BROKEN_IF_SCRIPT,
    });

    const command = [process.execPath, CLI_BIN, 'check', '--only', 'bash/shfmt', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const failedOutput = await spawnCommand(command, options);
    const failed = runReportSchema.parse(JSON.parse(failedOutput.stdout));
    expect(failed.exitCode, JSON.stringify(failed)).toBe(1);
    expect(failed.checks).toMatchObject([
        { status: 'failed', findings: [{ file: 'broken script.sh', line: 1, column: 1, fixable: false }] },
    ]);
    await writeFile(join(sandbox.path, 'broken script.sh'), 'echo example\n');
    const correctionOutput = await spawnCommand(command, options);
    const correction = runReportSchema.parse(JSON.parse(correctionOutput.stdout));
    expect(correction.exitCode, JSON.stringify(correction)).toBe(0);
    expect(correction.checks).toMatchObject([{ status: 'passed', findings: [] }]);
});

test.each([
    {
        name: 'the case indent and simplify rules of the generated .editorconfig',
        tables: '',
        path: 'bin/release',
        source: '#!/usr/bin/env bash\ncount=1\ncase "$1" in\nup) printf "%s\\n" $(( $count + 1 )) ;;\nesac\n',
        fixed: '#!/usr/bin/env bash\ncount=1\ncase "$1" in\n    up) printf "%s\\n" $((count + 1)) ;;\nesac\n',
    },
    {
        name: 'tabs',
        tables: '[format]\nindent_style = "tab"\nindent_width = 4\n',
        path: 'bin/example',
        source: '#!/bin/sh\nif true; then\n  echo ready\nfi\n',
        fixed: '#!/bin/sh\nif true; then\n\techo ready\nfi\n',
    },
    {
        name: 'the indent of a format override over the indent of every file',
        tables: '[format]\nindent_width = 2\n\n[[format.override]]\npaths = ["**/*.sh", "**/*.bash"]\nindent_width = 4\n',
        path: 'example.sh',
        source: 'if true; then\n    echo ready\nfi\ncase "$1" in\nup) echo up ;;\nesac\n',
        fixed: 'if true; then\n    echo ready\nfi\ncase "$1" in\n    up) echo up ;;\nesac\n',
    },
])('shfmt reports and fixes script formatting with $name', async ({ tables, path, source, fixed }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash', 'format'], { tables }),
        [path]: source,
    });

    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'bash/shfmt', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const brokenOutput = await spawnCommand(command, options);
    const broken = runReportSchema.parse(JSON.parse(brokenOutput.stdout));
    expect(broken.exitCode, JSON.stringify(broken)).toBe(1);
    const correctionOutput = await spawnCommand([...command, '--fix'], options);
    const correction = runReportSchema.parse(JSON.parse(correctionOutput.stdout));
    expect(correction.exitCode, JSON.stringify(correction)).toBe(0);
    expect(await readFile(join(sandbox.path, path), 'utf8')).toBe(fixed);
    const verifiedOutput = await spawnCommand(command, options);
    expect(parsePassingReport(verifiedOutput).checks).toMatchObject([{ check: 'bash/shfmt', scope: '' }]);
});
