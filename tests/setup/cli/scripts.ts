import { join } from 'node:path';
import { listPackagePins } from '#cli/tools/pins.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { GSPOT_PACKAGES } from '#cli/config/repository/projects.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { RELEASE_READS } from '#tests/config/integration/scripts.ts';

export const RELEASE_COMMAND = [process.execPath, join(REPOSITORY_ROOT, 'packages/cli/scripts/release.ts')];
export const NOTICE_COMMAND = [
    process.execPath,
    join(REPOSITORY_ROOT, 'packages/cli/scripts/notices.ts'),
    'bundle.json',
    'out.md',
];

export const PIN_QUERIES = Object.entries(listPackagePins(readConfigurations().values().toArray()).npm)
    .filter(([name]) => !GSPOT_PACKAGES.includes(name))
    .map(([name, version]) => ({
        pin: `${name}@${version}`,
        version,
        command: `npm view ${name}@${version} time --json`,
    }));
const pinTimes = Object.fromEntries(
    PIN_QUERIES.map(({ command, version }) => [command, JSON.stringify({ [version]: '2020-01-01T00:00:00.000Z' })]),
);

// The recorder has no process runner. Unrecognized reads fail so a new command cannot reach a live service.
export function recordRelease(overrides: Record<string, string | Error> = {}): {
    writes: string[];
    calls: string[];
    run: (program: string, ...commandArguments: string[]) => Promise<string>;
} {
    const reads: Record<string, string | Error> = { ...RELEASE_READS, ...pinTimes, ...overrides };
    const writes: string[] = [];
    const calls: string[] = [];
    const run = (program: string, ...commandArguments: string[]) => {
        const command = [program, ...commandArguments].join(' ');
        calls.push(command);
        if (/^(?:git (?:tag|push)|gh (?:release create|repo edit)|npm (?:stage )?publish) /u.test(command)) {
            writes.push(command);
            return Promise.resolve('');
        }
        const reply = reads[command];
        if (reply === undefined) throw new Error(`Unrecorded command ${command}.`);
        if (reply instanceof Error) return Promise.reject(reply);
        return Promise.resolve(reply);
    };
    return { calls, writes, run };
}
