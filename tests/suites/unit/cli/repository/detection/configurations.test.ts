import { join } from 'node:path';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import type { RunCache } from '#cli/types/system.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { listAlwaysSelected } from '#cli/manifests/select.ts';
import { buildConfiguration } from '#tests/setup/cli/manifests.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { EVERY_REPOSITORY_EVIDENCE } from '#cli/config/repository/files.ts';
import { readRepository, listRepositoryFiles } from '#cli/repository/read.ts';
import { PYTHON_DEPENDENCY_CASES } from '#tests/config/repository/projects.ts';
import { detectConditions, detectConfigurations } from '#cli/repository/detection/configurations.ts';

import {
    MKDOCS_CASES,
    TRACKED_SOURCE,
    PRISMA_SCHEMA_CASES,
    RUNTIME_DETECTION_CASES,
} from '#tests/config/repository/files.ts';

/**
Map the name of each configuration that the scope detects to its evidence.
*/
async function detectSandboxConfigurations(root: string, scopePath = ''): Promise<Record<string, string>> {
    const cache: RunCache = { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const listing = await listRepositoryFiles(cache);
    const repository = await readRepository(cache, listing, { generatedPaths: [], scopes: [] });
    return Object.fromEntries(
        detectConfigurations(repository, scopePath).map(({ configuration, evidence }) => [
            configuration.name,
            evidence,
        ]),
    );
}

test('detection proposes a language from an extension and the always-selected configurations', () => {
    const plans = detectConfigurations({
        root: process.cwd(),
        files: [{ path: 'a.sh', ...TRACKED_SOURCE }],
        dependencyFiles: [],
    });
    const names = new Set(plans.map(({ configuration }) => configuration.name));
    const evidence = plans.map(({ configuration, ...found }) => ({ ...found, name: configuration.name }));
    expect(evidence).toContainEqual({ name: 'bash', evidence: '1 .sh file', count: 1 });
    expect(evidence).toContainEqual({ name: 'gspot', evidence: EVERY_REPOSITORY_EVIDENCE });
    expect(listAlwaysSelected().filter((name) => !names.has(name))).toStrictEqual([]);
});

test('a nested scope proposes no configuration only because it is always selected', () => {
    const plans = detectConfigurations(
        { root: process.cwd(), files: [{ path: 'app/a.sh', ...TRACKED_SOURCE }], dependencyFiles: [] },
        'app',
    );
    expect(plans.map(({ configuration }) => configuration.name)).toContain('bash');
    expect(plans.filter(({ evidence }) => evidence === EVERY_REPOSITORY_EVIDENCE)).toStrictEqual([]);
});

test('TypeScript declarations in .d.ts need a tsconfig.json to propose typescript', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript']),
        'package.json': '{"private":true,"devDependencies":{"typescript":"5.9.3"}}\n',
        'source.js': 'export const value = 1;\n',
        'types/library.d.ts': 'export declare const value: number;\n',
    });

    const before = await openSession(sandbox.path);
    expect(detectConfigurations(before.repository).map(({ configuration }) => configuration.name)).not.toContain(
        'typescript',
    );
    await writeFile(join(sandbox.path, 'tsconfig.json'), '{"compilerOptions":{"strict":true}}\n');
    const configured = await openSession(sandbox.path);
    expect(
        detectConfigurations(configured.repository).find(({ configuration }) => configuration.name === 'typescript')
            ?.evidence,
    ).toBe('tsconfig.json');
});

test('a FastAPI dependency proposes fastapi and python in its own scope until it is removed', async () => {
    const { path, source } = PYTHON_DEPENDENCY_CASES[0];
    await using sandbox = await createGitSandbox({
        [`api/${path}`]: source,
        'other/readme.txt': 'No Python dependencies.\n',
    });

    expect(await detectSandboxConfigurations(sandbox.path, 'api')).toMatchObject({
        fastapi: `fastapi in api/${path}`,
        python: `api/${path}`,
    });
    expect(await detectSandboxConfigurations(sandbox.path, 'other')).not.toHaveProperty('fastapi');
    await writeFile(join(sandbox.path, 'api', path), path.endsWith('.txt') ? '# dependencies removed\n' : '');
    expect(await detectSandboxConfigurations(sandbox.path, 'api')).not.toHaveProperty('fastapi');
});

test.each(
    PRISMA_SCHEMA_CASES.flatMap((row) => (row.detected ? ['', 'apps/api'] : ['']).map((scope) => ({ ...row, scope }))),
)(
    'a Prisma schema with $name selects postgres in "$scope", and a sibling scope keeps its own detection',
    async ({ path, source, detected, scope }) => {
        await using sandbox = await createGitSandbox({});
        const owned = scope === '' ? path : `${scope}/${path}`;
        await createFileTree(sandbox.path, {
            [owned]: source,
            'other/prisma/schema.prisma': 'datasource db {\n  provider = "postgresql"\n}\n',
        });
        const found = await detectSandboxConfigurations(sandbox.path, scope);
        expect(found['postgres']).toBe(detected ? owned : undefined);
        expect(await detectSandboxConfigurations(sandbox.path, 'other')).toHaveProperty(
            'postgres',
            'other/prisma/schema.prisma',
        );
    },
);

test('content detection escapes the glob characters of the scope path', async () => {
    const { path, source } = PRISMA_SCHEMA_CASES[0];
    await using sandbox = await createGitSandbox({ [path]: source, [`app[1]/${path}`]: source });
    expect(await detectSandboxConfigurations(sandbox.path, 'app[1]')).toHaveProperty('postgres', `app[1]/${path}`);
    expect(await detectSandboxConfigurations(sandbox.path, '')).toHaveProperty('postgres', path);
});

test.each([...MKDOCS_CASES])('mkdocs is detected from $name: $detected', async ({ path, source, detected }) => {
    await using sandbox = await createGitSandbox({ [path]: source });
    const found = await detectSandboxConfigurations(sandbox.path);
    expect(found['mkdocs']).toBe(detected ? path : undefined);
});

test('Testing Library is detected only in the scope that declares it', async () => {
    const dependency = '@testing-library/react';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript']),
        'package.json': '{"private":true,"dependencies":{"react":"19.1.1"}}\n',
        'child/package.json': JSON.stringify({ private: true, dependencies: { [dependency]: '1.0.0' } }),
        'neighbor/package.json': '{"private":true,"dependencies":{"testing-library-like":"1.0.0"}}\n',
    });

    const session = await openSession(sandbox.path);
    expect(
        ['child', 'neighbor'].map((scope) =>
            detectConfigurations(session.repository, scope).find((row) => row.configuration.name === 'testing-library'),
        ),
    ).toMatchObject([{ evidence: `${dependency} in child/package.json` }, undefined]);
});

test.each(RUNTIME_DETECTION_CASES)('$name decides runtime detection', async (row) => {
    await using sandbox = await createGitSandbox({
        'package.json': JSON.stringify(row.package),
        'entry.js': row.source,
        [GSPOT_PATHS.npmProject]: JSON.stringify('toolProjectPackageJson' in row ? row.toolProjectPackageJson : {}),
    });

    const root = realpathSync(sandbox.path);
    const cache: RunCache = { root, sources: new Map(), texts: new WeakMap(), values: new Map() };
    const listing = await listRepositoryFiles(cache);
    const { files, dependencyFiles } = await readRepository(cache, listing, { generatedPaths: [], scopes: [] });
    const { detect } = buildConfiguration('runtime', { tables: `[detect]\nruntimes = ["${row.runtime}"]\n` });
    expect(detectConditions([detect], files, dependencyFiles).has(detect)).toBe(row.detected);
});

test('a package.json with no dependency selects no JavaScript in a shell repository', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"name":"scripts","bin":{"run":"run.sh"}}',
        'run.sh': '#!/bin/sh\nexit 0\n',
    });
    expect(await detectSandboxConfigurations(sandbox.path)).not.toHaveProperty('javascript');
});

test('a package.json with a dependency that vitest detects selects it and javascript', async () => {
    const devDependencies = { typescript: '0.0.0-test', vitest: '0.0.0-test' };
    await using sandbox = await createGitSandbox({ 'package.json': JSON.stringify({ devDependencies }) });
    const proposed = await detectSandboxConfigurations(sandbox.path);
    expect(proposed).toHaveProperty('vitest');
    expect(proposed).toHaveProperty('javascript');
});

test('a package.json with only gspot, its tools, and a hook manager selects no javascript', async () => {
    const names = ['@gspothq/cli', 'prettier', 'eslint', 'typescript', 'husky'];
    const devDependencies = Object.fromEntries(names.map((name) => [name, '0.0.0-test']));
    await using sandbox = await createGitSandbox({ 'package.json': JSON.stringify({ devDependencies }) });
    expect(await detectSandboxConfigurations(sandbox.path)).not.toHaveProperty('javascript');
});

test('a Dockerfile named with a suffix proposes docker', async () => {
    await using sandbox = await createGitSandbox({ 'Dockerfile-dev': 'FROM scratch\n' });
    expect(await detectSandboxConfigurations(sandbox.path)).toHaveProperty('docker');
});

test('site is detected from a sitemap.xml in any folder', async () => {
    await using sandbox = await createGitSandbox({ 'docs/public/sitemap.xml': '<urlset/>' });
    expect(await detectSandboxConfigurations(sandbox.path)).toHaveProperty('site');
});

test('site detection excludes a server framework even when a sitemap is present', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"dependencies":{"next":"15.5.4"}}',
        'public/sitemap.xml': '<urlset/>',
    });
    expect(await detectSandboxConfigurations(sandbox.path)).not.toHaveProperty('site');
});

test('detection leaves the tool projects in .gspot out, and reads your pyproject.toml', async () => {
    const python = '[project]\nname = "example"\nversion = "1.0.0"\ndependencies = ["pytest==8.4.2"]\n';
    await using sandbox = await createGitSandbox({
        [GSPOT_PATHS.pythonProject]: python,
        [GSPOT_PATHS.npmProject]: '{"dependencies":{"react":"19.1.1"}}',
    });
    const before = await detectSandboxConfigurations(sandbox.path);
    expect(before).not.toHaveProperty('pytest');
    expect(before).not.toHaveProperty('react');
    await writeFile(join(sandbox.path, 'pyproject.toml'), python);
    expect(await detectSandboxConfigurations(sandbox.path)).toHaveProperty('pytest');
});

test('detection names each test framework that the package installs', async () => {
    const dependencies = { '@nestjs/core': '11.2.3', jest: '30.2.0' };
    await using sandbox = await createGitSandbox({ 'package.json': JSON.stringify({ dependencies }) });
    const initial = await detectSandboxConfigurations(sandbox.path);
    expect(initial).toHaveProperty('jest');
    expect(initial).not.toHaveProperty('vitest');
    const added = JSON.stringify({ dependencies: { ...dependencies, vitest: '4.1.11' } });
    await writeFile(join(sandbox.path, 'package.json'), added);
    expect(await detectSandboxConfigurations(sandbox.path)).toHaveProperty('vitest');
});
