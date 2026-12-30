import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { fixLayoutEdits } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';

import {
    BODY_EDIT_SQL,
    BODY_EDIT_CASES,
    BODY_LAYOUT_EDIT,
} from '#tests/config/configurations/database/postgres/lists.ts';
import {
    FUNCTION_REWRITES_REFUSED,
    FUNCTION_REWRITES_ACCEPTED,
} from '#tests/config/configurations/database/postgres/rewrite.ts';

const MIGRATION = 'migrations/1_change.sql';

/**
Fix a migration that holds BODY_EDIT_SQL with one edit of its body, and return the migrations that the fix changed and
the text of the migration after it.
*/
async function fixBodyEdit(written: string, form: string): Promise<{ changed: string[]; text: string }> {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        [MIGRATION]: BODY_EDIT_SQL,
    });
    using session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'postgres/list-layout');
    const start = BODY_EDIT_SQL.indexOf(written);
    const edit = { rule: 'list-layout', message: '', range: { start, end: start + written.length }, form };
    const changed = await fixLayoutEdits(
        { ...session, generation: CHECK_GENERATION },
        planned,
        [() => [edit]],
        'bodies',
    );
    return { changed, text: await readFile(join(sandbox.path, MIGRATION), 'utf8') };
}

test.each([
    ...FUNCTION_REWRITES_ACCEPTED.map((sample) => ({ ...sample, written: true })),
    ...FUNCTION_REWRITES_REFUSED.map((sample) => ({ ...sample, written: false })),
])(
    'a layout fix writes a function with $name only when PostgreSQL reads it the same',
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

test('a layout fix writes an edit that only lays out the code of a body', async () => {
    const { written, form } = BODY_LAYOUT_EDIT;
    const start = BODY_EDIT_SQL.indexOf(written);
    expect(await fixBodyEdit(written, form)).toStrictEqual({
        changed: [MIGRATION],
        text: `${BODY_EDIT_SQL.slice(0, start)}${form}${BODY_EDIT_SQL.slice(start + written.length)}`,
    });
});

test.each([...BODY_EDIT_CASES])('a layout fix leaves a body where $name', async ({ written, form }) => {
    expect(await fixBodyEdit(written, form)).toStrictEqual({ changed: [], text: BODY_EDIT_SQL });
});

test.each(['cancel', 'edit'])('a migration keeps a concurrent change during a layout pass with %s', async (action) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        [MIGRATION]: 'SELECT 1;\n',
    });
    using session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'postgres/list-layout');
    const controller = new AbortController();
    const path = join(sandbox.path, MIGRATION);
    const cancellation = new Error('Aborted');
    const run = fixLayoutEdits(
        { ...session, generation: CHECK_GENERATION, cancelSignal: controller.signal },
        planned,
        [
            async () => {
                if (action === 'cancel') controller.abort(cancellation);
                else await writeFile(path, 'SELECT 2;\n');
                return [{ rule: 'list-layout', message: '', range: { start: 6, end: 7 }, form: '  ' }];
            },
        ],
        'same',
    );
    const result = await captureRejection(run);
    if (action === 'cancel') expect(result).toBe(cancellation);
    else expect(result.message).toBe(`${MIGRATION} changed while the fixer ran. gspot kept your edit.`);
    expect(await readFile(path, 'utf8')).toBe(action === 'cancel' ? 'SELECT 1;\n' : 'SELECT 2;\n');
});
