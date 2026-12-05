import { test } from 'bun:test';
import { assertCheckSample } from '#tests/setup/cli/samples.ts';
import { shareInstalledSandbox } from '#tests/setup/sandboxes/create.ts';
import { SUPABASE_CASES, SUPABASE_SANDBOX } from '#tests/config/integration/sql.ts';

const installedSandbox = shareInstalledSandbox(SUPABASE_SANDBOX);

test.each([...SUPABASE_CASES])('$check reports $expected.file and passes after the fix', async (sample) => {
    await assertCheckSample(installedSandbox(), sample);
});
