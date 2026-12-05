import { test, expect } from 'bun:test';
import { createRunCache } from '#cli/system/cache.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { listPackageModules } from '#cli/parsers/projects/swift-package.ts';
import { INTERPOLATED_TARGET_PACKAGE } from '#tests/config/parsers/formats.ts';

test('a SwiftPM target whose name interpolates a value is no module', async () => {
    const { path, text, files, names } = INTERPOLATED_TARGET_PACKAGE;
    await using sandbox = await createGitSandbox({ [path]: text });
    const modules = await listPackageModules(createRunCache(sandbox.path), path, [...files]);
    expect(modules.map(({ name }) => name)).toStrictEqual([...names]);
});
