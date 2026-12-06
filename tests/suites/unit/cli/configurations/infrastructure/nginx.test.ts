import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

import {
    NGINX_MOUNT_CASES,
    NGINX_FAILURE_CASES,
    NGINX_UPSTREAM_CONFIG,
} from '#tests/config/configurations/infrastructure/nginx.ts';

test.each([...NGINX_MOUNT_CASES])(
    'nginx/syntax mounts the nginx.conf and its certificates and maps upstream hosts: $name',
    async ({ source, hosts, certificates }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['nginx']),
            'nginx.conf': source,
        });
        using _pins = fakeToolExecutables(['openssl', 'docker']);
        const containers: Array<{
            hosts: string[];
            targets: string[];
            configuration: string;
            tail: string[];
            image: string | undefined;
        }> = [];
        using _run = fakeCommands().mockImplementation(async (command) => {
            const mounts = command
                .filter((_, index) => command[index - 1] === '--mount')
                .map(
                    (mount) =>
                        /^type=bind,"source=(?<source>.+)","target=(?<target>.+)",readonly$/u.exec(mount)?.groups,
                );
            const configuration = mounts.find((mount) => mount?.['target'] === '/etc/nginx/nginx.conf');
            if (configuration === undefined) return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
            containers.push({
                hosts: command.filter((_, index) => command[index - 1] === '--add-host'),
                targets: mounts.map((mount) => mount?.['target'] ?? ''),
                configuration: await readFile(configuration['source'] ?? '', 'utf8'),
                tail: command.slice(-2),
                image: command.at(-3),
            });
            return {
                code: 0,
                stdout: '# configuration file /etc/nginx/nginx.conf:\n',
                stderr: '',
                end: 'exited',
                duration: 1,
            };
        });
        expect(await runSandboxCheck(sandbox.path, 'nginx/syntax')).toStrictEqual([]);
        expect(containers).toStrictEqual([
            {
                hosts: [...hosts],
                targets: ['/etc/nginx/nginx.conf', ...certificates],
                configuration: source,
                tail: ['nginx', '-T'],
                image: expect.stringMatching(/^nginx:[^@]+@sha256:[0-9a-f]{64}$/u) as string,
            },
        ]);
    },
);

test('a failed certificate step reports its error text, removes the scratch files, and does not start Docker', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['nginx']),
        'nginx.conf': NGINX_UPSTREAM_CONFIG,
    });

    using resources = new DisposableStack();
    const session = resources.use(await openSession(sandbox.path));
    resources.use(fakeToolExecutables(['openssl', 'docker']));
    const folders: string[] = [];
    const message = 'The temporary key could not be written.';
    using _spawn = fakeCommands().mockImplementation((_command, options) => {
        folders.push(options.cwd);
        return Promise.resolve({ code: 1, stdout: '', stderr: message, end: 'exited', duration: 1 });
    });

    const error = await captureRejection(runSandboxCheck(session.root, 'nginx/syntax'));
    expect(error).toMatchObject({ name: 'CheckStop', status: 'error' });
    expect(error.message).toContain(message);
    expect(_spawn).toHaveBeenCalledTimes(1);
    for (const folder of folders) {
        expect(existsSync(folder)).toBe(false);
    }
});

test.each(NGINX_FAILURE_CASES)('nginx/syntax reports $name', async ({ stderr, status, findings }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['nginx']),
        'nginx.conf': 'events {}\nhttp { include /etc/nginx/conf.d/site.conf; }\n',
        'conf.d/site.conf': 'server {}\n',
    });
    using resources = new DisposableStack();
    const session = resources.use(await openSession(sandbox.path));
    resources.use(fakeToolExecutables(['openssl', 'docker']));
    using _spawn = fakeCommands().mockImplementation((command) =>
        Promise.resolve({
            code: 0,
            stdout: '',
            stderr: '',
            end: 'exited',
            duration: 1,
            ...(command.includes('--rm') && { code: 1, stderr }),
        }),
    );
    const { report } = await runSandboxChecks(session, { only: ['nginx/syntax'] });
    expect(
        report.checks.map((check) => ({
            status: check.status,
            findings: check.findings.map(({ file, line, rule, message }) => ({ file, line, rule, message })),
        })),
    ).toStrictEqual([{ status, findings: [...findings] }]);
});

test('nginx that reads no nginx.conf stops with an error that names nginx.image', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['nginx']),
        'nginx.conf': 'events {}\n',
    });
    using resources = new DisposableStack();
    const session = resources.use(await openSession(sandbox.path));
    resources.use(fakeToolExecutables(['openssl', 'docker']));
    using _spawn = fakeCommands().mockResolvedValue({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
    const { report } = await runSandboxChecks(session, { only: ['nginx/syntax'] });
    expect(report.checks).toMatchObject([
        { status: 'error', note: expect.stringContaining('nginx.image') as string, findings: [] },
    ]);
});
