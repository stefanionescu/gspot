import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { commitAll, runGitStep, readHeadCommit } from '#tests/setup/system/git.ts';
import { testdir, createFileTree, type DirectoryJSON, type TestdirResult } from 'testdirs';
import { buildSandboxSettings, BASH_SYNTAX_PUSH_CHECK } from '#tests/setup/cli/settings.ts';

import {
    PUSH_CONTENT,
    HOOKS_SETTINGS,
    LFS_ATTRIBUTES,
    CHANGED_CONTEXT,
    TEAMS_TABLE_SQL,
    NESTED_SCOPE_FILES,
    TEAMS_MIGRATION_PATH,
    MEMBERS_MIGRATION_PATH,
} from '#tests/config/setup/sandboxes.ts';

export async function readPushWorkingTree(
    root: string,
): Promise<{ head: string | undefined; settings: string; changed: string }> {
    return {
        head: readHeadCommit(root),
        settings: await readFile(join(root, SETTINGS_FILE), 'utf8'),
        changed: await readFile(join(root, 'changed.sh'), 'utf8'),
    };
}

export async function preparePushRepository(
    root: string,
): Promise<{ base: string; reviewed: string; broken: string; zero: string }> {
    await createFileTree(root, {
        'gspot.toml': buildSandboxSettings(['bash'], { tables: BASH_SYNTAX_PUSH_CHECK }),
        'changed.sh': PUSH_CONTENT.base,
        'legacy.sh': PUSH_CONTENT.broken,
    });
    const base = commitAll(root);
    await writeFile(join(root, 'changed.sh'), PUSH_CONTENT.reviewed);
    const reviewed = commitAll(root, 'reviewed');
    runGitStep(root, ['branch', 'reviewed', reviewed]);
    await writeFile(join(root, 'changed.sh'), PUSH_CONTENT.broken);
    const broken = commitAll(root, 'unreviewed');
    await writeFile(join(root, 'changed.sh'), PUSH_CONTENT.working);
    await writeFile(join(root, SETTINGS_FILE), PUSH_CONTENT.settings);
    return { base, reviewed, broken, zero: '0'.repeat(base.length) };
}

export async function prepareNestedRepository(
    root: string,
): Promise<{ project: string; base: string; commitId: string }> {
    await createFileTree(root, NESTED_SCOPE_FILES);
    const project = join(root, 'nested settings');
    const base = commitAll(root, 'Base');
    await writeFile(join(project, 'source.txt'), 'pushed');
    await writeFile(join(root, 'outside.txt'), CHANGED_CONTEXT);
    const commitId = commitAll(root, 'Change');
    await writeFile(join(project, 'source.txt'), 'indexed');
    runGitStep(root, ['add', '.']);
    await writeFile(join(project, 'source.txt'), 'working');
    return { project, base, commitId };
}

export async function createLfsRepository(): Promise<TestdirResult> {
    return await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings([], { tables: HOOKS_SETTINGS }),
            '.gitattributes': LFS_ATTRIBUTES,
            'asset.bin': 'binary',
        },
        { commit: true },
    );
}

export async function createMigrationHistory(): Promise<AsyncDisposable & { path: string }> {
    return await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['postgres'], { tables: '[postgres]\nfrozen_through = "all"\n' }),
            [TEAMS_MIGRATION_PATH]: TEAMS_TABLE_SQL,
        },
        { commit: true },
    );
}

/**
Commit a migration after the one of the migration history, and return the commit.
*/
export async function commitMembersMigration(root: string): Promise<string> {
    await writeFile(join(root, MEMBERS_MIGRATION_PATH), 'SELECT 1;\n');
    return commitAll(root, 'members');
}

export async function createGitSandbox(
    files: DirectoryJSON,
    options: { commit?: boolean } = {},
): Promise<TestdirResult> {
    const sandbox = await testdir(files);
    runGitStep(sandbox.path, ['init', '--quiet']);
    if (options.commit === true) commitAll(sandbox.path);
    return sandbox;
}

/**
Name each migration text by its place in the list, from `migrations/1_change.sql` on.
*/
export function buildNumberedMigrations(texts: readonly string[]): Record<string, string> {
    return Object.fromEntries(texts.map((text, index) => [`migrations/${String(index + 1)}_change.sql`, text]));
}
