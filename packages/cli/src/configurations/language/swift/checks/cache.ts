import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { readBytes } from '#cli/system/files/reads.ts';
import { sep, join, posix, relative } from 'node:path';
import type { PlannedCheck } from '#cli/types/engine.ts';
import { setTimeout as delay } from 'node:timers/promises';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { readCacheFolder } from '#cli/system/environment.ts';
import { CheckStop, GspotError } from '#cli/system/errors.ts';
import { PACKAGE_SWIFT } from '#cli/config/parsers/projects.ts';
import type { Files, FileContents } from '#cli/types/system.ts';
import { openFiles, walkFiles } from '#cli/system/files/open.ts';
import { isProcessRunning } from '#cli/system/processes/stop.ts';
import type { SwiftBuildPlan, SwiftBuildSetup } from '#cli/types/configurations/language.ts';
import { rmSync, statSync, lstatSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { MODE_BITS, PRIVATE_FILE, PRIVATE_FOLDER, MISSING_TRACKED_FILE_MESSAGE } from '#cli/config/system.ts';

import {
    BUILD_LOG,
    BUILD_LOCK,
    SWIFT_PROGRAM,
    CODE_SIGNING_OFF,
    DERIVED_DATA_FLAG,
    ROOT_BUILD_FOLDER,
    SCRATCH_PATH_FLAG,
    XCODE_INDEX_STORE,
    XCODE_SCHEME_FLAG,
    XCODE_TEST_ACTION,
    SWIFT_TEST_COMMAND,
    SWIFT_BUILD_FOLDER,
    XCODE_PROJECT_FLAG,
    XCODEBUILD_PROGRAM,
    BUILD_SOURCE_FOLDER,
    DERIVED_DATA_FOLDER,
    PACKAGE_INDEX_STORE,
    SCOPE_FOLDER_PREFIX,
    SWIFT_BUILD_COMMANDS,
    XCODE_SCHEME_MESSAGE,
    XCODE_WORKSPACE_FLAG,
    NO_SWIFT_PROJECT_NOTE,
    PACKAGE_SCRATCH_FOLDER,
    XCODE_DESTINATION_FLAG,
    XCODE_WORKSPACE_SUFFIX,
    BUILD_LOCK_WAIT_MILLISECONDS,
} from '#cli/config/configurations/swift/build.ts';

function readBuildSources(root: string, paths: string[]): Map<string, FileContents> {
    const source = openFiles(root);
    const wantedFiles = new Map<string, FileContents>();
    for (const file of paths) {
        let mode: number;
        try {
            mode = statSync(source.readCanonicalPath(file)).mode & MODE_BITS;
        } catch (error) {
            if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
            throw new GspotError(
                'filesystem',
                MISSING_TRACKED_FILE_MESSAGE.replace('{path}', () => file),
                { cause: error },
            );
        }
        wantedFiles.set(`${BUILD_SOURCE_FOLDER}/${file}`, { bytes: readBytes(root, file), mode });
    }
    return wantedFiles;
}

function deleteStaleSources(folder: string, files: Files, wantedFiles: Map<string, FileContents>): void {
    const wantedFolders = new Set(
        wantedFiles.keys().flatMap((path) => {
            const slash = path.lastIndexOf('/');
            return listEnclosingFolders(slash === -1 ? '' : path.slice(0, slash));
        }),
    );
    const empty: string[] = [];
    walkFiles(files, BUILD_SOURCE_FOLDER, (path) => {
        const stats = lstatSync(join(folder, path));
        if (stats.isDirectory()) {
            if (!wantedFolders.has(path)) empty.push(path);
            return true;
        }
        if (!stats.isSymbolicLink() && wantedFiles.has(path)) return false;
        files.deleteFile(path);
        return false;
    });
    const deepestFirst = empty.toSorted((left, right) => right.length - left.length);
    for (const emptyFolder of deepestFirst) files.deleteFolder(emptyFolder);
}

function openBuildCache(folder: string): Files {
    const home = readCacheFolder();
    mkdirSync(home, { recursive: true, mode: PRIVATE_FOLDER });
    const folderPath = relative(home, folder);
    openFiles(home).createPrivateFolder(sep === '/' ? folderPath : folderPath.split(sep).join('/'));
    return openFiles(folder);
}

function createBuildLock(path: string): Disposable | undefined {
    try {
        writeFileSync(path, String(process.pid), { flag: 'wx', mode: PRIVATE_FILE });
        return {
            [Symbol.dispose]: () => {
                rmSync(path, { force: true });
            },
        };
    } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
        return undefined;
    }
}

function readRepositoryCacheFolder(root: string): string {
    const canonicalRoot = realpathSync(root);
    const digest = createHash('sha256').update(canonicalRoot).digest('hex');
    return join(readCacheFolder(), digest);
}

/**
Hold the lock of a build folder, so a commit and a push never rewrite the sources of each other. Remove a lock whose
process stopped.
*/
export async function acquireBuildLock(folder: string, cancelSignal: AbortSignal | undefined): Promise<Disposable> {
    const files = openBuildCache(folder);
    const path = join(folder, BUILD_LOCK);
    let lock = createBuildLock(path);
    while (lock === undefined) {
        const owner = files.read(BUILD_LOCK);
        if (owner !== undefined && isProcessRunning(Number(owner.bytes.toString('utf8'))))
            await delay(BUILD_LOCK_WAIT_MILLISECONDS, undefined, { signal: cancelSignal });
        else rmSync(path, { force: true });
        lock = createBuildLock(path);
    }
    return lock;
}

export function planSwiftBuild(session: Session, planned: PlannedCheck): SwiftBuildPlan {
    const folder = join(
        readRepositoryCacheFolder(session.toolsRoot),
        SWIFT_BUILD_FOLDER,
        planned.scope.path === ''
            ? ROOT_BUILD_FOLDER
            : `${SCOPE_FOLDER_PREFIX}${Buffer.from(planned.scope.path).toString('hex')}`,
    );
    const log = join(folder, BUILD_LOG);
    const {
        xcode_project: project,
        xcode_scheme: scheme,
        xcode_destination: destination,
    } = getTable(planned.scope.settings, 'swift');
    if (project === undefined) {
        if (
            session.repository.files.every(
                ({ path }) =>
                    path !== (planned.scope.path === '' ? PACKAGE_SWIFT : `${planned.scope.path}/${PACKAGE_SWIFT}`),
            )
        )
            throw new CheckStop('skipped', NO_SWIFT_PROJECT_NOTE);
        const scratch = join(folder, PACKAGE_SCRATCH_FOLDER);
        return {
            folder,
            log,
            kind: 'package',
            scratch,
            store: join(scratch, PACKAGE_INDEX_STORE),
            commandArguments: [SWIFT_PROGRAM, ...SWIFT_BUILD_COMMANDS.package, SCRATCH_PATH_FLAG, scratch],
            testArguments: [SWIFT_PROGRAM, ...SWIFT_TEST_COMMAND, SCRATCH_PATH_FLAG, scratch],
        };
    }
    if (scheme === undefined) throw new GspotError('settings', XCODE_SCHEME_MESSAGE);
    const container = project.endsWith(XCODE_WORKSPACE_SUFFIX) ? XCODE_WORKSPACE_FLAG : XCODE_PROJECT_FLAG;
    const products = join(folder, DERIVED_DATA_FOLDER);
    const target = [
        container,
        posix.relative(planned.scope.path, project),
        XCODE_SCHEME_FLAG,
        scheme,
        XCODE_DESTINATION_FLAG,
        destination,
        DERIVED_DATA_FLAG,
        products,
        CODE_SIGNING_OFF,
    ];
    return {
        kind: 'xcode',
        folder,
        log,
        store: join(products, XCODE_INDEX_STORE),
        commandArguments: [XCODEBUILD_PROGRAM, ...SWIFT_BUILD_COMMANDS.xcode, ...target],
        testArguments: [XCODEBUILD_PROGRAM, XCODE_TEST_ACTION, ...target],
    };
}

export function prepareBuild(root: string, files: TrackedFile[], folder: string): SwiftBuildSetup {
    const cache = openBuildCache(folder);
    const wantedFiles = readBuildSources(
        root,
        files.map((file) => file.path),
    );
    deleteStaleSources(folder, cache, wantedFiles);
    cache.createPrivateFolder(BUILD_SOURCE_FOLDER);
    for (const [path, next] of wantedFiles) {
        const cached = cache.read(path);
        if (!isDeepStrictEqual(cached, next)) cache.write(path, next);
    }
    return { files: cache, source: join(folder, BUILD_SOURCE_FOLDER) };
}
