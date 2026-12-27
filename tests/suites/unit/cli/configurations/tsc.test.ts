import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { existsSync, readFileSync } from 'node:fs';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { fakeNpmTool } from '#tests/setup/cli/tools.ts';
import { tsconfigSchema } from '#tests/schemas/setup.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { listFindingRows } from '#tests/setup/cli/commands.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { stat, chmod, readFile, writeFile } from 'node:fs/promises';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { writeScopeTsconfig } from '#cli/configurations/tsc/scope-tsconfig.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { REFERENCE_BUILD_RESULTS } from '#tests/config/configurations/language/typescript.ts';
import { linkTypescript, linkInstalledModules } from '#tests/setup/sandboxes/node-modules.ts';

test('a project with its own tsconfig.json keeps its own compiler options', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript'], { level: 'all' }),
        'package.json': '{"private":true,"type":"module"}\n',
        'tsconfig.json': '{"compilerOptions":{"strict":false,"types":[]},"include":["*.ts"]}',
        'source.ts': 'export function echo(value) { return value; }\n',
    });
    await linkInstalledModules(join(sandbox.path, 'node_modules'));
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const result = await runSandboxChecks(sandbox.path, { only: ['typescript/tsc'] });
    expect(result.report.checks.map(({ status, findings }) => ({ status, findings }))).toStrictEqual([
        { status: 'passed', findings: [] },
    ]);
});

test('projects without tsconfig.json get required options and framework options only in their scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript'], {
            level: 'all',
            scopes: [{ path: 'service', configurations: ['nestjs'] }],
        }),
        'source.ts': 'export const port = 8080;\n',
        'service/source.ts': 'export const port = 3000;\n',
    });
    const session = await openSession(sandbox.path);
    const options = await Promise.all(
        session.scopes.map(async (scope) => {
            const text = await readFile(
                writeScopeTsconfig(session, scope, join(sandbox.path, GSPOT_FOLDER), undefined),
                'utf8',
            );
            const { compilerOptions } = JSON.parse(text) as { compilerOptions: Record<string, unknown> };
            const { strict, experimentalDecorators, emitDecoratorMetadata } = compilerOptions;
            return { scope: scope.path, strict, experimentalDecorators, emitDecoratorMetadata };
        }),
    );
    expect(options).toStrictEqual([
        { scope: '', strict: true, experimentalDecorators: undefined, emitDecoratorMetadata: undefined },
        { scope: 'service', strict: true, experimentalDecorators: true, emitDecoratorMetadata: true },
    ]);
});

test('a tsconfig rule that a scope ignores is left out of its tsconfig', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript'], {
            level: 'all',
            tables: '[[ignore]]\ncheck = "typescript/tsconfig"\nrule = "noImplicitReturns"\nreason = "The handlers fall through on purpose."\n',
        }),
        'source.ts': 'export const port = 8080;\n',
    });
    const session = await openSession(sandbox.path);
    const [scope] = session.scopes;
    const text = await readFile(
        writeScopeTsconfig(session, scope!, join(sandbox.path, GSPOT_FOLDER), undefined),
        'utf8',
    );
    const { compilerOptions } = JSON.parse(text) as { compilerOptions: Record<string, unknown> };
    expect(compilerOptions).toMatchObject({ noPropertyAccessFromIndexSignature: true });
    expect(compilerOptions).not.toHaveProperty('noImplicitReturns');
});

test('a solution builds referenced projects in a copy and leaves each scope its own findings', async () => {
    const baseConfig =
        '{"compilerOptions":{"composite":true,"strict":true,"target":"ES2022","module":"NodeNext","moduleResolution":"NodeNext","types":[],"baseUrl":"..","paths":{"@lib/*":["lib/*.d.ts"]}}}';
    const mainSource = 'import type { Value } from "@lib/value"; export const port: Value = "wrong";\n';
    await using sandbox = await createGitSandbox({
        '.gitignore': 'node_modules/\n.venv/\n.gspot/\n',
        'package.json': '{"private":true,"type":"module"}\n',
        'config/base.json': baseConfig,
        'app/src/main.ts': mainSource,
        'lib/value.d.ts': 'export type Value = number;\n',
        'neighbor/tsconfig.json': '{"compilerOptions":{"strict":true,"types":[]},"include":["*.ts"]}',
        'neighbor/source.ts':
            'export function read(value: string | null) { if (value === null) return value.length; return 0; }\n',
        'neighbor/node_modules/unrelated/package.json': '{"name":"unrelated","version":"1.0.0"}',
        'neighbor/.venv/pyvenv.cfg': 'home = unrelated\n',
        'gspot.toml': buildSandboxSettings(['typescript'], {
            level: 'all',
            scopes: [
                { path: 'app', configurations: ['typescript'] },
                { path: 'neighbor', configurations: ['typescript'] },
            ],
        }),
    });
    const authored = JSON.stringify({ extends: join(sandbox.path, 'config/base.json'), include: ['src/**/*.ts'] });
    await createFileTree(sandbox.path, {
        'tsconfig.json': JSON.stringify({ files: [], references: [{ path: join(sandbox.path, 'app') }] }),
        'app/tsconfig.json': authored,
    });
    await chmod(join(sandbox.path, 'app/tsconfig.json'), 0o640);
    const { mode } = await stat(join(sandbox.path, 'app/tsconfig.json'));
    await linkInstalledModules(join(sandbox.path, 'node_modules'));
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const failed = await runSandboxChecks(sandbox.path, { only: ['typescript/tsc'] });
    expect(
        failed.report.checks.map(({ scope, status, findings }) => ({
            scope,
            status,
            findings: findings.map(({ file, rule }) => ({ file, rule })),
        })),
    ).toStrictEqual([...REFERENCE_BUILD_RESULTS]);
    expect(existsSync(join(sandbox.path, 'app/src/main.js'))).toBe(false);
    expect(existsSync(join(sandbox.path, 'app/tsconfig.tsbuildinfo'))).toBe(false);
    expect(await readFile(join(sandbox.path, 'app/tsconfig.json'), 'utf8')).toBe(authored);
    const attributes = await stat(join(sandbox.path, 'app/tsconfig.json'));
    expect(attributes.mode).toBe(mode);
    expect(await readFile(join(sandbox.path, 'config/base.json'), 'utf8')).toBe(baseConfig);
    await writeFile(join(sandbox.path, 'app/src/main.ts'), mainSource.replace('"wrong"', '8080'));
    const remaining = await runSandboxChecks(sandbox.path, { only: ['typescript/tsc'] });
    expect(
        remaining.report.checks.flatMap(({ findings }) => findings).map(({ file, rule }) => ({ file, rule })),
    ).toStrictEqual([{ file: 'neighbor/source.ts', rule: 'TS18047' }]);
});

test('a scope with a declaration file outside the parent tsconfig checks the parent project', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [
                { path: 'packages/a', configurations: ['typescript'] },
                { path: 'packages/b', configurations: ['typescript'] },
            ],
        }),
        'tsconfig.json': '{"compilerOptions":{"strict":true,"types":[]},"include":["packages/*/src"]}',
        'packages/a/env.d.ts': 'declare const release: string;\n',
        'packages/a/src/name.ts': 'export const name = "a";\n',
        'packages/b/src/count.ts': 'export const count: number = "b";\n',
    });
    await linkTypescript(join(sandbox.path, 'node_modules'));
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const { report } = await runSandboxChecks(sandbox.path, { only: ['typescript/tsc'] });
    expect(report.checks).toMatchObject([
        { scope: 'packages/a', status: 'failed' },
        { scope: 'packages/b', status: 'skipped', cause: 'replaced' },
    ]);
    expect(listFindingRows(report)).toStrictEqual([{ file: 'packages/b/src/count.ts', line: 1, rule: 'TS2322' }]);
});

test('vue-tsc reads its project from the TypeScript files of its scope, not from its components', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes: [{ path: 'web', configurations: ['typescript', 'vue'] }] }),
        'tsconfig.json': JSON.stringify({ include: ['scripts'] }),
        'web/src/main.ts': 'export const name = "web";\n',
        'web/src/App.vue': '<template><p>App</p></template>\n',
    });
    await fakeNpmTool(sandbox.path, 'vue-tsc');
    const extended: unknown[] = [];
    using _run = fakeCommands().mockImplementation((commandArguments) => {
        const path = commandArguments[commandArguments.indexOf('-p') + 1] ?? '';
        const text = readFileSync(path, 'utf8');
        extended.push(tsconfigSchema.parse(JSON.parse(text)).extends ?? null);
        return Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
    });
    expect(await runSandboxCheck(sandbox.path, 'vue/vue-tsc', { scope: 'web' })).toStrictEqual([]);
    expect(extended).toStrictEqual([null]);
});

test('typescript/tsc notes that a missing module is a package of this repository', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript']),
        '.gitignore': 'node_modules/\n',
        'package.json': '{"name":"root","private":true,"workspaces":["packages/*"]}',
        'tsconfig.json': '{"compilerOptions":{"strict":true,"module":"esnext","moduleResolution":"bundler"}}',
        'packages/shared/package.json': '{"name":"@example/shared","exports":"./dist/index.js"}',
        'entry.ts': 'import { value } from "@example/shared/values";\n\nexport const copy: number = value;\n',
    });
    await linkTypescript(join(sandbox.path, 'node_modules'));
    commitAll(sandbox.path);
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const result = await runSandboxChecks(sandbox.path, { only: ['typescript/tsc'] });
    expect(result.report.checks.map(({ status, note }) => ({ status, note }))).toStrictEqual([
        { status: 'failed', note: expect.stringContaining('@example/shared') as string },
    ]);
    expect(listFindingRows(result.report)).toStrictEqual([{ file: 'entry.ts', line: 1, rule: 'TS2307' }]);
});

test('typescript/tsc excludes type roots inherited from folders above the repository', async () => {
    await using sandbox = await createGitSandbox({
        'node_modules/@types/ancestor/index.d.ts': 'declare const outside: string;\n',
        'project/gspot.toml': buildSandboxSettings(['typescript']),
        'project/source.ts': 'export const value = outside;\n',
    });
    const root = join(sandbox.path, 'project');
    await linkTypescript(join(root, 'node_modules'));
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFileSystem(root));
    const findings = await runSandboxCheck(root, 'typescript/tsc');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([{ file: 'source.ts', rule: 'TS2304' }]);
});
