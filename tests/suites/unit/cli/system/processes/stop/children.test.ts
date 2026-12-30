import { join } from 'node:path';
import { testdir } from 'testdirs';
import { readFile } from 'node:fs/promises';
import { test, spyOn, expect } from 'bun:test';
import * as childProcess from 'node:child_process';
import { FAKE_TOOL } from '#tests/setup/system/programs.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { isMacos, isWindows } from '#tests/setup/system/platform.ts';
import { CHILD_TIMEOUT_SECONDS } from '#tests/config/setup/programs.ts';
import { spawnProcess, streamProcess } from '#cli/system/processes/run.ts';
import { STREAM_FAILURE, STOPPED_CAPTURES } from '#tests/config/system.ts';
import type { SpawnResult, CancelableSpawnOptions } from '#cli/types/system.ts';
import { spawnChild, waitForExit, waitForFile, limitCommand } from '#tests/setup/system/processes.ts';

async function stopTool(root: string, ...toolArguments: string[]): Promise<Awaited<ReturnType<typeof spawnProcess>>> {
    using children = spyOn(childProcess, 'spawn');
    const controller = new AbortController();
    const running = spawnProcess(
        [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/processes/sigterm.ts'), ...toolArguments],
        {
            cwd: root,
            cancelSignal: controller.signal,
            timeoutSeconds: CHILD_TIMEOUT_SECONDS,
        },
    );
    const launched = children.mock.results[0];
    if (launched?.type !== 'return' || launched.value.pid === undefined) throw new Error('The stop started no child.');
    const isReady = await waitForFile(join(root, 'ready'));
    controller.abort();
    const result = await running;
    await waitForExit(-launched.value.pid);
    expect(isReady).toBe(true);
    expect(result.end).toBe('canceled');
    return result;
}

async function captureProcess(
    capture: 'text' | 'bytes',
    command: string[],
    options: CancelableSpawnOptions,
): Promise<Omit<SpawnResult, 'stdout'> & { stdout: string | Buffer }> {
    const bounded = {
        timeoutSeconds: CHILD_TIMEOUT_SECONDS,
        ...options,
    };
    if (capture === 'text') return spawnProcess(command, limitCommand(command, bounded).options);
    const chunks: Buffer[] = [];
    const result = await streamProcess(command, limitCommand(command, bounded).options, async (output) => {
        for await (const chunk of output) chunks.push(chunk);
    });
    return { ...result, stdout: Buffer.concat(chunks) };
}

async function waitForChildExits(marker: string): Promise<void> {
    const pids = await readFile(marker, 'utf8');
    const [child, descendant] = pids.split('\n', 2);
    await Promise.all([waitForExit(Number(child)), waitForExit(Number(descendant))]);
}

test('a failed byte stream read stops the child and rejects with the stream error', async () => {
    await using sandbox = await testdir();
    using children = spyOn(childProcess, 'spawn');
    const running = captureProcess('bytes', [...FAKE_TOOL, '--wait'], { cwd: sandbox.path });
    const launched = children.mock.results[0];
    if (launched?.type !== 'return') throw new Error('The capture started no child.');
    const child = launched.value;
    child.stdout?.emit('error', new Error(STREAM_FAILURE));
    try {
        const runningError = await captureRejection(running);
        expect(runningError.message).toBe(STREAM_FAILURE);
        expect(isWindows ? child.exitCode : child.signalCode).not.toBeNull();
    } finally {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
});

test.each([...STOPPED_CAPTURES])(
    '%s capture stops the child and its descendant on %s',
    async (capture, termination) => {
        await using sandbox = await testdir();
        const marker = join(sandbox.path, 'processes.pid');
        const parent = [
            process.execPath,
            join(REPOSITORY_ROOT, 'tests/setup/programs/processes/descendant.ts'),
            marker,
            'descendant-ready',
        ];
        const controller = new AbortController();
        const running = captureProcess(capture, parent, {
            cwd: sandbox.path,
            ...(termination === 'timeout' && { timeoutSeconds: 1 }),
            ...(termination === 'cancellation' && { cancelSignal: controller.signal }),
        });
        const isReady = await waitForFile(marker);
        if (termination === 'cancellation') controller.abort();
        const [result] = await Promise.allSettled([running]);
        expect(isReady).toBe(true);
        await waitForChildExits(marker);
        const line = 'descendant-ready\n';
        const end = termination === 'timeout' ? 'timed-out' : 'canceled';
        expect(result).toMatchObject(
            capture === 'bytes' && termination === 'cancellation'
                ? { status: 'rejected', reason: { name: 'AbortError' } }
                : { status: 'fulfilled', value: { end, stdout: capture === 'text' ? line : Buffer.from(line) } },
        );
    },
);

test('an exiting CLI stops its running process group', async () => {
    await using sandbox = await testdir();
    const command = [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/processes/process-group.ts'), '19'];
    await using started = spawnChild(command, {
        cwd: sandbox.path,
        timeoutSeconds: CHILD_TIMEOUT_SECONDS,
    });
    expect(await started.child.exited, await started.stderr).toBe(19);
    const output = await started.stdout;
    const pid = Number(output.trim());
    await waitForExit(pid);
});

test.each(['text', 'bytes'] as const)(
    '%s capture stops child processes that hold the output after the parent exits',
    async (capture) => {
        await using sandbox = await testdir();
        const marker = join(sandbox.path, 'processes.pid');
        const parent = [
            process.execPath,
            join(REPOSITORY_ROOT, 'tests/setup/programs/processes/descendant.ts'),
            marker,
            'ready',
            '7',
        ];
        const result = await captureProcess(capture, parent, {
            cwd: sandbox.path,
        });
        await waitForChildExits(marker);
        expect(result.code).toBe(7);
        expect(Buffer.from(result.stdout).toString('utf8')).toBe('ready\n');
        expect(result.end).toBe('exited');
    },
);

test.skipIf(!isMacos)('the stop after a normal exit accepts the macOS refusal to signal an exited group', async () => {
    using resources = new DisposableStack();

    await using sandbox = await testdir();
    const kill: typeof process.kill = process.kill.bind(process);
    resources.use(
        spyOn(process, 'kill').mockImplementation((pid, kind) => {
            if (pid < 0) throw Object.assign(new Error('Operation not permitted'), { code: 'EPERM' });
            return kill(pid, kind);
        }),
    );
    const result = await captureProcess('text', [...FAKE_TOOL], {
        cwd: sandbox.path,
    });
    expect(result.code, result.stderr).toBe(0);
    expect(result.end).toBe('exited');
});

test.skipIf(isWindows)('a stopped tool gets SIGTERM, so it can clean up before it exits', async () => {
    await using sandbox = await testdir();
    const result = await stopTool(sandbox.path);
    expect(result.code).toBe(3);
    expect(await readFile(join(sandbox.path, 'cleaned'), 'utf8')).toBe('cleaned\n');
});

test.skipIf(isWindows)('a tool that ignores SIGTERM stops with SIGKILL', async () => {
    await using sandbox = await testdir();
    const result = await stopTool(sandbox.path, 'ignore');
    expect(result.signal).toBe('SIGKILL');
});
