import { test } from 'bun:test';
import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { VUE_CASES, VUE_SANDBOX } from '#tests/config/integration/components.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';

const installedSandbox = createSharedSandbox({
    ...VUE_SANDBOX,
    dependencies: { vue: SANDBOX_PACKAGES.vue },
});

test.each([...VUE_CASES])('$check reports $expected.rule and passes after the fix', async (sample) => {
    await assertCheckSample(installedSandbox(), sample, runCheckOnChanges);
});
