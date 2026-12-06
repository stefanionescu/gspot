import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { planInit, writeInitFiles } from '#cli/generation/setup/planner.ts';

test('init writes no file when a config that it replaces changes after the plan reads it', async () => {
    await using sandbox = await createGitSandbox({ '.editorconfig': 'root = true\n' });
    const initPlan = await planInit(sandbox.path, {}, GSPOT_INSTALL);
    await writeFile(join(sandbox.path, '.editorconfig'), 'root = true\n\n[*]\nindent_style = tab\n');
    const refusal = await captureRejection(writeInitFiles(sandbox.path, initPlan));
    expect(refusal).toMatchObject({
        name: 'GspotError',
        code: 'writing',
        message: expect.stringContaining('.editorconfig') as string,
    });
    expect(existsSync(join(sandbox.path, 'gspot.toml'))).toBe(false);
    expect(existsSync(join(sandbox.path, 'mise.toml'))).toBe(false);
});

test('init writes no file when the pin file breaks after the plan reads it', async () => {
    await using sandbox = await createGitSandbox({ 'mise.toml': '[tools]\n' });
    const initPlan = await planInit(sandbox.path, {}, GSPOT_INSTALL);
    await writeFile(join(sandbox.path, 'mise.toml'), '[tools\n');
    const refusal = await captureRejection(writeInitFiles(sandbox.path, initPlan));
    expect(refusal).toMatchObject({ name: 'GspotError', message: expect.stringContaining('mise.toml') as string });
    expect(existsSync(join(sandbox.path, 'gspot.toml'))).toBe(false);
});
