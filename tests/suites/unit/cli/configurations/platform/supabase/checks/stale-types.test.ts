import { test, expect } from 'bun:test';
import { buildProcessResult } from '#tests/setup/system/processes.ts';
import { prepareSupabaseStaleTypes } from '#tests/setup/cli/supabase.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SUPABASE_DATABASE_NOTE } from '#cli/config/configurations/supabase.ts';
import { STOPPED_DATABASE_OUTPUTS } from '#tests/config/configurations/platform/supabase.ts';

test.each([...STOPPED_DATABASE_OUTPUTS])(
    'a stopped local database leaves supabase/stale-types missing with the fix, as CLI $cli prints it',
    async ({ result }) => {
        await using sandbox = await createGitSandbox({});
        using supabase = await prepareSupabaseStaleTypes(
            sandbox.path,
            { gen: buildProcessResult(result) },
            { typesText: '' },
        );
        expect(await supabase.runCheck()).toMatchObject({ status: 'missing', note: SUPABASE_DATABASE_NOTE });
    },
);
