import { test, expect } from 'bun:test';
import cliPackage from '#cli-package' with { type: 'json' };
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { fakeTerminals, captureTerminal } from '#tests/setup/system/terminal.ts';

import {
    options,
    muteOutput,
    printError,
    printResult,
    printWarning,
    printUnexpectedError,
} from '#cli/system/terminal.ts';

test('a printed result removes escape sequences and format characters but keeps the gspot colors', () => {
    using output = captureTerminal();
    const { stdout } = output;
    try {
        Object.assign(options, { isJson: false, isVerbose: false }, { notes: [] });
        const name = 'title\u{1B}]0;renamed\u{7}\u{1B}[2Jcheck‮gnp.exe\u{200B}⁦x⁩';
        printResult({ text: `\u{1B}[31mfailed\u{1B}[39m ${name}\n`, json: {}, exitCode: 1 });
        expect(stdout).toStrictEqual(['\u{1B}[31mfailed\u{1B}[39m titlecheckgnp.exex\n']);
    } finally {
        Object.assign(options, { isJson: false, isVerbose: false }, { notes: [] });
    }
});

test('a human error removes terminal controls while JSON preserves the message as escaped data', () => {
    const message = 'Before\u{1B}[2Kafter\0\u{7}\u{7F}';
    using output = captureTerminal();
    const { stdout, stderr } = output;
    try {
        Object.assign(options, { isJson: false, isVerbose: false }, { notes: [] });
        printError({ error: 'filesystem', message });
        expect(stderr).toStrictEqual(['Beforeafter\n']);
        Object.assign(options, { isJson: true, isVerbose: false }, { notes: [] });
        printError({ error: 'filesystem', message });
        expect(JSON.parse(stdout.join(''))).toStrictEqual({
            version: cliPackage.version,
            exitCode: 2,
            notes: [],
            error: 'filesystem',
            message,
        });
    } finally {
        Object.assign(options, { isJson: false, isVerbose: false }, { notes: [] });
    }
});

test('warnings use stderr in text mode and join existing JSON notes without writing stderr', () => {
    using output = captureTerminal();
    const { stdout, stderr } = output;
    try {
        Object.assign(options, { isJson: false, isVerbose: false }, { notes: [] });
        printWarning('Check\u{1B}[2K again.');
        expect(stderr).toStrictEqual(['[warn] Check again.\n']);
        stderr.length = 0;
        Object.assign(options, { isJson: true, isVerbose: false }, { notes: [] });
        printWarning('Check again.');
        printResult({ text: '', json: { notes: ['Existing note.'] }, exitCode: 0 });
        expect(stderr).toStrictEqual([]);
        expect(JSON.parse(stdout.join(''))).toMatchObject({ notes: ['Check again.', 'Existing note.'] });
    } finally {
        Object.assign(options, { isJson: false, isVerbose: false }, { notes: [] });
    }
});

test('unexpected command errors use the shared envelope and include their stack only in verbose output', () => {
    using output = captureTerminal();
    const { stdout } = output;
    try {
        const failure = new TypeError('Private implementation detail');
        Object.assign(options, { isJson: true, isVerbose: false }, { notes: [] });
        printUnexpectedError(failure);
        Object.assign(options, { isJson: true, isVerbose: true }, { notes: [] });
        printUnexpectedError(failure);
        const brief: unknown = JSON.parse(stdout[0]!);
        const detailed: unknown = JSON.parse(stdout[1]!);
        expect(brief).toMatchObject({
            version: cliPackage.version,
            exitCode: 2,
            error: 'unexpected',
            message: expect.stringContaining(cliPackage.bugs.url) as string,
        });
        expect(stdout[0]).not.toContain(failure.message);
        expect(brief).not.toHaveProperty('stack');
        expect(detailed).toMatchObject({ stack: failure.stack });
    } finally {
        Object.assign(options, { isJson: false, isVerbose: false }, { notes: [] });
    }
});

test.each([true, false])('warning colors follow stderr when its terminal state is %p', (stderrIsTerminal) => {
    using _environment = overrideEnvironment({ NO_COLOR: undefined, FORCE_COLOR: undefined });
    using _terminals = fakeTerminals([
        [process.stdout, !stderrIsTerminal],
        [process.stderr, stderrIsTerminal],
    ]);
    using output = captureTerminal();
    Object.assign(options, { isJson: false, isVerbose: false }, { notes: [] });
    printWarning('Read the note.');
    expect(output.stdout).toStrictEqual([]);
    expect(output.stderr).toStrictEqual([
        stderrIsTerminal ? '\u{1B}[33m[warn]\u{1B}[39m Read the note.\n' : '[warn] Read the note.\n',
    ]);
});

test.each([
    { name: 'a normal return', throws: false },
    { name: 'an exception', throws: true },
])('muting drops both streams and restores their original writers after $name', ({ throws }) => {
    using output = captureTerminal();
    const stdout = Object.getOwnPropertyDescriptor(process.stdout, 'write');
    const stderr = Object.getOwnPropertyDescriptor(process.stderr, 'write');
    const failure = new Error('Failed while muted');
    let caught: unknown;
    try {
        using muted = muteOutput();
        process.stdout.write('muted output');
        process.stderr.write('muted error');
        if (throws) throw failure;
    } catch (error) {
        caught = error;
    }
    expect(caught).toBe(throws ? failure : undefined);
    process.stdout.write('output');
    process.stderr.write('error');
    expect(output.stdout).toStrictEqual(['output']);
    expect(output.stderr).toStrictEqual(['error']);
    expect(Object.getOwnPropertyDescriptor(process.stdout, 'write')).toStrictEqual(stdout);
    expect(Object.getOwnPropertyDescriptor(process.stderr, 'write')).toStrictEqual(stderr);
});
