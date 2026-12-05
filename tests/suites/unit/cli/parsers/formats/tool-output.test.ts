import { test, expect } from 'bun:test';
import type { GspotError } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';

test('tool output that is not JSON throws a tool error, which a command outside a check prints', () => {
    expect(() => parseToolOutput('mise', '[{"version": "3.12.0"')).toThrow(
        matchFields<GspotError>({ name: 'GspotError', code: 'tool' }),
    );
});
