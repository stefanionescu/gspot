import { hash } from 'node:crypto';
import { GspotError } from '#cli/system/errors.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { OWNER_WRITABLE_FILE } from '#cli/config/system.ts';
import { openJsonFile } from '#cli/parsers/formats/json.ts';
import { decodeUtf8File } from '#cli/system/files/reads.ts';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import { isSameContents } from '#cli/system/files/bounded.ts';
import { deleteEmptyFolders } from '#cli/system/files/open.ts';
import { openTomlFile } from '#cli/parsers/formats/toml/edit.ts';
import { isGspotOwned } from '#cli/repository/files/ownership.ts';
import type { EditableFile } from '#cli/types/parsers/formats.ts';
import type { FileSystem, FileContents } from '#cli/types/system.ts';
import { readGspotGeneratedPatterns } from '#cli/repository/git/attributes.ts';
import { TOML_EXTENSION, LEADING_NEWLINE } from '#cli/config/parsers/formats.ts';
import { replaceBlock, findBlockSpan } from '#cli/parsers/formats/managed-blocks.ts';
import type { WritePlan, ManagedKeys, ReplacementRequest } from '#cli/types/repository.ts';
import { TOML_BARE_KEY, EMPTY_JSON_TEXT, TRAILING_BLANK_LINE } from '#cli/config/repository/files.ts';

function openManagedKeysFile(path: string, onDisk: FileContents | undefined, keys: ManagedKeys['keys']): EditableFile {
    const text = onDisk === undefined ? undefined : decodeUtf8File(path, onDisk.bytes);
    if (path.endsWith(TOML_EXTENSION)) {
        const headers = new Set(
            keys
                .filter(({ keyPath, value }) => value !== undefined && keyPath.length > 1)
                .map(({ keyPath }) =>
                    keyPath
                        .slice(0, -1)
                        .map((name) =>
                            typeof name === 'string' && TOML_BARE_KEY.test(name) ? name : JSON.stringify(name),
                        )
                        .join('.'),
                ),
        );
        const contents = text ?? [...headers].map((header) => `[${header}]\n`).join('\n');
        return openTomlFile(path, contents);
    }
    return openJsonFile(path, text ?? EMPTY_JSON_TEXT);
}

function planBlockRemoval(path: string, onDisk: FileContents): WritePlan {
    const text = decodeUtf8File(path, onDisk.bytes);
    const span = findBlockSpan(path, text);
    if (span === undefined) return { path, after: onDisk, status: 'unchanged' };
    const before = text.slice(0, span.start).replace(TRAILING_BLANK_LINE, '$1');
    const after = text.slice(span.end);
    const next = before === '' ? after.replace(LEADING_NEWLINE, '') : before + after;
    if (next === '') return { path, status: 'changed' };
    return { path, after: { bytes: Buffer.from(next), mode: onDisk.mode }, status: 'changed' };
}

function assertWritablePlans(plans: WritePlan[]): void {
    const conflicts = plans.filter((plan) => plan.status === 'refused').map((plan) => plan.path);
    if (conflicts.length > 0)
        throw new GspotError(
            'writing',
            `gspot did not overwrite these files: ${conflicts.join(', ')}. Move them aside, then run the command again.`,
        );
    const destinations = new Set<string>();
    for (const { path } of plans) {
        if (destinations.has(path))
            throw new GspotError('writing', `Multiple writes target ${path}. Choose a different destination.`);
        destinations.add(path);
    }
    for (const path of destinations) {
        const conflict = listEnclosingFolders(path)
            .slice(1)
            .find((parent) => destinations.has(parent));
        if (conflict !== undefined)
            throw new GspotError(
                'writing',
                `${conflict} cannot hold both a file and ${path}. Choose a different destination.`,
            );
    }
}

export function planManagedKeys(fileSystem: FileSystem, path: string, keys: ManagedKeys['keys']): WritePlan {
    const onDisk = fileSystem.read(path);
    const document = openManagedKeysFile(path, onDisk, keys);
    const before = onDisk === undefined ? '' : document.getText();
    for (const field of keys) document.set(field.keyPath, field.value);
    const updated = document.getText();
    const text = path.endsWith(TOML_EXTENSION) && !updated.endsWith('\n') ? `${updated}\n` : updated;
    return {
        path,
        after: { bytes: Buffer.from(text), mode: onDisk?.mode ?? OWNER_WRITABLE_FILE },
        status: text === before ? 'unchanged' : 'changed',
    };
}

export function planReplacements(fileSystem: FileSystem, requests: ReplacementRequest[]): WritePlan[] {
    const generatedPatterns = readGspotGeneratedPatterns(fileSystem);
    return requests.map(({ path, next, previous }): WritePlan => {
        const onDisk = fileSystem.read(path);
        const hasLaterEdit = previous !== undefined && !isSameContents(onDisk, previous);
        const hasUnreviewedContents = onDisk !== undefined && previous === undefined && !isSameContents(onDisk, next);
        if (!isGspotOwned(path, fileSystem, generatedPatterns) && (hasLaterEdit || hasUnreviewedContents))
            return { path, after: next, status: 'refused' };
        return {
            path,
            after: next,
            status: isSameContents(onDisk, next) ? 'unchanged' : 'changed',
        };
    });
}

export function planBlock(fileSystem: FileSystem, path: string, body: string): WritePlan {
    const onDisk = fileSystem.read(path);
    const text = onDisk === undefined ? '' : decodeUtf8File(path, onDisk.bytes);
    const nextText = replaceBlock(path, text, body);
    const next = {
        bytes: Buffer.from(nextText),
        mode: onDisk?.mode ?? OWNER_WRITABLE_FILE,
    };
    return { path, after: next, status: isSameContents(onDisk, next) ? 'unchanged' : 'changed' };
}

export function planRemovals(
    fileSystem: FileSystem,
    paths: string[],
    previous?: ReadonlyMap<string, unknown>,
): WritePlan[] {
    const generatedPatterns = readGspotGeneratedPatterns(fileSystem);
    return paths.map((path): WritePlan => {
        const onDisk = fileSystem.readKeepingLinks(path);
        if (onDisk === undefined) return { path, status: 'unchanged' };
        const isOwned = isGspotOwned(path, fileSystem, generatedPatterns);
        if (
            previous?.has(path) === true &&
            (!isOwned || onDisk.isSymlink === true || `sha256:${hash('sha256', onDisk.bytes)}` !== previous.get(path))
        )
            return { path, status: 'refused' };
        if (isOwned) return { path, status: 'changed' };
        return planBlockRemoval(path, onDisk);
    });
}

export function writePlans(fileSystem: FileSystem, plans: WritePlan[]): void {
    assertWritablePlans(plans);
    const written: string[] = [];
    for (const { path, after, status } of plans) {
        if (status !== 'changed') continue;
        try {
            if (after === undefined) {
                fileSystem.deleteFile(path);
                written.push(path);
                deleteEmptyFolders(fileSystem, path);
            } else {
                fileSystem.write(path, after);
                written.push(path);
            }
        } catch (error) {
            if (!(error instanceof Error)) throw error;
            const saved = written.length === 0 ? 'No files were written.' : `Already changed ${written.join(', ')}.`;
            throw new GspotError(
                'writing',
                `${saved} Could not finish ${path}. ${error.message} Fix the problem and run ${GSPOT_INSTALL}.`,
                { cause: error },
            );
        }
    }
}
