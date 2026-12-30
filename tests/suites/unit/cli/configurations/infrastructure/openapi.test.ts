import { test, expect } from 'bun:test';
import type { TomlTable } from '#cli/types/settings.ts';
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
    const scopes = settings['scope'] as TomlTable[];
    expect(scopes.map((scope) => [scope['path'], scope['openapi']])).toStrictEqual([
        ['a', { document: 'openapi.yaml' }],
        ['z', second ? { document: 'spec/swagger.json' } : undefined],
    ]);
    expect(settings['openapi']).toBeUndefined();
});
