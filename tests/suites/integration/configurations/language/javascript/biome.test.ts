import { test } from 'bun:test';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { BIOME_SAMPLE, ESLINT_SANDBOX } from '#tests/config/integration/javascript.ts';

const installedSandbox = createSharedSandbox({ ...ESLINT_SANDBOX, level: 'all' });

test('Biome reports the nested conditions in count and accepts a single condition', async () => {
    await assertCheckSample(installedSandbox(), BIOME_SAMPLE, runCheckOnChanges);
});
