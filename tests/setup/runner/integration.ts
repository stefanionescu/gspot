import { testdir } from 'testdirs';
import { afterAll } from 'bun:test';
import { LINE_BREAK } from '#cli/config/system.ts';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname, delimiter } from 'node:path';
import { startNpmRegistry } from '#tests/setup/runner/npm-registry.ts';
import { environment, overrideEnvironment } from '#tests/setup/system/environment.ts';
import { TEST_RUN_FOLDER, prepareRunFolders } from '#tests/setup/runner/run-folder.ts';
import { toolModules, workspaceModules } from '#tests/setup/sandboxes/node-modules.ts';

import {
    TOOL_PATHS_FILE,
    MISE_STATE_FOLDER,
    GSPOT_LAUNCHER_PATH,
    PACKED_PACKAGES_FILE,
} from '#tests/config/setup/runner.ts';

const resources = new AsyncDisposableStack();

afterAll(() => resources.disposeAsync());

await prepareRunFolders(resources);

if (!existsSync(join(TEST_RUN_FOLDER, PACKED_PACKAGES_FILE)))
    throw new Error('Run mise run test integration or mise run test e2e first.');

const toolPaths = join(TEST_RUN_FOLDER, TOOL_PATHS_FILE);

const toolFolders = existsSync(toolPaths)
    ? readFileSync(toolPaths, 'utf8')
          .split(LINE_BREAK)
          .filter((folder) => folder !== '')
    : [];

const work = resources.use(await testdir());

const registry = resources.use(await startNpmRegistry(work.path));

const launcherFolder = dirname(join(TEST_RUN_FOLDER, GSPOT_LAUNCHER_PATH));

resources.use(
    overrideEnvironment({
        GITHUB_ACTIONS: undefined,
        MISE_STATE_DIR: join(TEST_RUN_FOLDER, MISE_STATE_FOLDER),
        MISE_CACHE_DIR: join(TEST_RUN_FOLDER, 'mise-cache'),
        // On Windows, parallel Bun installs can race when moving a package into the same cache.
        BUN_INSTALL_CACHE_DIR: join(work.path, 'bun-cache'),
        NPM_CONFIG_USERCONFIG: registry.npmrc,
        npm_config_cache: join(work.path, 'npm-cache'),
        PATH: [
            launcherFolder,
            ...toolFolders,
            join(toolModules, '.bin'),
            join(workspaceModules, '.bin'),
            environment['PATH'] ?? '',
        ].join(delimiter),
    }),
);
