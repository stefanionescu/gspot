import { join, dirname } from 'node:path';
import type { CallRecord, ProgramName } from '#tests/types/setup.ts';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { EXECUTABLE_FILE, UNQUOTED_ARGUMENT } from '#cli/config/system.ts';

const programs = join(import.meta.dir, '..', 'programs');
export const FAKE_TOOL = [process.execPath, join(programs, 'fakes/tool.ts')] as const;
export const REPLACE_COMMAND = [process.execPath, join(programs, 'checks/replacement.ts')] as const;
export const SEARCH_COMMAND = [process.execPath, join(programs, 'checks/search.ts')] as const;
export const SITE_BUILD = [process.execPath, join(programs, 'fakes/site-build.ts')] as const;

export async function readCallRecords(log: string): Promise<CallRecord[]> {
    const text = await readFile(log, 'utf8');
    return text
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as CallRecord);
}

export function splitProgramArguments(): { own: string[]; call: string[] } {
    const all = process.argv.slice(2);
    const separator = all.indexOf('--');
    return separator === -1 ? { own: all, call: [] } : { own: all.slice(0, separator), call: all.slice(separator + 1) };
}

export async function writeLauncher(target: string, command: readonly string[]): Promise<void> {
    await mkdir(dirname(target), { recursive: true });
    const posixCommand = command.map((word) =>
        UNQUOTED_ARGUMENT.test(word) ? word : `'${word.replaceAll("'", "'\"'\"'")}'`,
    );
    await writeFile(target, `#!/bin/sh\nexec ${posixCommand.join(' ')} "$@"\n`);
    const windowsCommand = command.map((word) => `"${word.replaceAll('"', '""').replaceAll('%', '%%')}"`);
    await writeFile(`${target}.cmd`, `@echo off\r\n${windowsCommand.join(' ')} %*\r\n`);
    await chmod(target, EXECUTABLE_FILE);
}

export async function writeProgramCommand(
    folder: string,
    path: string,
    program: ProgramName,
    ...programArguments: string[]
): Promise<string> {
    const target = join(folder, path);
    await writeLauncher(target, [process.execPath, join(programs, `${program}.ts`), ...programArguments]);
    return dirname(target);
}
