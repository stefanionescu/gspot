import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { listMisePins } from '#cli/tools/pins.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { MiseToolPin } from '#cli/types/tools.ts';
import { readFile, writeFile } from 'node:fs/promises';
import type { MiseProject } from '#tests/types/setup.ts';
import { parse, stringify } from '@decimalturn/toml-patch';
import { prepareMiseLock } from '#tests/setup/cli/tools.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { installMiseTools } from '#cli/tools/installers/mise.ts';
import { PREVIOUS_MISE_LOCKFILE } from '#tests/config/tools/installers.ts';

test('mise lock that leaves a platform without a download URL is refused and keeps the previous lock', async () => {
    await using resources = new AsyncDisposableStack();
    const install = await prepareMiseLock(resources, PREVIOUS_MISE_LOCKFILE);
    using _commands = fakeCommands('mise', async (command, options) => {
        if (command[1] === 'lock') {
            const project = parse(await readFile(join(options.cwd, 'mise.toml'), 'utf8')) as MiseProject;
            const sections = Object.keys(project.tools).map((name) => {
                const key = /^[\w-]+$/u.test(name) ? name : JSON.stringify(name);
                return `[[tools.${key}]]\nversion = "1.0.0"\n\n[tools.${key}."platforms.linux-x64"]\nchecksum = "sha256:${'a'.repeat(64)}"\n`;
            });
            await writeFile(join(options.cwd, 'mise.lock'), sections.join('\n'));
        }
        return {
            code: 0,
            stdout: 'locked\n',
            stderr: 'WARN skipped tool after rate limit',
            end: 'exited',
            duration: 1,
        };
    });
    const error = await captureRejection(installMiseTools(install));
    const pins = listMisePins(install.session.toolConfigurations)
        .map((pin) => `${pin.name} ${pin.version}`)
        .join(', ');
    expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
    for (const value of [pins, 'locked', 'WARN skipped tool after rate limit', 'GITHUB_TOKEN'])
        expect(error.message).toContain(value);
    expect(install.steps.filter((command) => command[1] === 'install')).toStrictEqual([]);
    expect(await readFile(join(install.session.root, GSPOT_PATHS.miseLockfile), 'utf8')).toBe(PREVIOUS_MISE_LOCKFILE);
});

test('mise refuses a platform with no audited checksum and keeps the previous lock', async () => {
    await using resources = new AsyncDisposableStack();
    const install = await prepareMiseLock(resources, PREVIOUS_MISE_LOCKFILE);
    const [pin] = listMisePins(install.session.toolConfigurations) as [MiseToolPin];
    const lockfile = stringify({
        tools: {
            [pin.name]: [
                {
                    version: pin.version,
                    'platforms.linux-riscv64': {
                        url: 'https://github.com/example/tool/releases/download/v1.0.0/tool.zip',
                    },
                },
            ],
        },
    });
    using _commands = fakeCommands('mise', async (command, options) => {
        if (command[1] === 'lock') await writeFile(join(options.cwd, 'mise.lock'), lockfile);
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    const error = await captureRejection(installMiseTools(install));
    expect(error.name).toBe('Error');
    expect(error.message).toContain(pin.name);
    expect(error.message).toContain('linux-riscv64');
    expect(install.steps.filter((command) => command[1] === 'install')).toStrictEqual([]);
    expect(await readFile(join(install.session.root, GSPOT_PATHS.miseLockfile), 'utf8')).toBe(PREVIOUS_MISE_LOCKFILE);
});

test('a mise lock that a signal stops names the signal in place of an exit code', async () => {
    await using resources = new AsyncDisposableStack();
    const install = await prepareMiseLock(resources);
    using _commands = fakeCommands('mise', (command) =>
        Promise.resolve({
            code: 0,
            stdout: '',
            stderr: '',
            end: 'exited',
            duration: 1,
            ...(command[1] === 'lock' && { code: 1, signal: 'SIGKILL' }),
        }),
    );
    const { message } = await captureRejection(installMiseTools(install));
    expect(message).toContain('failed (stopped by SIGKILL)');
    expect(message).not.toContain('exit 1');
});
