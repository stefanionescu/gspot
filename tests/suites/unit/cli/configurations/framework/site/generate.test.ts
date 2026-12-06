import { test, expect } from 'bun:test';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { BUILD_FOLDER_CASES } from '#tests/config/configurations/framework/site.ts';

test.each([...BUILD_FOLDER_CASES])('init sets the build folder that $name writes', async ({ files, buildFolder }) => {
    await using sandbox = await createGitSandbox(files);
    const { settings } = await planSandboxInit(sandbox.path, { configurations: ['site'] });
    expect(settings).toMatchObject({ site: { build_folder: buildFolder } });
});
