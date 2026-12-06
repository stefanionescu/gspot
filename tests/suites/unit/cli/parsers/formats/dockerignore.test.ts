import { test, expect } from 'bun:test';
import { listDockerignorePatterns } from '#cli/parsers/formats/dockerignore.ts';

test('a negated .dockerignore line reads its ! before its slashes go, as Docker reads it', () => {
    expect(listDockerignorePatterns('*\n!/src/\n')).toStrictEqual([
        { negated: false, glob: '*' },
        { negated: true, glob: 'src' },
    ]);
});
