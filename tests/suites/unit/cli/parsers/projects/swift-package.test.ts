import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { listPackageModules } from '#cli/parsers/projects/swift-package.ts';
import { INTERPOLATED_TARGET_PACKAGES } from '#tests/config/parsers/projects.ts';

test.each([...INTERPOLATED_TARGET_PACKAGES])(
    'a SwiftPM target whose $argument interpolates a value is no module',
    async ({ path, text, files, names }) => {
        await using sandbox = await createGitSandbox({ [path]: text });
        const modules = await listPackageModules(
            { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
            path,
            [...files],
        );
        expect(modules.map(({ name }) => name)).toStrictEqual([...names]);
    },
);
