import { test, expect } from 'bun:test';
import { toolsSchema } from '#cli/schemas/settings/tools.ts';
import { commitlintSchema } from '#cli/schemas/settings/rules.ts';

test('the tools table describes its own copy of a tool schema that another module defines', () => {
    expect(toolsSchema.shape.commitlint.description).toContain('Options that gspot writes');
    expect(commitlintSchema.meta()?.description ?? '').not.toContain('Options that gspot writes');
});
