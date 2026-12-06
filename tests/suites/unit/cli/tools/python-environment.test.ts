import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { rm, symlink } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { APP_PYPROJECT } from '#tests/config/setup/languages.ts';
import { PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { findMissingEnvironment } from '#cli/engine/run/prerequisites.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { buildCopyPythonEnvironment } from '#cli/tools/python-environment.ts';

test.each([
    { name: 'unset', active: undefined, isFound: false },
    { name: 'naming an environment folder', active: '', isFound: true },
    { name: 'naming a missing folder', active: 'missing', isFound: false },
])(
    'VIRTUAL_ENV $name stands in for the .venv of the project only when it names a folder',
    async ({ active, isFound }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['python']),
            'pyproject.toml': APP_PYPROJECT,
            'app.py': 'count = 1\n',
        });
        await using environment = await testdir({ 'bin/python': '' });
        const session = await openSession(sandbox.path);
        const planned = planSandboxCheck(session, 'python/basedpyright');
        const path = active === undefined ? undefined : join(environment.path, active);
        using _variable = overrideEnvironment({ VIRTUAL_ENV: path });
        const roots = { root: sandbox.path, toolsRoot: sandbox.path };
        const expected: Record<string, string> = isFound && path !== undefined ? { UV_PROJECT_ENVIRONMENT: path } : {};
        expect({
            missing: findMissingEnvironment(session, planned)?.status,
            environment: buildCopyPythonEnvironment(roots, ''),
        }).toStrictEqual({ missing: isFound ? undefined : 'missing', environment: expected });
    },
);

test.skipIf(isWindows)(
    'a .venv that links to a folder meets the python-environment need, and a .venv link whose target is gone does not',
    async () => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['python']),
            'pyproject.toml': APP_PYPROJECT,
            'app.py': 'count = 1\n',
        });
        await using environment = await testdir({ 'bin/python': '' });
        const link = join(sandbox.path, PYTHON_ENVIRONMENT_FOLDER);
        await symlink(environment.path, link, 'dir');
        const session = await openSession(sandbox.path);
        const planned = planSandboxCheck(session, 'python/basedpyright');
        using _variable = overrideEnvironment({ VIRTUAL_ENV: undefined });
        const copyRoots = { root: join(sandbox.path, 'copy'), toolsRoot: sandbox.path };
        const linked = {
            environment: buildCopyPythonEnvironment(copyRoots, ''),
            missing: findMissingEnvironment(session, planned)?.status,
        };
        await rm(link);
        await symlink(join(sandbox.path, 'removed'), link, 'dir');
        const dangling = {
            environment: buildCopyPythonEnvironment(copyRoots, ''),
            missing: findMissingEnvironment(session, planned)?.status,
        };
        expect({ linked, dangling }).toStrictEqual({
            linked: { environment: { UV_PROJECT_ENVIRONMENT: link }, missing: undefined },
            dangling: { environment: {}, missing: 'missing' },
        });
    },
);
