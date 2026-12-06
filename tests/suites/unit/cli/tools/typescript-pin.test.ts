import { test, expect } from 'bun:test';
import { getTool } from '#cli/manifests/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import { listPackagePins } from '#cli/tools/pins.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { TYPESCRIPT_PIN_CASES } from '#tests/config/tools/installers.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.each([...TYPESCRIPT_PIN_CASES])(
    'the tool project pins the TypeScript of the project for $name: $isProjectPin',
    async ({ files, untracked, isProjectPin }) => {
        await using sandbox = await createGitSandbox({ ...files, 'gspot.toml': buildSandboxSettings(['typescript']) });
        const tracked = ['gspot.toml', ...Object.keys(files)].filter(
            (path) => !(untracked as readonly string[]).includes(path),
        );
        runGitStep(sandbox.path, ['add', '--', ...tracked]);
        const session = await openSession(sandbox.path);
        const expected = isProjectPin ? '6.0.3' : getTool(readConfigurations().values(), 'tsc').version;
        expect(listPackagePins(session.toolConfigurations).npm['typescript']).toBe(expected);
        const [planned] = planChecks(session, { stage: 'push', only: ['typescript/tsc'] });
        expect(planned?.tool?.version).toBe(expected);
    },
);
