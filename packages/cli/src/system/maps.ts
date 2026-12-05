export function getRequired<Key, Value>(map: ReadonlyMap<Key, Value | undefined>, key: Key, label: string): Value {
    const value = map.get(key);
    if (value === undefined) throw new Error(`Missing ${label}: ${String(key)}.`);
    return value;
}
