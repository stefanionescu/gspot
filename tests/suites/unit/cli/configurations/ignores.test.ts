import { test, expect } from 'bun:test';
import { convertIgnoreSections } from '#cli/configurations/ignores.ts';
import { IGNORE_SYNTAX_CASES, IGNORE_SYNTAX_SECTIONS } from '#tests/config/configurations/shared.ts';

test.each([...IGNORE_SYNTAX_CASES])('the $syntax ignore list holds what its tools read as gspot does', (sample) => {
    const sections = convertIgnoreSections(IGNORE_SYNTAX_SECTIONS, sample.syntax);
    expect(sections.map(({ patterns }) => patterns)).toStrictEqual(sample.patterns.map((patterns) => [...patterns]));
});
