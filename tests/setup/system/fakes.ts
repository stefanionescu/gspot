import executables from 'which';
import { parse, basename } from 'node:path';
import { mock, spyOn, type Mock } from 'bun:test';
import { GIT_PROGRAM } from '#cli/config/system.ts';
import * as assets from '#cli/system/package/assets.ts';
import * as processes from '#cli/system/processes/run.ts';
import type { spawnProcess } from '#cli/system/processes/run.ts';

/**
Replace the child commands that match: the command found by this path or program name, the commands that this test
accepts, or without a match every child command but Git. Run the others normally, through any fake set up before, and
record only the replaced commands. Without a replacement, the replaced commands run normally too.
*/
export function fakeCommands(
    match?: string | ((command: readonly string[]) => boolean),
    spawn?: typeof spawnProcess,
): Mock<typeof spawnProcess> {
    const unfaked = processes.spawnProcess;
    const spy = spyOn(processes, 'spawnProcess');
    const run = spy.getMockImplementation() ?? unfaked;
    const fake = mock(spawn ?? run);
    spy.mockImplementation((command, options) => {
        const program = command[0] ?? '';
        let isReplaced = program !== GIT_PROGRAM;
        if (typeof match === 'function') isReplaced = match(command);
        else if (match !== undefined) isReplaced = [program, basename(program), parse(program).name].includes(match);
        return isReplaced ? fake(command, options) : run(command, options);
    });
    return Object.assign(fake, {
        [Symbol.dispose]: () => {
            spy.mockRestore();
        },
    });
}

export function refuseDownloads(): Mock<typeof fetch> {
    const refuse = Object.assign(() => Promise.reject(new Error('The test serves no download.')), {
        preconnect: fetch.preconnect,
    });
    return spyOn(globalThis, 'fetch').mockImplementation(refuse);
}

export function fakeExecutableLookup(
    path: string | null | ((name: string) => string | null | undefined),
): Mock<typeof executables.sync> {
    const locate = executables.sync;
    /**
    Stand in for which.sync.

    @returns one path, all paths, or null, as which.sync does.
    */
    const lookUp = (name: string, options?: executables.Options): string | string[] | null => {
        const found = typeof path === 'function' ? path(name) : path;
        if (found === undefined || name === GIT_PROGRAM) return locate(name, options);
        return options?.all === true ? [found].filter((each) => each !== null) : found;
    };
    return spyOn(executables, 'sync').mockImplementation(lookUp as typeof executables.sync);
}

/**
Point the package assets at a folder of the test, so the code under test lists and reads its files as the files that
gspot ships, and point them back on dispose. Bun replaces the bindings of the loaded module, so the module itself and
each module that imports it read the new folder.
*/
export async function fakePackageFolder(folder: string): Promise<AsyncDisposable> {
    const shipped = { ...assets };
    await mock.module('#cli/system/package/assets.ts', () => ({ ...shipped, packageFolder: folder }));
    return {
        [Symbol.asyncDispose]: async () => {
            await mock.module('#cli/system/package/assets.ts', () => shipped);
        },
    };
}
