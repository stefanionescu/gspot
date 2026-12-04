import { test, expect } from 'bun:test';
import { testdir, createFileTree } from 'testdirs';
import { compareText } from '#cli/system/text/order.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { buildEslint, listLintMessages, listLintFindings } from '#tests/setup/eslint/lint.ts';

import {
    TRPC_FILES,
    TRPC_TYPES,
    TRPC_IMPORTS,
    TRPC_MODULES,
    TRPC_FAILURES,
    TRPC_SERVER_MESSAGE,
} from '#tests/config/configurations/language/javascript/boundaries.ts';

test('a file outside tRPC server_files may not import a server value and is told to import only types, and type-only imports pass', async () => {
    await using sandbox = await testdir();
    const settings = buildSandboxSettings(['trpc', 'typescript'], {
        level: 'all',
        tables: `${TRPC_MODULES}
[[scope]]
path = "app"
[[scope]]
path = "app/child"
[[scope]]
path = "flat"
`,
    });
    const files = {
        ...TRPC_FILES,
        'gspot.toml': settings,
        ...Object.fromEntries(
            TRPC_IMPORTS.map(({ source }, index) => [`form${String(index)}.ts`, `// Router boundary\n${source}\n`]),
        ),
    };
    await createFileTree(sandbox.path, files);
    const eslint = await buildEslint(sandbox.path);
    const paths = [
        'public.ts',
        'form-value.js',
        'flat/client.ts',
        'comment.ts',
        'app/api/trpc/route.ts',
        'client/blocked.ts',
        'client/check.test.ts',
        'client/storage.test.ts',
        'app/client.ts',
        'app/child/client.ts',
        ...TRPC_IMPORTS.map((_, index) => `form${String(index)}.ts`),
    ];
    const expected = new Map([
        ...Object.entries(TRPC_FAILURES),
        ...TRPC_IMPORTS.map(({ line }, index): [string, number] => [`form${String(index)}.ts`, line]),
    ]);
    expect(await listLintFindings(eslint, sandbox.path, paths, ['boundaries/dependencies'])).toStrictEqual(
        [...expected]
            .map(([file, line]) => ({ file, rule: 'boundaries/dependencies', line }))
            .toSorted((left, right) => compareText(left.file, right.file) || left.line - right.line),
    );
    expect(await listLintMessages(eslint, 'form-value.js', 'boundaries/dependencies')).toStrictEqual([
        TRPC_SERVER_MESSAGE,
    ]);
    for (const index of TRPC_IMPORTS.keys()) {
        const file = `form${String(index)}.ts`;
        await createFileTree(sandbox.path, { [file]: TRPC_TYPES });
        expect(await listLintFindings(eslint, sandbox.path, [file], ['boundaries/dependencies'])).toStrictEqual([]);
    }
});
