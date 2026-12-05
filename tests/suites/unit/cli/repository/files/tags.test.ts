import { test, expect } from 'bun:test';
import { listPathTags } from '#cli/repository/files/tags.ts';
import { DOCKERFILE_TAG_CASES } from '#tests/config/repository/files.ts';

test.each([...DOCKERFILE_TAG_CASES])('$path takes the dockerfile tag: $isTagged', ({ path, isTagged }) => {
    expect(listPathTags(path).includes('dockerfile')).toBe(isTagged);
});
