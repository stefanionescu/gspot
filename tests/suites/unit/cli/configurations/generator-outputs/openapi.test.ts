import { test, expect } from 'bun:test';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { OPENAPI_DOCUMENT_SETTINGS } from '#tests/config/setup/configurations.ts';

test('a missing OpenAPI document is reported before generation', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['openapi'], {
            tables: OPENAPI_DOCUMENT_SETTINGS,
        }),
        'generate.ts': '',
    });

    using run = fakeCommands();
    expect(await runSandboxCheck(sandbox.path, 'openapi/stale-document')).toStrictEqual([
        matchFields({
            file: 'openapi.json',
            line: 1,
            rule: 'missing',
            message: expect.stringContaining('bun generate.ts') as string,
        }),
    ]);
    expect(run).not.toHaveBeenCalled();
});
