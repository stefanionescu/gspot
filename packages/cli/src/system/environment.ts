import { homedir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { GspotError } from '#cli/system/errors.ts';
import { CACHE_FOLDER_NAME, CACHE_FOLDER_MESSAGE } from '#cli/config/system.ts';

// The live variables of this process. Every other module reads them here, so this file is the one place that names
// process.env.
export const environment = process.env;

function readSystemCacheFolder(): string | undefined {
    if (process.platform === 'win32') return process.env['LOCALAPPDATA'];
    return process.platform === 'darwin' ? join(homedir(), 'Library', 'Caches') : join(homedir(), '.cache');
}

/**
Build the environment for tool processes. Merge Windows names that differ only in case, and keep their spelling.
*/
export function buildSpawnEnvironment(overrides?: Record<string, string | undefined>): Record<string, string> {
    const variables = new Map<string, [string, string]>();
    const pairs = Object.entries(process.env);
    if (overrides !== undefined) pairs.push(...Object.entries(overrides));
    for (const [key, value] of pairs) {
        const name = process.platform === 'win32' ? key.toUpperCase() : key;
        if (value === undefined) variables.delete(name);
        else variables.set(name, [key, value]);
    }
    return Object.fromEntries(variables.values());
}

export function readCacheFolder(): string {
    const xdgCacheHome = process.env['XDG_CACHE_HOME'] ?? '';
    // The XDG Base Directory specification ignores an empty or relative value.
    const cache = isAbsolute(xdgCacheHome) ? xdgCacheHome : readSystemCacheFolder();
    if (cache === undefined || !isAbsolute(cache)) throw new GspotError('filesystem', CACHE_FOLDER_MESSAGE);
    return join(cache, CACHE_FOLDER_NAME);
}
