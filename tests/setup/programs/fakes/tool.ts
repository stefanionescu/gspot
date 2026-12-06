import { parseArgs } from 'node:util';
import { dirname, resolve } from 'node:path';
import { environment } from '#tests/setup/system/environment.ts';
import { rmSync, existsSync, renameSync, appendFileSync } from 'node:fs';

import {
    FAKE_TOOL_OPTIONS,
    POLL_INTERVAL_MILLISECONDS,
    WAIT_INTERVAL_MILLISECONDS,
} from '#tests/config/setup/programs.ts';

const { values, positionals } = parseArgs({ options: FAKE_TOOL_OPTIONS, allowPositionals: true, strict: false });
const option = Object.fromEntries(
    Object.keys(FAKE_TOOL_OPTIONS).map((name) => [
        name,
        [values[name]].flat().filter((value) => typeof value === 'string'),
    ]),
) as Record<keyof typeof FAKE_TOOL_OPTIONS, string[]>;

function findStopCode(): string | undefined {
    const [versionLine] = option['version-line'];
    if (versionLine !== undefined && process.argv.includes('--version')) {
        process.stdout.write(`${versionLine}\n`);
        return '0';
    }
    const [requiredCwd] = option['require-cwd'];
    if (requiredCwd !== undefined && process.cwd() !== requiredCwd) return '9';
    const [refusedFile] = option['refuse-file'];
    if (refusedFile === undefined || !existsSync(refusedFile)) return undefined;
    process.stderr.write(`${refusedFile} must not exist here.\n`);
    return '1';
}

const steps: Partial<Record<keyof typeof FAKE_TOOL_OPTIONS, (value: string) => unknown>> = {
    write: (pair) => {
        const separator = pair.indexOf('=');
        return Bun.write(pair.slice(0, separator), pair.slice(separator + 1));
    },
    'write-hex': (pair) => {
        const separator = pair.indexOf('=');
        const path = pair.slice(0, separator);
        const hex = pair.slice(separator + 1);
        return Bun.write(path, Buffer.from(hex, 'hex'));
    },
    delete: (path) => {
        rmSync(path);
    },
    append: (pair) => {
        const separator = pair.indexOf('=');
        appendFileSync(pair.slice(0, separator), pair.slice(separator + 1));
    },
    record: async (path) => {
        const variables = option.environment.map((name) => [name, environment[name] ?? null] as const);
        const call = {
            arguments: positionals,
            environment: Object.fromEntries(variables),
            cwd: process.cwd(),
            ...(values.stdin === true && { stdin: await Bun.stdin.text() }),
        };
        if (path === '-') process.stdout.write(`${JSON.stringify(call)}\n`);
        else appendFileSync(path, `${JSON.stringify(call)}\n`);
    },
    text: (text) => Promise.all(positionals.map((path) => Bun.write(path, text))),
    mark: async (mark) => {
        await Bun.write(`${mark}.partial`, String(process.pid));
        renameSync(`${mark}.partial`, mark);
    },
    line: (line) => process.stdout.write(`${line}\n`),
    stdout: (text) => process.stdout.write(text),
    'stdout-hex': (hex) => process.stdout.write(Buffer.from(hex, 'hex')),
    stderr: (text) => process.stderr.write(text),
};

/**
Wait for each `--until` file, and return the exit code that ends the program early. A test that fails or times out
deletes its sandbox and never writes the file, so a missing folder ends the wait.
*/
async function waitForFiles(): Promise<string | undefined> {
    for (const path of option.until) {
        const awaited = resolve(path);
        while (!existsSync(awaited)) {
            if (!existsSync(dirname(awaited))) return '1';
            await Bun.sleep(POLL_INTERVAL_MILLISECONDS);
        }
    }
    return undefined;
}

let stopCode = findStopCode();
if (stopCode === undefined) {
    for (const [name, step] of Object.entries(steps)) {
        const optionValues = option[name as keyof typeof FAKE_TOOL_OPTIONS];
        for (const value of optionValues) await step(value);
    }
    if (values['copy-stdin'] === true) process.stdout.write(await Bun.stdin.bytes());
    if (values['print-pid'] === true) process.stdout.write(String(process.pid));
    for (const signal of option.signal) process.kill(process.pid, signal);
    stopCode = await waitForFiles();
    if (stopCode === undefined && values.wait === true)
        setInterval(() => process.stdout.write(option.repeat.join('')), WAIT_INTERVAL_MILLISECONDS);
}
process.exitCode = Number(stopCode ?? option.exit[0] ?? '0');
