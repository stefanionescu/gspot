import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { createRunCache } from '#cli/system/cache.ts';
import { compareText } from '#cli/system/text/order.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { TRACKED_SOURCE } from '#tests/config/repository/files.ts';
import { readTestRepository } from '#tests/setup/cli/repository.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { readDependencyFiles, listProjectDependencyNames } from '#cli/repository/projects/dependencies.ts';

import {
    REACT_VUE_PACKAGES,
    PYTHON_DEPENDENCY_CASES,
    PROJECT_DEPENDENCY_FILES,
    INVALID_DEPENDENCY_FILES,
    PROJECT_DEPENDENCY_SCOPES,
    ROOT_PACKAGE_WITHOUT_DEPENDENCIES,
} from '#tests/config/repository/projects.ts';

test.each(INVALID_DEPENDENCY_FILES)('invalid %s content %s gives no dependency file', async (path, content) => {
    await using sandbox = await createGitSandbox({ [path]: content, 'source.ts': 'export {};\n' });

    const files = [{ path, ...TRACKED_SOURCE }];
    expect(await readDependencyFiles(createRunCache(sandbox.path), files)).toStrictEqual([]);
});

test('declared framework dependencies follow the nearest npm project', async () => {
    await using sandbox = await createGitSandbox(PROJECT_DEPENDENCY_FILES);

    const repository = await readTestRepository(sandbox.path);
    const dependencyFiles = await readDependencyFiles(createRunCache(sandbox.path), repository.files);
    for (const { scope, names } of PROJECT_DEPENDENCY_SCOPES) {
        expect(listProjectDependencyNames(dependencyFiles, scope), scope).toStrictEqual([...names]);
    }
});

test('a broken package.json stops the next session and a fixed one changes the scope dependencies', async () => {
    await using sandbox = await createGitSandbox({
        ...REACT_VUE_PACKAGES,
        'gspot.toml': buildSandboxSettings(['javascript'], {
            rules: true,
            scopes: [{ path: 'app', configurations: ['javascript'] }],
        }),
    });

    await openSession(sandbox.path);
    await writeFile(join(sandbox.path, 'package.json'), '{');
    expect(await captureRejection(openSession(sandbox.path))).toMatchObject({ name: 'GspotError', code: 'parse' });
    await writeFile(join(sandbox.path, 'package.json'), ROOT_PACKAGE_WITHOUT_DEPENDENCIES);
    const reopened = await openSession(sandbox.path);
    expect(
        reopened.scopes.map((scope) => listProjectDependencyNames(reopened.repository.dependencyFiles, scope.path)),
    ).toStrictEqual([[], ['vue']]);
});

test.each([...PYTHON_DEPENDENCY_CASES])(
    'each Python dependency file form gives its dependencies: $name',
    async ({ path, source }) => {
        await using sandbox = await createGitSandbox({ [`api/${path}`]: source });
        const repository = await readTestRepository(sandbox.path);
        const dependencyFiles = await readDependencyFiles(createRunCache(sandbox.path), repository.files);
        expect(Object.keys(dependencyFiles[0]!.dependencies).toSorted(compareText)).toStrictEqual([
            'fastapi',
            'friendly-bard',
        ]);
    },
);

test.each(['constructor', '__proto__'])('repository names do not access inherited tables: %s', async (name) => {
    await using sandbox = await createGitSandbox({
        [name]: 'authored source\n',
        script: `#!/usr/bin/env ${name}\nprintf "source\\n"\n`,
    });
    const repository = await readTestRepository(sandbox.path);
    expect(repository.files.find((file) => file.path === name)).toMatchObject({ kind: 'source', tags: ['text'] });
    expect(repository.files.find((file) => file.path === 'script')).toMatchObject({
        kind: 'source',
        tags: ['text'],
    });
    expect(await readDependencyFiles(createRunCache(sandbox.path), repository.files)).toStrictEqual([]);
});
