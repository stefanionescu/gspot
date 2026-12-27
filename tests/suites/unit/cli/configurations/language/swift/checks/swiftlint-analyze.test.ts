import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { isMacos } from '#tests/setup/system/platform.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { getBuiltInCheck } from '#tests/setup/cli/checks.ts';
import { prepareSwiftCheck } from '#tests/setup/cli/swift.ts';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { planSwiftBuild } from '#cli/configurations/language/swift/checks/cache.ts';
import { ANALYZER_EXIT_CASES } from '#tests/config/configurations/language/swift.ts';

test.skipIf(!isMacos).each([...ANALYZER_EXIT_CASES])(
    'analyzer: build exit $buildCode and analyzer exit $analyzerCode report the failed stage',
    async ({ buildCode, analyzerCode, stage }) => {
        await using sandbox = await createGitSandbox({});
        await using resources = new AsyncDisposableStack();
        await using prepared = await prepareSwiftCheck(sandbox, 'swift/swiftlint-analyze');
        resources.use(
            fakeCommands()
                .mockResolvedValueOnce({ code: buildCode, stdout: '', stderr: '', end: 'exited', duration: 1 })
                .mockResolvedValue({ code: analyzerCode, stdout: '', stderr: '', end: 'exited', duration: 1 }),
        );
        const rejection = await captureRejection(
            getBuiltInCheck('swift/swiftlint-analyze')(prepared.session, prepared.planned),
        );
        expect(rejection).toMatchObject({ name: 'CheckStop' });
        expect(rejection.message).toMatch(new RegExp(String.raw`\b${stage}\b.+\b7\b`, 'u'));
    },
);

test.skipIf(!isMacos)(
    'analyzer: swift/swiftlint-analyze removes the old compiler files, so its compiler log lists every file',
    async () => {
        using resources = new DisposableStack();

        await using sandbox = await createGitSandbox({});

        await using prepared = await prepareSwiftCheck(sandbox, 'swift/swiftlint-analyze');

        const planned = prepared.planned;
        const plan = planSwiftBuild(prepared.session, planned);
        if (plan.kind !== 'package') throw new Error('Expected a Swift package build.');
        const compilerState = join(plan.scratch, 'state');
        await mkdir(plan.scratch, { recursive: true });
        await writeFile(compilerState, 'incremental');
        resources.use(
            fakeCommands()
                .mockResolvedValueOnce({
                    code: 0,
                    stdout: 'complete compiler log',
                    stderr: '',
                    end: 'exited',
                    duration: 1,
                })
                .mockResolvedValue({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 }),
        );

        expect(await getBuiltInCheck('swift/swiftlint-analyze')(prepared.session, planned)).toStrictEqual([]);
        expect(existsSync(compilerState)).toBe(false);
        expect(await readFile(plan.log, 'utf8')).toBe('complete compiler log\n');
    },
);
