import { test } from 'bun:test';
import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { WEB_TSCONFIG, REACT_SAMPLE, CLEAN_COMPONENT } from '#tests/config/integration/components.ts';

const installedSandbox = createSharedSandbox({
    ...({
        configurations: ['typescript', 'react-dom'],
        json: { 'tsconfig.json': WEB_TSCONFIG },
        files: { 'src/Greeting.tsx': CLEAN_COMPONENT },
    } as const),
    dependencies: {
        '@types/react': SANDBOX_PACKAGES['@types/react'],
        react: SANDBOX_PACKAGES.react,
        'react-dom': SANDBOX_PACKAGES['react-dom'],
    },
});

test('javascript/eslint reports react-hooks/rules-of-hooks and passes after the fix', async () => {
    await assertCheckSample(installedSandbox(), REACT_SAMPLE, runCheckOnChanges);
});
