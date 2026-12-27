import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { parseSettings } from '#cli/settings/parse.ts';
import type { TomlTable } from '#cli/types/settings.ts';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { getTable, selectFormat } from '#cli/settings/tables.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { PRETTIER_FORMAT_OPTIONS } from '#tests/config/generation/setup.ts';

test('init keeps the format overrides of a scope', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true,"workspaces":["app"]}',
        'app/package.json': '{"private":true}',
        'app/.editorconfig': '[*.md]\nindent_size = 4\n',
        'app/README.md': '# Example\n',
        'source.js': 'export const value = 1;\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings['scope']).toMatchObject([
        { path: 'app', format: { override: [{ paths: ['**/*.md'], indent_width: 4 }] } },
    ]);
});

test('init turns Prettier overrides into format overrides', async () => {
    await using sandbox = await createGitSandbox({
        '.prettierrc.json': JSON.stringify({
            tabWidth: 4,
            printWidth: 120,
            overrides: [{ files: ['*.ts', 'src/**/*.css'], options: { tabWidth: 2, printWidth: 100 } }],
        }),
        'package.json': '{"private":true,"devDependencies":{"prettier":"3.8.1"}}',
        'source.ts': 'export {};\n',
        'src/style.css': 'a {}\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings['format']).toMatchObject(PRETTIER_FORMAT_OPTIONS);
});

test('init keeps the EditorConfig overrides beside the overrides of a Prettier config', async () => {
    await using sandbox = await createGitSandbox({
        '.editorconfig': '[*.md]\nmax_line_length = 100\n',
        '.prettierrc': '{"overrides":[{"files":"*.md","options":{"proseWrap":"always"}}]}\n',
        'README.md': '# Example\n',
        'source.js': 'export const value = 1;\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect((settings['format'] as TomlTable)['override']).toStrictEqual([
        { paths: ['**/*.md'], print_width: 100 },
        { paths: ['**/*.md'], prose_wrap: 'always' },
    ]);
});

test('init carries the Ruff line length, indent, and quotes into the Python override', async () => {
    await using sandbox = await createGitSandbox({
        'pyproject.toml':
            '[project]\nname = "app"\n\n[tool.ruff]\nline-length = 100\nindent-width = 3\n\n[tool.ruff.format]\nquote-style = "single"\nindent-style = "tab"\n',
        'main.py': 'value = 1\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings).toHaveProperty('format.override', [
        {
            paths: ['**/*.py'],
            indent_style: 'tab',
            indent_width: 3,
            print_width: 100,
            quotes: 'single',
        },
    ]);
});

test('init carries no Ruff format from a pyproject.toml that is not UTF-8', async () => {
    await using sandbox = await createGitSandbox({
        'pyproject.toml': Buffer.from('[tool.ruff]\nline-length = 100 # \u{E9}\n', 'latin1'),
        'main.py': 'value = 1\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings).toHaveProperty('format.override', [{ paths: ['**/*.py'], indent_width: 4, print_width: 88 }]);
});

test('init gives the code of each formatter without a style config its own override', async () => {
    await using sandbox = await createGitSandbox({
        'main.py': 'value = 1\n',
        'App.swift': 'let value = 1\n',
        'schema.sql': 'select 1;\n',
        'query.pgsql': 'SELECT 1;\n',
        'query.psql': 'SELECT 2;\n',
        'source.ts': 'export {};\n',
    });
    const { settingsText, settings } = await planSandboxInit(sandbox.path);
    using session = await openSession(sandbox.path, { settings: parseSettings(settingsText, sandbox.path) });
    const format = getTable(session.scopes[0]!.settings, 'format');
    expect(settings).toHaveProperty('format.override', [
        { paths: ['**/*.sql', '**/*.pgsql', '**/*.psql'], indent_width: 4, print_width: 120 },
        { paths: ['**/*.py'], indent_width: 4, print_width: 88 },
        { paths: ['**/*.swift'], indent_width: 4, print_width: 120 },
    ]);
    const files = ['schema.sql', 'query.pgsql', 'query.psql', 'main.py', 'App.swift', 'source.ts'];
    expect(
        files.map((name) => {
            const selected = selectFormat(format, [name], '');
            return [selected.print_width, selected.indent_width];
        }),
    ).toStrictEqual([
        [120, 4],
        [120, 4],
        [120, 4],
        [88, 4],
        [120, 4],
        [80, 2],
    ]);
    expect(buildGeneratedFiles(session).files.find(({ path }) => path.endsWith('sqlfluff.cfg'))?.content).toContain(
        'max_line_length = 120\n',
    );
});

test.each([
    { name: 'SQL', file: 'q.sql', width: 120 },
    { name: 'PGSQL', file: 'q.pgsql', width: 120 },
    { name: 'PSQL', file: 'q.psql', width: 120 },
    { name: 'root EditorConfig', editor: '[*]\nmax_line_length = 140\n', width: 140 },
    { name: 'backend width', editor: '[*]\nmax_line_length = 160\n', width: 160 },
    { name: 'SQL EditorConfig', editor: '[*.sql]\nmax_line_length = 100\n', width: 100 },
    { name: 'both', editor: '[*]\nmax_line_length = 140\n[*.sql]\nmax_line_length = 95\n', width: 95 },
    { name: 'general Prettier', prettier: '{"printWidth":99}', width: 120 },
    { name: 'SQL Prettier', prettier: '{"overrides":[{"files":"*.sql","options":{"printWidth":105}}]}', width: 105 },
])('init resolves $name in the SQLFluff file', async (sample) => {
    const file = 'file' in sample ? sample.file : 'q.sql';
    await using sandbox = await createGitSandbox({
        [file]: 'SELECT 1;\n',
        ...('editor' in sample && { '.editorconfig': sample.editor }),
        ...('prettier' in sample && { '.prettierrc': sample.prettier }),
    });
    const { settingsText } = await planSandboxInit(sandbox.path);
    using session = await openSession(sandbox.path, { settings: parseSettings(settingsText, sandbox.path) });
    const generated = buildGeneratedFiles(session).files.find(({ path }) => path.endsWith('sqlfluff.cfg'));
    expect(generated?.content).toContain(`max_line_length = ${String(sample.width)}\n`);
});

test('init refuses incompatible SQL widths before writing a shared SQLFluff file', async () => {
    await using sandbox = await createGitSandbox({
        'q.sql': 'SELECT 1;\n',
        'q.pgsql': 'SELECT 2;\n',
        '.editorconfig': '[*.sql]\nmax_line_length = 100\n[*.pgsql]\nmax_line_length = 110\n',
    });
    const error = await captureRejection(planSandboxInit(sandbox.path));
    expect(error.message).toMatch(/print_width.*100.*110|print_width.*110.*100/u);
});

test('init names only the script extension that the repository tracks, because gspot/unmatched-paths reports the other', async () => {
    await using sandbox = await createGitSandbox({
        'run.sh': 'main() {\n    echo ready\n}\n',
        'source.ts': 'export {};\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings).toHaveProperty('format.override', [{ paths: ['**/*.sh'], indent_width: 4 }]);
});

test.each([
    { indent: ' '.repeat(4), written: { indent_width: 4 } },
    { indent: '\t', written: { indent_style: 'tab' } },
])('init records the indent of the scripts when it differs: $written', async ({ indent, written }) => {
    await using sandbox = await createGitSandbox({
        'run.sh': `main() {\n${indent}if true; then\n${indent}${indent}echo ready\n${indent}fi\n}\n`,
        'tools/build.bash': `for name in a b; do\n${indent}echo "$name"\ndone\n`,
        hook: '#!/bin/sh\nif true; then\n  echo ready\nfi\n',
        'source.ts': 'export {};\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings).toHaveProperty('format.override', [{ paths: ['**/*.sh', '**/*.bash'], ...written }]);
});

test('init keeps the house style for a repository without code', async () => {
    await using sandbox = await createGitSandbox({ 'README.md': '# Project\n', '.gitignore': 'dist/\n' });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings).not.toHaveProperty('format');
});

test('SQLFluff keeps the different widths of SQL files in separate scopes', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true,"workspaces":["app"]}',
        'app/package.json': '{"private":true}',
        'app/.editorconfig': '[*.sql]\nmax_line_length = 95\n',
        'app/q.sql': 'SELECT 1;\n',
        'q.sql': 'SELECT 2;\n',
    });
    const { settingsText } = await planSandboxInit(sandbox.path);
    using session = await openSession(sandbox.path, { settings: parseSettings(settingsText, sandbox.path) });
    const configs = buildGeneratedFiles(session).files.filter(({ path }) => path.endsWith('sqlfluff.cfg'));
    const widths = Object.fromEntries(
        configs.map(({ path, content }) => [path, content.match(/max_line_length = (\d+)/u)?.[1]]),
    );
    expect(widths).toStrictEqual({
        '.gspot/configurations/sql/sqlfluff.cfg': '120',
        '.gspot/configurations/sql/scopes/app/sqlfluff.cfg': '95',
    });
});
