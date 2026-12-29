import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { testdir, createFileTree, type DirectoryJSON, type TestdirResult } from 'testdirs';
import { buildSandboxSettings, BASH_SYNTAX_PUSH_CHECK } from '#tests/setup/cli/settings.ts';

import {
    SQL_FILES,
    SQL_SETTINGS,
    PUSH_CONTENT,
    CHANGED_CONTEXT,
    NESTED_SCOPE_FILES,
} from '#tests/config/setup/sandboxes.ts';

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

export async function createGitSandbox(
    files: DirectoryJSON,
    options: { commit?: boolean } = {},
): Promise<TestdirResult> {
    const sandbox = await testdir(files);
    runGitStep(sandbox.path, ['init', '--quiet']);
    if (options.commit === true) commitAll(sandbox.path);
    return sandbox;
}

export function createSqlSandbox(changes: DirectoryJSON = {}): Promise<TestdirResult> {
    const settings = buildSandboxSettings(['supabase'], { level: 'all', tables: SQL_SETTINGS });
    const files = { 'gspot.toml': settings, ...SQL_FILES, ...changes };
    return createGitSandbox(files, { commit: true });
}
