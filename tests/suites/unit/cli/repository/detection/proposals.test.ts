import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { RunCache } from '#cli/types/system.ts';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { NESTED_NEXT_APP } from '#tests/config/repository/projects.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { readRepository, listRepositoryFiles } from '#cli/repository/read.ts';
import { selectProposedConfigurations } from '#cli/repository/detection/proposals.ts';

test('init writes a nested Next.js app into its own scope, and the scope above it keeps its own files', async () => {
    await using sandbox = await createGitSandbox(NESTED_NEXT_APP.files);
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings['scope']).toMatchObject(NESTED_NEXT_APP.scopes);
});

test('scope evidence keeps the files whose deepest scope is the named one', async () => {
    await using sandbox = await createGitSandbox({
        'root.ts': 'export {};\n',
        'app/source.ts': 'export {};\n',
        'app/child/source.ts': 'export {};\n',
    });
    const root = realpathSync(sandbox.path);
    const cache: RunCache = { root, sources: new Map(), texts: new WeakMap(), values: new Map() };
    const scopes = [
        { path: 'app', configurations: [] },
        { path: 'app/child', configurations: [] },
    ];
    const repository = await readRepository(cache, await listRepositoryFiles(cache), { generatedPaths: [], scopes });
    const { scopeEvidence } = selectProposedConfigurations({ repository, options: {} });
    expect(
        ['app', ''].map((path) =>
            scopeEvidence.get(path)?.find(({ configuration }) => configuration.name === 'typescript'),
        ),
    ).toMatchObject([
        { evidence: '1 .ts file', count: 1 },
        { evidence: '1 .ts file', count: 1 },
    ]);
});
