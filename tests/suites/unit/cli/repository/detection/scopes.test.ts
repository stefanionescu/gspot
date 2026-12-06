import { join } from 'node:path';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { RunCache } from '#cli/types/system.ts';
import { symlink, writeFile } from 'node:fs/promises';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import type { ScopeFolder } from '#cli/types/repository.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { PROJECT_FILE_FOLDERS } from '#tests/config/repository/projects.ts';
import { readRepository, listRepositoryFiles } from '#cli/repository/read.ts';
import { findProjectFolder, detectScopeFolders } from '#cli/repository/detection/scopes.ts';

async function detectSandboxScopes(root: string): Promise<ScopeFolder[]> {
    const cache: RunCache = { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const listing = await listRepositoryFiles(cache);
    const { files, dependencyFiles } = await readRepository(cache, listing, { generatedPaths: [], scopes: [] });
    return detectScopeFolders(files, dependencyFiles);
}

test.each(PROJECT_FILE_FOLDERS)('%s with the project file %s marks the folder %j', (path, pattern, folder) => {
    expect(findProjectFolder(path, pattern)).toBe(folder);
});

test('scope detection skips .gspot/.venv and its outside interpreter link', async () => {
    await using sandbox = await createGitSandbox({
        'project/package.json': '{"workspaces":["**"]}',
        'project/packages/app/package.json': '{"name":"application"}',
        'project/.gspot/package.json': '{"name":"private-tools"}',
        'project/.gspot/.venv/bin/.keep': '',
        'outside/python': 'The interpreter belongs outside the repository.\n',
    });

    const root = join(sandbox.path, 'project');
    runGitStep(root, ['init', '-q']);
    await symlink('../../../../outside/python', join(root, `${GSPOT_PATHS.pythonEnvironment}/bin/python`));
    const folders = await detectSandboxScopes(root);
    expect(folders.map((scope) => scope.path)).toStrictEqual(['packages/app']);
});

test('every folder that holds a project file is a scope, the root and lint-only packages aside', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true}',
        'supabase/config.toml': 'project_id = "example"\n',
        'api/package.json': '{"dependencies":{"express":"5.0.0"}}',
        'api/src/index.js': 'export {};\n',
        'ios/App.xcodeproj/project.pbxproj': '// !$*UTF8*$!\n',
        'ios/Sources/App.swift': 'import Foundation\n',
        'mobile/Package.swift': '// swift-tools-version:6.0\n',
        'services/billing/pyproject.toml': '[project]\nname = "billing"\n',
        'tools/lint/package.json': '{"devDependencies":{"eslint":"10.0.0"}}',
        'apps/web/supabase/config.toml': 'project_id = "web"\n',
    });

    const found = await detectSandboxScopes(sandbox.path);
    expect(found.map((scope) => [scope.path, scope.origin])).toStrictEqual([
        ['api', 'project'],
        ['apps/web', 'project'],
        ['ios', 'project'],
        ['mobile', 'project'],
        ['services/billing', 'project'],
    ]);
});

test('scope detection leaves out packages that hold only gspot npm tools or a hook manager, and keeps unpinned packages', async () => {
    await using sandbox = await createGitSandbox({
        'packages/process/package.json': '{"devDependencies":{"concurrently":"9.0.0"}}',
        'packages/custom/package.json': '{"devDependencies":{"eslint-plugin-custom":"1.0.0"}}',
        'packages/next/package.json': '{"devDependencies":{"@next/eslint-plugin-next":"16.0.0"}}',
        'packages/hooks/package.json': '{"devDependencies":{"husky":"9.0.0"}}',
    });
    const folders = await detectSandboxScopes(sandbox.path);
    expect(folders.map((scope) => scope.path)).toStrictEqual(['packages/custom', 'packages/process']);
    await writeFile(
        join(sandbox.path, 'packages/next/package.json'),
        '{"dependencies":{"next":"16.0.0"},"devDependencies":{"@next/eslint-plugin-next":"16.0.0"}}',
    );
    const correctedFolders = await detectSandboxScopes(sandbox.path);
    expect(correctedFolders.map((scope) => scope.path)).toStrictEqual([
        'packages/custom',
        'packages/next',
        'packages/process',
    ]);
});
