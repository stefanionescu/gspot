export function findValueAt(value: unknown, keys: ReadonlyArray<string | number>): unknown {
    let node = value;
    for (const key of keys) {
        if (node === null || typeof node !== 'object' || !Object.hasOwn(node, key)) return undefined;
        node = (node as Record<string, unknown>)[key];
    }
    return node;
}

// Parsers represent dates and arrays as objects too. Neither holds a table of named settings.
export function isTable(value: unknown): value is Record<string, unknown> {
    if (typeof value !== 'object' || value === null) return false;
    return !Array.isArray(value) && !(value instanceof Date);
}

export function normalizeTables(value: unknown): unknown {
    if (Array.isArray(value)) return value.map((element) => normalizeTables(element));
    if (!isTable(value)) return value;
    const table = Object.fromEntries<unknown>(
        Object.entries(value).map(([key, child]) => [key, normalizeTables(child)]),
    );
    Object.setPrototypeOf(table, null);
    return table;
}

/**
Join the tables that the configurations export. Object spread lets the later of two equal keys replace the earlier one
in silence, so a repeated key stops the program here.
*/
export function joinTables<Entry>(
    tables: ReadonlyArray<Readonly<Record<string, Entry>>>,
): Readonly<Record<string, Entry>> {
    const entries = tables.flatMap((table) => Object.entries(table));
    const names = new Set<string>();
    for (const [key] of entries) {
        if (names.has(key)) throw new Error(`Two registry tables hold ${key}.`);
        names.add(key);
    }
    return Object.fromEntries(entries);
}

export function getRequired<Key, Value>(map: ReadonlyMap<Key, Value | undefined>, key: Key, label: string): Value {
    const value = map.get(key);
    if (value === undefined) throw new Error(`Missing ${label}: ${String(key)}.`);
    return value;
}
