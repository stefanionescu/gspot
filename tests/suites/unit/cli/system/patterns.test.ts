import { test, expect } from 'bun:test';
import { buildPathMatcher, escapeGlobLiteral, buildIgnoreMatcher, buildFilenameMatcher } from '#cli/system/patterns.ts';

test('a path selector crosses folders with ** and negates with !', () => {
    const isSelected = buildPathMatcher(['scripts/**', '!scripts/vendor/**']);
    expect(isSelected('scripts/a/b.sh')).toBe(true);
    expect(isSelected('scripts/vendor/x.sh')).toBe(false);
    expect(isSelected('scripts/line\nbreak.sh')).toBe(true);
    expect(isSelected('scripts/vendor/line\nbreak.sh')).toBe(false);
});

test('a path selector reads a leading !( as an extglob, not as an exclusion', () => {
    const isSelected = buildPathMatcher(['!(generated)/**']);
    expect(isSelected('source/a.ts')).toBe(true);
    expect(isSelected('generated/a.ts')).toBe(false);
});

test('a filename glob that names a folder matches the whole path', () => {
    const isNamed = buildFilenameMatcher(['deno.json', '**/supabase/config.toml']);
    expect(isNamed('supabase/config.toml')).toBe(true);
    expect(isNamed('app/supabase/config.toml')).toBe(true);
    expect(isNamed('config.toml')).toBe(false);
    expect(isNamed('supabase/other.toml')).toBe(false);
});

test.each([
    ['[ui]', 'u'],
    ['{a,b}', 'b'],
    ['!config', 'config'],
    ['a+(b)', 'abb'],
    ['question?', 'questions'],
    ['"sample"', 'sample'],
    ['"*"', '*'],
    [String.raw`a\\b`, String.raw`a\b`],
])('a literal %s does not select %s', (literal, neighbor) => {
    const isMatch = buildPathMatcher([`${escapeGlobLiteral(literal)}/**/*.ts`]);
    expect(isMatch(`${literal}/source/main.ts`)).toBe(true);
    expect(isMatch(`${neighbor}/source/main.ts`)).toBe(false);
    expect(isMatch(`${literal}/source/style.css`)).toBe(false);
});

test.each([
    ['a|b', 'b'],
    ['@(a|b)', 'b'],
    ['a*b', 'acb'],
    ['a?b', 'acb'],
])('a literal ignore for %s leaves %s visible', (literal, sibling) => {
    const isIgnored = buildIgnoreMatcher([`app/${escapeGlobLiteral(literal)}`]);
    expect(isIgnored(`app/${literal}/example.sql`)).toBe(true);
    expect(isIgnored(`app/${sibling}/example.sql`)).toBe(false);
});
