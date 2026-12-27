import { test, expect } from 'bun:test';
import type { GspotError } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { JSON_KEY_REMOVAL } from '#tests/config/parsers/formats.ts';
import { openJsonFile, parseJsonFile } from '#cli/parsers/formats/json.ts';

test('a JSON syntax error names its line and column in package.json', () => {
    expect(() => parseJsonFile('package.json', '{')).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'parse',
            message: expect.stringContaining('package.json:1:2') as string,
        }),
    );
});

test('a JSON file may begin with one byte order mark', () => {
    expect(parseJsonFile('example.json', '\u{FEFF}{"name":"project"}')).toStrictEqual({ name: 'project' });
    const file = openJsonFile('example.json', '\u{FEFF}{"name":"project"}');
    file.set(['name'], 'renamed');
    expect(file.getText()).toBe('\u{FEFF}{"name":"renamed"}');
});

test('removing a JSON key leaves the one-line array before it as written', () => {
    const file = openJsonFile('package.json', JSON_KEY_REMOVAL.text);
    file.set(['stylelint'], undefined);
    expect(file.getText()).toBe(JSON_KEY_REMOVAL.removed);
});

test('the JSON editor reads a nested key after each edit without changing its sibling', () => {
    const file = openJsonFile('package.json', '{"scripts":{"test":"bun test","check":"gspot check"}}');
    expect(file.getValue(['scripts', 'test'])).toBe('bun test');
    file.set(['scripts', 'test'], 'bun test unit');
    expect(file.getValue(['scripts', 'test'])).toBe('bun test unit');
    file.set(['scripts', 'test'], undefined);
    expect(file.getValue(['scripts', 'test'])).toBeUndefined();
    expect(file.getValue(['scripts'])).toEqual({ check: 'gspot check' });
});
