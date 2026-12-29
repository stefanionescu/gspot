import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { buildJsonSchema } from '#cli/settings/reference.ts';
import { parseRunResult } from '#tests/setup/cli/commands.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';

const installedSandbox = createSharedSandbox({
    configurations: ['toml'],
    files: { 'settings/clean.toml': 'a = 1\n' },
});

test('toml/taplo reports a TOML file outside the taplo layout and passes after the fix', async () => {
    await assertCheckSample(
        installedSandbox(),
        {
            check: 'toml/taplo',
            files: { 'settings/layout.toml': 'a    =     1\nb=2\n' },
            expected: { file: 'settings/layout.toml' },
            corrected: { files: { 'settings/layout.toml': 'a = 1\nb = 2\n' } },
        },
        runCheckOnChanges,
    );
});

test('Taplo never downloads a schema named in a #:schema comment', async () => {
    const { root, run } = installedSandbox();
    let requests = 0;
    using server = Bun.serve({
        hostname: '127.0.0.1',
        port: 0,

        fetch: () => {
            requests++;
            return Response.json({ type: 'object', required: ['missing'] });
        },
    });
    const directive = `#:schema ${server.url.href}schema.json\n`;
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: { 'settings/schema.toml': `${directive}value =\n` },
    });
    const commandArguments = ['check', 'settings/schema.toml', '--only', 'toml/taplo', '--json'];
    const failed = await run(root, commandArguments);
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(parseRunResult(failed).report.checks).toMatchObject([
        { check: 'toml/taplo', status: 'failed', findings: [{ file: 'settings/schema.toml', line: 2 }] },
    ]);
    await writeFile(join(root, 'settings/schema.toml'), `${directive}value = 1\n`);
    const corrected = await run(root, commandArguments);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    const correctedChecks = parseRunResult(corrected).report.checks;
    expect(correctedChecks).toMatchObject([{ check: 'toml/taplo', status: 'passed', findings: [] }]);
    expect(requests).toBe(0);
});

test('Taplo validates test file patterns and tool rule options against the local settings schema', async () => {
    const { root } = installedSandbox();
    const text = `configurations = ["javascript", "postgres"]
test_files = ["**/*.spec.ts"]
[postgres]
jobs_last = true
test_runs = [{ name = "first", setup = ["init.pgsql"] }]
[tools.eslint.rules]
curly = ["all"]
[[scope]]
path = "app"
[scope.postgres]
jobs_last = false
test_runs = [{ name = "first", setup = [], files = ["tests/*.sql"] }]
`;
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: { 'editor.schema.json': JSON.stringify(buildJsonSchema()), 'editor-settings.toml': text },
    });
    const command = [
        'taplo',
        'lint',
        '--no-auto-config',
        '--schema',
        pathToFileURL(join(root, 'editor.schema.json')).href,
        'editor-settings.toml',
    ];
    const valid = await spawnCommand(command, { cwd: root });
    expect(valid.code, valid.stdout + valid.stderr).toBe(0);
    await writeFile(join(root, 'editor-settings.toml'), text.replace('["**/*.spec.ts"]', '42'));
    const invalid = await spawnCommand(command, { cwd: root });
    expect(invalid.code, invalid.stdout + invalid.stderr).toBe(1);
    expect(invalid.stderr).toContain('test_files');
    await writeFile(join(root, 'editor-settings.toml'), text.replace('setup = []', 'setup = [], stray = true'));
    const unknown = await spawnCommand(command, { cwd: root });
    expect(unknown.code, unknown.stdout + unknown.stderr).toBe(1);
    expect(unknown.stderr).toContain('stray');
});
