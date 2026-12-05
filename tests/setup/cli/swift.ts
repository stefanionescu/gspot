import { spyOn } from 'bun:test';
import type { Session } from '#cli/types/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import type { PlannedCheck } from '#cli/types/engine.ts';
import * as environment from '#cli/system/environment.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { SWIFT_PACKAGE } from '#tests/config/setup/languages.ts';
import { linkGrammars } from '#tests/setup/runner/run-folder.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { testdir, createFileTree, type DirectoryJSON, type TestdirResult } from 'testdirs';

export async function redirectCacheFolder(): Promise<AsyncDisposableStack> {
    await using resources = new AsyncDisposableStack();
    const cache = resources.use(await testdir());
    await linkGrammars(cache.path);
    resources.use(overrideEnvironment({ XDG_CACHE_HOME: cache.path }));
    return resources.move();
}

export async function prepareSwiftCheck(
    sandbox: TestdirResult,
    checkId: string,
    files: DirectoryJSON = {},
): Promise<AsyncDisposable & { session: Session; planned: PlannedCheck }> {
    await using resources = new AsyncDisposableStack();
    resources.use(spyOn(environment, 'readHost').mockReturnValue({ platform: 'macos', arch: process.arch }));
    resources.use(
        fakeToolExecutables(
            readConfigurations()
                .values()
                .flatMap((configuration) => configuration.tools.map(({ name }) => name))
                .toArray(),
        ),
    );
    resources.use(await redirectCacheFolder());
    await createFileTree(sandbox.path, {
        'Package.swift': SWIFT_PACKAGE,
        'gspot.toml': buildSandboxSettings(['swift']),
        ...files,
    });
    const session = resources.use(await openSession(sandbox.path));
    return Object.assign(resources.move(), { session, planned: planSandboxCheck(session, checkId) });
}
