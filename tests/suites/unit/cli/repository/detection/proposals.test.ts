import { test, expect } from 'bun:test';
import { planSandboxInit } from '#tests/setup/cli/commands.ts';
import { NESTED_NEXT_APP } from '#tests/config/repository/projects.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('init writes a nested Next.js app into its own scope, and the scope above it keeps its own files', async () => {
    await using sandbox = await createGitSandbox(NESTED_NEXT_APP.files);
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings['scope']).toMatchObject(NESTED_NEXT_APP.scopes);
});
