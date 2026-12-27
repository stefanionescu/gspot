import { join } from 'node:path';
import { createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { openFileSystem } from '#cli/system/files/open.ts';
import type { PythonProject } from '#tests/types/setup.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';

import {
    PYTHON_INDEX_NAME,
    PYTHON_PROJECT_FILES,
    UV_PROJECT_VARIABLES,
    PYTHON_PROJECT_IGNORES,
} from '#tests/config/setup/sandboxes.ts';

export async function createPythonProject(
    root: string,
    options: { indexFile: 'pyproject.toml' | 'uv.toml'; indexUrl?: string },
): Promise<PythonProject> {
    const { indexFile, indexUrl } = options;
    await createFileTree(root, {
        '.gitignore': '.venv/\n',
        'gspot.toml': buildSandboxSettings(['python'], {
            ignore: { checks: PYTHON_PROJECT_IGNORES, reason: 'This test exercises the pinned Ruff installation.' },
            level: 'basic',
        }),
        ...PYTHON_PROJECT_FILES,
    });
    const projectVariables = UV_PROJECT_VARIABLES.map(
        (name) => [name, name === 'UV_PROJECT_ENVIRONMENT' ? join(root, '.venv') : root] as const,
    );
    await using resources = new AsyncDisposableStack();
    resources.use(
        overrideEnvironment(
            Object.fromEntries<string | undefined>([['UV_DEFAULT_INDEX', undefined], ...projectVariables]),
        ),
    );
    const indexPrefix = indexFile === 'pyproject.toml' ? 'tool.uv.' : '';
    const index =
        indexUrl === undefined
            ? ''
            : `[[${indexPrefix}index]]\nname = "${PYTHON_INDEX_NAME}"\nurl = "${indexUrl}"\ndefault = true\n`;
    const authored = indexFile === 'pyproject.toml' ? await readFile(join(root, indexFile), 'utf8') : '';
    await writeFile(join(root, indexFile), authored + index);
    const rootProject = await readFile(join(root, 'pyproject.toml'));
    const rootConfiguration = await readFile(join(root, indexFile));
    commitAll(root);
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFileSystem(root));
    const owned = resources.move();
    return {
        rootProject,
        rootConfiguration,
        [Symbol.asyncDispose]: owned[Symbol.asyncDispose].bind(owned),
    };
}
