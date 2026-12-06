import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { DENO_PANIC_OUTPUT } from '#tests/config/configurations/platform/supabase.ts';

async function prepareDenoSession(root: string) {
    using resources = new DisposableStack();
    const session = resources.use(await openSession(root));
    resources.use(fakeToolExecutables(['deno']));
    const run = resources.use(
        fakeCommands().mockResolvedValue({
            code: 0,
            stdout: '{"diagnostics":[],"errors":[]}',
            stderr: '',
            end: 'exited',
            duration: 1,
        }),
    );
    const owned = resources.move();
    return { session, run, [Symbol.dispose]: owned[Symbol.dispose].bind(owned) };
}

test('supabase/deno-lint runs in each scope folder on each edge function of its functions folder, without _shared', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase'], {
            scopes: [{ path: 'apps/api', configurations: ['supabase'] }],
            tables: '[scope.supabase]\nfunctions_folder = "edge"\n',
        }),
        'supabase/functions/root/index.ts': 'export {};\n',
        'apps/api/edge/hello/index.ts': 'export {};\n',
        'apps/api/edge/_shared/index.ts': 'export {};\n',
    });

    using deno = await prepareDenoSession(sandbox.path);
    const { session, run } = deno;
    expect(await runSandboxCheck(session.root, 'supabase/deno-lint', { scope: '' })).toStrictEqual([]);
    expect(await runSandboxCheck(session.root, 'supabase/deno-lint', { scope: 'apps/api' })).toStrictEqual([]);
    expect(run.mock.calls.map(([command, options]) => ({ cwd: options.cwd, target: command.at(-1) }))).toStrictEqual([
        { cwd: sandbox.path, target: join(sandbox.path, 'supabase/functions/root') },
        { cwd: join(sandbox.path, 'apps/api'), target: join(sandbox.path, 'apps/api/edge/hello') },
    ]);
});

test("supabase/deno-lint fails with Deno's error text when Deno exits without a JSON report", async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/functions/greet/index.ts': 'export {};',
        'supabase/functions/greet/deno.json': '{',
    });

    using deno = await prepareDenoSession(sandbox.path);
    deno.run.mockResolvedValue({
        code: 1,
        stdout: '',
        stderr: 'The project configuration is invalid.',
        end: 'exited',
        duration: 1,
    });
    const error = await captureRejection(runSandboxCheck(sandbox.path, 'supabase/deno-lint'));
    expect(error.message).toBe('deno lint failed (exit 1): The project configuration is invalid.');
});

test('a configured edge entrypoint and import map reach Deno, unless deno.json takes precedence', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/config.toml':
            '[functions.greet]\nentrypoint = "./functions/greet/main.ts"\nimport_map = "./imports.json"\n',
        'supabase/functions/greet/main.ts': 'export {};',
        'supabase/imports.json': '{}',
    });
    using deno = await prepareDenoSession(sandbox.path);
    const { session, run } = deno;
    expect(await runSandboxCheck(session.root, 'supabase/deno-lint')).toStrictEqual([]);
    expect(run.mock.calls.at(-1)?.[0]).toContain(join(sandbox.path, 'supabase/functions/greet'));
    expect(run.mock.calls.at(-1)?.[0]).toContain('--import-map');
    expect(run.mock.calls.at(-1)?.[0]).toContain(join(sandbox.path, 'supabase/imports.json'));
    await writeFile(join(sandbox.path, 'supabase/functions/greet/deno.json'), '{}');
    expect(await runSandboxCheck(session.root, 'supabase/deno-check')).toStrictEqual([]);
    expect(run.mock.calls.at(-1)?.[0]).toContain(join(sandbox.path, 'supabase/functions/greet/main.ts'));
    expect(run.mock.calls.at(-1)?.[0]).toContain('--config');
    expect(run.mock.calls.at(-1)?.[0]).not.toContain('--import-map');
});

test('Deno checks skip a scope with no edge functions', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/config.toml': '',
    });
    using resources = new DisposableStack();
    const session = resources.use(await openSession(sandbox.path));
    resources.use(fakeToolExecutables(['deno']));
    const lint = await runSandboxChecks(session, { only: ['supabase/deno-lint'] });
    expect(lint.report.checks).toStrictEqual([]);
    const typeCheck = await runSandboxChecks(session, { only: ['supabase/deno-check'] });
    expect(typeCheck.report.checks[0]).toMatchObject({
        status: 'skipped',
        note: expect.stringContaining('supabase/functions') as string,
    });
});

test('Deno type errors use their location or the entrypoint', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/functions/greet/index.ts': 'export {};\n',
        'supabase/functions/greet/deno.json': '{}\n',
        'supabase/functions/plain/index.ts': 'export {};\n',
    });
    using resources = new DisposableStack();
    resources.use(fakeToolExecutables(['deno']));
    const location = pathToFileURL(join(sandbox.path, 'supabase/functions/greet/util.ts')).href;
    const entrypoint = join('greet', 'index.ts');
    resources.use(
        fakeCommands().mockImplementation((command) =>
            Promise.resolve({
                code: 1,
                stdout: '',
                stderr:
                    command.at(-1)?.includes(entrypoint) === true
                        ? `\u{1B}[31merror\u{1B}[0m: TS2322 [ERROR]: Type mismatch.\n    at ${location}:4:7\n`
                        : 'error: Module not found "./missing.ts".\n',
                end: 'exited',
                duration: 1,
            }),
        ),
    );
    const findings = await runSandboxCheck(sandbox.path, 'supabase/deno-check');
    expect(findings.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual([
        {
            file: 'supabase/functions/greet/util.ts',
            line: 4,
            rule: 'type-error',
            message: 'error: TS2322 [ERROR]: Type mismatch.',
        },
        {
            file: 'supabase/functions/plain/index.ts',
            line: 1,
            rule: 'type-error',
            message: 'error: Module not found "./missing.ts".',
        },
    ]);
});

test('a deno check that crashes without a diagnostic stops with an error instead of a type error', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/functions/greet/index.ts': 'export {};\n',
    });
    using deno = await prepareDenoSession(sandbox.path);
    deno.run.mockResolvedValue({ code: 134, stdout: '', stderr: 'Deno has panicked.\n', end: 'exited', duration: 1 });
    const error = await captureRejection(runSandboxCheck(sandbox.path, 'supabase/deno-check'));
    expect(error).toMatchObject({ status: 'error', message: 'deno failed (exit 134): Deno has panicked.' });
});

test('a deno check that panics with exit 1 stops with an error instead of a type error', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/functions/greet/index.ts': 'export {};\n',
    });
    using deno = await prepareDenoSession(sandbox.path);
    deno.run.mockResolvedValue({ code: 1, stdout: '', stderr: DENO_PANIC_OUTPUT, end: 'exited', duration: 1 });
    const error = await captureRejection(runSandboxCheck(sandbox.path, 'supabase/deno-check'));
    expect(error).toMatchObject({
        status: 'error',
        message: expect.stringMatching(/^deno failed \(exit 1\): /u) as string,
    });
});

test('a deno lint error entry becomes a syntax finding at its repository path', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/functions/greet/index.ts': 'export {};\n',
    });
    using deno = await prepareDenoSession(sandbox.path);
    const entry = join(sandbox.path, 'supabase/functions/greet/index.ts');
    deno.run.mockResolvedValue({
        code: 1,
        stdout: JSON.stringify({ diagnostics: [], errors: [{ file_path: entry, message: 'Unexpected token.' }] }),
        stderr: '',
        end: 'exited',
        duration: 1,
    });
    const findings = await runSandboxCheck(sandbox.path, 'supabase/deno-lint');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: 'supabase/functions/greet/index.ts', line: 1, rule: 'syntax' },
    ]);
});

test('a commit of an edge function written in TSX alone runs supabase/deno-lint', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/functions/greet/index.tsx': 'export {};\n',
    });
    using deno = await prepareDenoSession(sandbox.path);
    const reportSession = deno.session;
    const { report } = await runSandboxChecks(reportSession, {
        stage: 'commit',
        only: ['supabase/deno-lint'],
        verbose: true,
        selection: { content: 'index', paths: ['supabase/functions/greet/index.tsx'] },
    });
    expect(report.checks.map(({ status }) => status)).toStrictEqual(['passed']);
});
