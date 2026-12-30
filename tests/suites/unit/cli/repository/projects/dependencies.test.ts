import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { openRunCache } from '#cli/system/cache.ts';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { Repository } from '#cli/types/repository.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { TRACKED_SOURCE } from '#tests/config/repository/files.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { readRepository, listRepositoryFiles } from '#cli/repository/read.ts';
import { readDependencyFiles, findNearestPackageJson } from '#cli/repository/projects/dependencies.ts';

import {
    REACT_VUE_PACKAGES,
    PYTHON_DEPENDENCY_CASES,
    PROJECT_DEPENDENCY_FILES,
    INVALID_DEPENDENCY_FILES,
    PROJECT_DEPENDENCY_SCOPES,
    ROOT_PACKAGE_WITHOUT_DEPENDENCIES,
} from '#tests/config/repository/projects.ts';

async function readSandboxFiles(root: string): Promise<Pick<Repository, 'files' | 'dependencyFiles'>> {
    const cache = openRunCache(root);
    const { files } = await readRepository(cache, await listRepositoryFiles(cache));
    return { files, dependencyFiles: await readDependencyFiles(cache, files) };
}

test.each(INVALID_DEPENDENCY_FILES)('invalid %s content %s gives no dependency file', async (path, content) => {
    await using sandbox = await createGitSandbox({ [path]: content, 'source.ts': 'export {};\n' });

    const files = [{ path, ...TRACKED_SOURCE }];
    expect(await readDependencyFiles(openRunCache(sandbox.path), files)).toStrictEqual([]);
});

test('declared framework dependencies follow the nearest npm project', async () => {
    await using sandbox = await createGitSandbox(PROJECT_DEPENDENCY_FILES);

    const { dependencyFiles } = await readSandboxFiles(sandbox.path);
    for (const { scope, names } of PROJECT_DEPENDENCY_SCOPES) {
        const owner = findNearestPackageJson(dependencyFiles, scope);
        expect(Object.keys(owner!.dependencies), scope).toStrictEqual([...names]);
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

    using initial = await openSession(sandbox.path);
    expect(Object.keys(findNearestPackageJson(initial.repository.dependencyFiles, '')!.dependencies)).toStrictEqual([
        'react',
    ]);
    await writeFile(join(sandbox.path, 'package.json'), '{');
    expect(await captureRejection(openSession(sandbox.path))).toMatchObject({ name: 'GspotError', code: 'parse' });
    await writeFile(join(sandbox.path, 'package.json'), ROOT_PACKAGE_WITHOUT_DEPENDENCIES);
    using reopened = await openSession(sandbox.path);
    expect(
        reopened.scopes.map((scope) =>
            Object.keys(findNearestPackageJson(reopened.repository.dependencyFiles, scope.path)!.dependencies),
        ),
    ).toStrictEqual([[], ['vue']]);
});

test.each([...PYTHON_DEPENDENCY_CASES])(
    'each Python dependency file form gives its dependencies: $name',
    async ({ path, source }) => {
        await using sandbox = await createGitSandbox({ [`api/${path}`]: source });
        const { dependencyFiles } = await readSandboxFiles(sandbox.path);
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
    const { files, dependencyFiles } = await readSandboxFiles(sandbox.path);
    expect(files.find((file) => file.path === name)).toMatchObject({ kind: 'source', tags: ['text'] });
    expect(files.find((file) => file.path === 'script')).toMatchObject({
        kind: 'source',
        tags: ['text'],
    });
    expect(dependencyFiles).toStrictEqual([]);
});
