// A rename moves the entry of the object to its new name.
export function moveEntry<Value>(entries: Map<string, Value> | undefined, name: string, renamed: string): void {
    const value = entries?.get(name);
    if (entries === undefined || value === undefined) return;
    entries.delete(name);
    entries.set(renamed, value);
}
