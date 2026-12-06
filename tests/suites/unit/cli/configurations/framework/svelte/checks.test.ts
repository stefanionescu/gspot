import { test, expect } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import type { Finding } from '#cli/types/engine.ts';
import { fakeNpmTool } from '#tests/setup/cli/tools.ts';
import { tsconfigSchema } from '#tests/schemas/setup.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { sep, dirname, resolve, relative } from 'node:path';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { matchFields, captureRejection } from '#tests/setup/cli/matchers.ts';

import {
    SVELTE_PROJECTS,
    SVELTE_CHECK_OUTPUT,
    SVELTE_CHECK_FINDINGS,
} from '#tests/config/configurations/framework/svelte.ts';

async function runSvelteCheck(stdout: string, options: { scope?: string } = {}): Promise<readonly Finding[]> {
    const scope = options.scope ?? '';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['svelte'], { scopes: scope === '' ? [] : [{ path: scope }] }),
        [scope === '' ? 'src/Count.svelte' : `${scope}/src/Count.svelte`]: '<p>Count</p>',
    });
    await fakeNpmTool(sandbox.path, 'svelte-check');
    using _run = fakeCommands().mockResolvedValue({ code: 1, stdout, stderr: '', end: 'exited', duration: 1 });
    return await runSandboxCheck(sandbox.path, 'svelte/svelte-check', { scope });
}

test.each([...SVELTE_PROJECTS])(
    'svelte-check reads a temporary tsconfig that extends the scope tsconfig or lists the scope files: $name',
    async ({ scope, configurations, files, extends: extended, include }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(configurations, { scopes: [{ path: 'app' }] }),
            'Component.svelte': '<p>Root</p>\n',
            'app/Component.svelte': '<p>Nested</p>\n',
            ...files,
        });
        await fakeNpmTool(sandbox.path, 'svelte-check');
        let runtimePath = '';
        const seen: unknown[] = [];
        using _run = fakeCommands().mockImplementation((commandArguments, options) => {
            runtimePath = commandArguments[commandArguments.indexOf('--tsconfig') + 1] ?? '';
            const config = tsconfigSchema.parse(JSON.parse(readFileSync(runtimePath, 'utf8')));
            const runtimeFolder = dirname(runtimePath);
            const extendedPath =
                config.extends === undefined
                    ? null
                    : relative(sandbox.path, resolve(runtimeFolder, config.extends)).split(sep).join('/');

            const relativeCwd = relative(sandbox.path, options.cwd);
            seen.push({
                cwd: sep === '/' ? relativeCwd : relativeCwd.split(sep).join('/'),
                insideSandbox: runtimePath.startsWith(sandbox.path),
                extends: extendedPath,
                include:
                    config.include === undefined
                        ? null
                        : config.include.map((path) => {
                              const relativePath = relative(sandbox.path, resolve(runtimeFolder, path));
                              return sep === '/' ? relativePath : relativePath.split(sep).join('/');
                          }),
            });
            return Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
        });
        expect(await runSandboxCheck(sandbox.path, 'svelte/svelte-check', { scope })).toStrictEqual([]);
        expect(seen).toStrictEqual([
            {
                cwd: scope,
                insideSandbox: false,
                extends: extended,
                include,
            },
        ]);
        expect(existsSync(runtimePath)).toBe(false);
    },
);

test('svelte-check errors and warnings become findings at one-based positions with their code as the rule', async () => {
    expect(await runSvelteCheck(SVELTE_CHECK_OUTPUT)).toStrictEqual(
        SVELTE_CHECK_FINDINGS.map((finding) => matchFields(finding)),
    );
    expect(await runSvelteCheck(SVELTE_CHECK_OUTPUT, { scope: 'apps/web' })).toStrictEqual(
        SVELTE_CHECK_FINDINGS.map((finding) => matchFields({ ...finding, file: `apps/web/${finding.file}` })),
    );
});

test('a svelte-check failure line is an error, not a clean result', async () => {
    const error = await captureRejection(
        runSvelteCheck('1758823456790 FAILURE "Failed to locate tsconfig or jsconfig"'),
    );
    expect(error).toMatchObject({ name: 'CheckStop', status: 'error' });
    expect(error.message).toContain('Failed to locate tsconfig or jsconfig');
});
