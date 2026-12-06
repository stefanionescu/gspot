import { test } from 'bun:test';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { SUPABASE_CASES, SUPABASE_SANDBOX } from '#tests/config/integration/sql.ts';

const installedSandbox = createSharedSandbox(SUPABASE_SANDBOX);

test.each([...SUPABASE_CASES])('$check reports $expected.file and passes after the fix', async (sample) => {
    await assertCheckSample(installedSandbox(), sample, runCheckOnChanges);
});
