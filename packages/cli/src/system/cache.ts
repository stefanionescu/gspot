import { realpathSync } from 'node:fs';
import { GspotError } from '#cli/system/errors.ts';
import type { RunCache } from '#cli/types/system.ts';
import { readUnlessMissing } from '#cli/system/paths.ts';

export function openRunCache(folder: string): RunCache {
    const root = readUnlessMissing(() => realpathSync(folder));
    if (root === undefined)
        throw new GspotError('filesystem', `The folder ${folder} is missing. Check the path and try again.`);
    return { root, sources: new Map(), texts: new WeakMap(), values: new Map() };
}

/**
Calculate a value once for each key and id in a run cache. A rejected promise stays, so later calls share its failure.
*/
export function remember<Value>(cache: RunCache, key: symbol, id: unknown, compute: () => Value): Value {
    let values = cache.values.get(key);
    if (values === undefined) {
        values = new Map();
        cache.values.set(key, values);
    }
    if (!values.has(id)) values.set(id, compute());
    return values.get(id) as Value;
}
