import { test, expect } from 'bun:test';
import type { SpawnResult } from '#cli/types/system.ts';
import { prepareSupabaseStaleTypes } from '#tests/setup/cli/supabase.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SUPABASE_DATABASE_NOTE } from '#cli/config/configurations/supabase.ts';
import { STOPPED_DATABASE_OUTPUTS } from '#tests/config/configurations/platform/supabase.ts';

test.each([...STOPPED_DATABASE_OUTPUTS])(
    'a stopped local database leaves supabase/stale-types missing with the fix, as CLI $cli prints it',
    async ({ result }) => {
        await using sandbox = await createGitSandbox({});
        const stoppedResult: Partial<SpawnResult> = result;
        using supabase = await prepareSupabaseStaleTypes(
            sandbox.path,
            { gen: { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1, ...stoppedResult } },
            { typesText: '' },
        );
        expect(await supabase.runCheck()).toMatchObject({ status: 'missing', note: SUPABASE_DATABASE_NOTE });
    },
);
