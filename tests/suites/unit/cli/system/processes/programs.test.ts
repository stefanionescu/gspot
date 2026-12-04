import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { dirname, delimiter } from 'node:path';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { findProgramCommand } from '#cli/system/processes/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('pnpm starts from outside the repository, not from its node_modules/.bin', async () => {
    await using sandbox = await createGitSandbox({});
    await using outside = await testdir();
    const committed = await writeProgramCommand(sandbox.path, 'node_modules/.bin/pnpm', 'fakes/tool');
    const installed = await writeProgramCommand(outside.path, 'bin/pnpm', 'fakes/tool');
    const previous = process.cwd();
    process.chdir(sandbox.path);
    try {
        const [program = '', ...commandArguments] =
            findProgramCommand(['pnpm', '--version'], { PATH: [committed, installed].join(delimiter) }) ?? [];
        expect(dirname(program)).toBe(installed);
        expect(commandArguments).toEqual(['--version']);
    } finally {
        process.chdir(previous);
    }
});
