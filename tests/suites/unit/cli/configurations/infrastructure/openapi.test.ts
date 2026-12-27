import { test, expect } from 'bun:test';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.each([
    { second: true, case: 'when both scopes have one' },
    { second: false, case: 'when only the sibling has one' },
])('OpenAPI selects a document from its own scope $case', async ({ second }) => {
    await using sandbox = await createGitSandbox({
        'a/package.json': '{"name":"first","private":true}',
        'z/package.json': '{"name":"second","private":true}',
        'a/openapi.yaml': 'openapi: 3.1.0',
        ...(second && { 'z/spec/swagger.json': '{}' }),
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings['scope']).toMatchObject([
        { path: 'a', openapi: { document: 'openapi.yaml' } },
        { path: 'z', ...(second && { openapi: { document: 'spec/swagger.json' } }) },
    ]);
    if (!second) expect(settings).not.toHaveProperty('scope.1.openapi');
    expect(settings['openapi']).toBeUndefined();
});
