import { join } from 'node:path';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { openRunCache } from '#cli/system/cache.ts';
import { openSession } from '#cli/engine/session.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getBuiltInCheck, runSandboxCheck, planSandboxCheck } from '#tests/setup/cli/checks.ts';

import {
    DOC_TASK_FILES,
    DOC_TASK_FINDINGS,
    MISE_TASK_SOURCES,
    MISSING_PATH_CASES,
    RELATIVE_PATH_FILES,
    DOC_FENCE_PATH_CASES,
    MALFORMED_TASK_FILES,
    COVERAGE_CHECK_TABLES,
    EXTERNAL_COMMAND_GUIDE,
    NESTED_GITIGNORE_FILES,
} from '#tests/config/configurations/general/docs.ts';

const DOCS_SETTINGS = buildSandboxSettings(['docs'], { level: 'all' });
const DOC_TASK_SCOPES = ['app', 'app/nested', 'app/empty', 'sibling'].map((path) => ({
    path,
    configurations: [],
}));

test.each(MISSING_PATH_CASES)('missing-paths: $name', async ({ files, paths, findings }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': DOCS_SETTINGS, ...files });
    const found = await runSandboxCheck(
        sandbox.path,
        'docs/missing-paths',
        paths === undefined ? {} : { paths: [...paths] },
    );
    expect(found).toMatchObject(
        findings.map(({ file, line, path }) => ({
            file,
            line,
            rule: 'missing-path',
            message: expect.stringContaining(path) as string,
        })),
    );
});

test('missing-paths: a path that a deeper .gitignore puts back is reported, as Git keeps it', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': DOCS_SETTINGS, ...NESTED_GITIGNORE_FILES });
    const found = await runSandboxCheck(sandbox.path, 'docs/missing-paths');
    expect(found.map(({ file, message }) => [file, message])).toStrictEqual([
        ['app/(marketing)/guide.md', expect.stringContaining('./page.ts') as string],
    ]);
});

test('missing-paths: command check names count as present; unknown ones are reported', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs'], {
            level: 'all',
            tables: COVERAGE_CHECK_TABLES,
        }),
        'a.md': 'Run `tests/coverage` and `tests/missing`.\n',
        'tests/example.ts': '',
    });
    const findings = await runSandboxCheck(sandbox.path, 'docs/missing-paths', { paths: ['a.md'] });
    expect(findings.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual([
        { file: 'a.md', line: 1, rule: 'missing-path', message: expect.stringContaining('tests/missing') as string },
    ]);
});

test.each([...MISE_TASK_SOURCES])(
    'missing-paths: $name count, and an unknown task is reported',
    async ({ tasks, files }) => {
        const named = [...tasks, 'absent'].map((task) => `\`mise run ${task}\``).join(', ');
        await using sandbox = await createGitSandbox({
            'gspot.toml': DOCS_SETTINGS,
            'a.md': `Run ${named}.\n`,
            ...files,
        });
        const found = await runSandboxCheck(sandbox.path, 'docs/missing-paths', { paths: ['a.md'] });
        expect(found.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual([
            {
                file: 'a.md',
                line: 1,
                rule: 'missing-task',
                message: expect.stringContaining('mise run absent') as string,
            },
        ]);
    },
);

test('missing-paths: clone host names are skipped while missing repository paths are reported', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': DOCS_SETTINGS,
        'README.md': 'Clone github.com/example/demo.git and read docs/guide.md.\n',
    });
    const found = await runSandboxCheck(sandbox.path, 'docs/missing-paths');
    expect(found.map(({ message }) => message)).toStrictEqual([expect.stringContaining('docs/guide.md') as string]);
});

test('missing-paths: paths relative to the document are found, and missing ones nearby are still reported', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': DOCS_SETTINGS, ...RELATIVE_PATH_FILES });
    const found = await runSandboxCheck(sandbox.path, 'docs/missing-paths', { paths: ['docs/guide.md'] });
    expect(found.map(({ line, message }) => [line, message])).toStrictEqual([
        [2, expect.stringContaining('./examples/gone.ts') as string],
        [2, expect.stringContaining('../src/gone.ts') as string],
        [3, expect.stringContaining('./src/here.ts') as string],
        [3, expect.stringContaining('./missing/') as string],
    ]);
});

test.each([...MALFORMED_TASK_FILES])(
    'missing-paths: a malformed $path is a read error, not a missing task',
    async ({ path, text, files }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['docs'], { level: 'all', scopes: [] }),
            ...files,
        });

        using session = await openSession(sandbox.path);
        await writeFile(join(sandbox.path, path), text);
        const root = realpathSync(sandbox.path);
        session.cache = openRunCache(root);
        const planned = planSandboxCheck(session, 'docs/missing-paths', { paths: ['a.md'] });
        const failure = await captureRejection(getBuiltInCheck('docs/missing-paths')(session, planned));
        expect(failure).toMatchObject({ name: 'GspotError', code: 'parse' });
        expect(failure.message).toContain(path);
    },
);

test('missing-paths: documented tasks are checked against their task tool and the nearest scope that defines them', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { level: 'basic', scopes: DOC_TASK_SCOPES }),
        ...DOC_TASK_FILES,
    });
    const found = await runSandboxCheck(sandbox.path, 'docs/missing-paths');
    expect(found.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual(
        DOC_TASK_FINDINGS.map(({ command, ...finding }) => ({
            ...finding,
            rule: 'missing-task',
            message: expect.stringContaining(command) as string,
        })),
    );
});

test('missing-paths: a document in a child scope does not read unrelated or shadowed package scripts', async () => {
    const document = 'app/nested/guide.md';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes: DOC_TASK_SCOPES }),
        ...Object.fromEntries(
            Object.entries(DOC_TASK_FILES).filter(([path]) => !path.endsWith('.md') || path === document),
        ),
    });

    using session = await openSession(sandbox.path);
    await createFileTree(sandbox.path, { 'package.json': '{broken', 'sibling/package.json': '{broken' });
    const root = realpathSync(sandbox.path);
    session.cache = openRunCache(root);

    expect(
        await getBuiltInCheck('docs/missing-paths')(session, planSandboxCheck(session, 'docs/missing-paths')),
    ).toStrictEqual([]);
});

test.each([...DOC_FENCE_PATH_CASES])(
    'missing-paths: a $language fence with the info "$info" reports example paths: $reported',
    async ({ info, language, reported }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': DOCS_SETTINGS,
            'guide.md': `> ~~~${language} ${info}\n> cat src/example.ts\n> ~~~\n\nSee src/missing.ts.\n`,
        });
        const pathFindings = await runSandboxCheck(sandbox.path, 'docs/missing-paths', { paths: ['guide.md'] });
        expect(pathFindings.map(({ line, message }) => [line, message])).toStrictEqual([
            ...(reported ? [[2, expect.stringContaining('src/example.ts') as string]] : []),
            [5, expect.stringContaining('src/missing.ts') as string],
        ]);
    },
);

test('missing-paths: a generator output named by a setting counts as present before it is generated', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs', 'openapi'], {
            level: 'all',
            tables: '[openapi]\ndocument = "generated/openapi.json"\ngenerate_command = ["bun", "generate.ts"]\n',
        }),
        'README.md': 'Read `generated/openapi.json` and `generated/missing.d.ts`.\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'docs/missing-paths', { paths: ['README.md'] })).toStrictEqual([
        expect.objectContaining({
            file: 'README.md',
            line: 1,
            rule: 'missing-path',
            message: expect.stringContaining('generated/missing.d.ts') as string,
        }),
    ]);
});

test('missing-paths: a generator output of a configuration in a child scope counts as present', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs'], {
            level: 'all',
            scopes: [{ path: 'apps/api', configurations: ['supabase'] }],
            tables: '[scope.supabase]\ntypes_file = "src/types/database.ts"\n',
        }),
        'apps/api/README.md': 'Run the generator to write `src/types/database.ts`.\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'docs/missing-paths', { paths: ['apps/api/README.md'] });
    expect(findings).toStrictEqual([]);
});

test.each(['CHANGELOG.md', 'docs/HISTORY.md'])(
    'missing-paths leaves %s out, because it names files that are gone',
    async (path) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': DOCS_SETTINGS,
            [path]: '# Notes\n\nThis release removed `src/gone.ts`.\n',
        });
        expect(await runSandboxCheck(sandbox.path, 'docs/missing-paths')).toStrictEqual([]);
    },
);

test('missing-paths: a stale path in a Markdown file with an upper-case extension is reported', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': DOCS_SETTINGS,
        'NOTES.MD': 'See `src/gone.ts`.\n',
        'src/here.ts': '',
    });
    const found = await runSandboxCheck(sandbox.path, 'docs/missing-paths');
    expect(found.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: 'NOTES.MD', line: 1, rule: 'missing-path' },
    ]);
});

test('command fences resolve local files at the repository root and skip external repositories, remote endpoints and media types', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': DOCS_SETTINGS,
        'docs/guide.md': EXTERNAL_COMMAND_GUIDE,
        'src/here.ts': '',
    });
    const findings = await runSandboxCheck(sandbox.path, 'docs/missing-paths');
    expect(findings.map(({ line, rule, message }) => ({ line, rule, message }))).toStrictEqual([
        { line: 7, rule: 'missing-path', message: expect.stringContaining('./src/missing.ts') as string },
        { line: 10, rule: 'missing-path', message: expect.stringContaining('src/absent.ts') as string },
        { line: 11, rule: 'missing-path', message: expect.stringContaining('../src/missing.ts') as string },
    ]);
});

test('Bun runs declared workspace bins before installation and still reports unknown commands', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': DOCS_SETTINGS,
        'package.json': '{"private":true,"workspaces":["packages/*"]}\n',
        'packages/cli/package.json': '{"name":"@example/cli","bin":{"gspot":"bin/gspot.js"}}\n',
        'packages/single/package.json': '{"name":"@example/single","bin":"bin/single.js"}\n',
        'README.md': 'Run `bun run --no-install gspot init`, `bun run single`, and `bun run --no-install absent`.\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'docs/missing-paths');
    expect(findings.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual([
        {
            file: 'README.md',
            line: 1,
            rule: 'missing-task',
            message: expect.stringContaining('bun run --no-install absent') as string,
        },
    ]);
});
