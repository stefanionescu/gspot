import { test } from 'bun:test';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { DOTENV_LINTER_SAMPLE } from '#tests/config/integration/general.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';

const installedSandbox = createSharedSandbox({
    install: false,
    configurations: ['secrets'],
    files: { '.env.example': 'PORT=3000\n' },
});

test('secrets/dotenv-linter reports .env.example and passes after the fix', async () => {
    await assertCheckSample(installedSandbox(), DOTENV_LINTER_SAMPLE, runCheckOnChanges);
});
