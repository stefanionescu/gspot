import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { fixLayoutEdits } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';

import {
    FUNCTION_REWRITES_REFUSED,
    FUNCTION_REWRITES_ACCEPTED,
} from '#tests/config/configurations/database/postgres/rewrite.ts';

const MIGRATION = 'migrations/1_change.sql';

test.each([
    ...FUNCTION_REWRITES_ACCEPTED.map((sample) => ({ ...sample, written: true })),
    ...FUNCTION_REWRITES_REFUSED.map((sample) => ({ ...sample, written: false })),
])(
    'a layout fix writes a function with $name only when Postgres reads it the same',
    async ({ before, after, written }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['postgres']),
            [MIGRATION]: before,
        });
        using session = await openSession(sandbox.path);
        const changed = await fixLayoutEdits(
            { ...session, generation: CHECK_GENERATION },
            planSandboxCheck(session, 'postgres/statement-layout'),
            [
                ({ text }) => [
                    { rule: 'function-layout', message: '', range: { start: 0, end: text.length }, form: after },
                ],
            ],
            'same',
        );
        expect(changed).toStrictEqual(written ? [MIGRATION] : []);
        expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(written ? after : before);
    },
);
