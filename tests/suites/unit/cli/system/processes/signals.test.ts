import { test, expect } from 'bun:test';
import { runCancelableCommand } from '#cli/system/processes/signals.ts';

test('an aborted command returns its cancellation status and removes its signal listeners', async () => {
    const listeners = process.listenerCount('SIGINT');
    let isAborted = false;
    const result = await runCancelableCommand((signal) => {
        process.emit('SIGINT');
        isAborted = signal.aborted;
        return Promise.reject(new Error('The command stopped.'));
    }, 'The command was canceled.');
    expect(isAborted).toBe(true);
    expect(result).toStrictEqual({
        exitCode: 130,
        text: 'The command was canceled.\n',
        json: { error: 'canceled', message: 'The command was canceled.' },
    });
    expect(process.listenerCount('SIGINT')).toBe(listeners);
});
