import { promisify } from 'node:util';
import { join, posix } from 'node:path';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { LEVELS } from '#cli/config/manifests.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { randomUUID, generateKeyPair } from 'node:crypto';
import { hasLinuxDocker } from '#tests/setup/system/platform.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { test, expect, describe, afterAll, beforeAll } from 'bun:test';
import { spawnBlockingCommand } from '#tests/setup/system/processes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { writeSandboxFiles, getManifestTarget } from '#tests/setup/cli/generated-files.ts';
import { spawnGspot, parseRunResult, listFindingRows, parsePassingReport } from '#tests/setup/cli/commands.ts';

import {
    DOCKER_SANDBOX,
    DEBIAN_DOCKERFILE,
    TRIVY_SCOPE_TABLES,
    TRIVY_SCOPE_RESULTS,
    TRIVY_INVALID_CONFIG,
    ROOT_USER_DOCKERFILE,
    DOCKER_COMPOSE_SAMPLE,
} from '#tests/config/integration/infrastructure.ts';

async function importImage(root: string, tag: string, contents: string | Buffer): Promise<void> {
    await writeFile(join(root, 'payload.pem'), contents);
    const archive = spawnBlockingCommand(['tar', '-cf', 'payload.tar', 'payload.pem'], { cwd: root });
    if (archive.code !== 0) throw new Error(archive.stderr);
    const imported = spawnBlockingCommand(['docker', 'import', 'payload.tar', tag], { cwd: root });
    if (imported.code !== 0) throw new Error(imported.stderr);
}

async function checkImage(image: string, config?: string) {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docker']),
        'compose.yaml': `services: {app: {image: "${image}"}}\n`,
    });
    await writeSandboxFiles(sandbox.path);
    if (config !== undefined) await writeFile(join(sandbox.path, getManifestTarget('docker', 'trivy.yml')), config);
    const commandArguments = ['check', '--only', 'docker/trivy-image', '--json', '--verbose'];
    return await spawnGspot(sandbox.path, commandArguments);
}

test('Trivy checks each Dockerfile in its deepest scope and honors an ignore limited to a scope path', async () => {
    const paths = ['Dockerfile', 'app/Dockerfile', 'app/child/Dockerfile', 'sibling/Dockerfile'];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docker'], { tables: TRIVY_SCOPE_TABLES }),
        '.gitignore': 'untracked/\n',
        ...Object.fromEntries(paths.map((path) => [path, ROOT_USER_DOCKERFILE])),
    });
    commitAll(sandbox.path);
    await createFileTree(sandbox.path, { 'untracked/Dockerfile': ROOT_USER_DOCKERFILE });
    await writeSandboxFiles(sandbox.path);
    const commandArguments = ['check', '--only', 'docker/trivy-config', '--json'];

    const failedOutput = await spawnGspot(sandbox.path, commandArguments);
    const failed = parseRunResult(failedOutput).report;
    expect(failed.exitCode, JSON.stringify(failed)).toBe(1);
    expect(
        failed.checks.map((check) => ({
            scope: check.scope,
            status: check.status,
            files: check.findings.map((finding) => finding.file),
        })),
    ).toStrictEqual([...TRIVY_SCOPE_RESULTS]);
    for (const path of ['Dockerfile', 'sibling/Dockerfile'])
        await writeFile(join(sandbox.path, path), ROOT_USER_DOCKERFILE.replace('USER root', 'USER node'));
    const correctedOutput = await spawnGspot(sandbox.path, commandArguments);
    const corrected = parseRunResult(correctedOutput).report;
    expect(corrected.exitCode, JSON.stringify(corrected)).toBe(0);
});

test.each([...LEVELS])(
    'Hadolint at level %s checks apt version pins only at level all, and reports a latest tag at both levels, in the root and a scope',
    async (level) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['docker'], {
                level,
                scopes: [{ path: 'app', configurations: ['docker'] }],
            }),
            Dockerfile: DEBIAN_DOCKERFILE,
            'app/Dockerfile': DEBIAN_DOCKERFILE,
        });

        await writeSandboxFiles(sandbox.path);
        const pins = level === 'all' ? ([['Dockerfile', 'DL3008']] as const) : [];

        for (const scope of ['', 'app']) {
            const dockerfile = posix.join(scope, 'Dockerfile');
            const commandArguments = ['check', dockerfile, '--only', 'docker/hadolint', '--json'];
            const result = await spawnGspot(sandbox.path, commandArguments);
            expect(result.code, result.stdout + result.stderr).toBe(pins.length === 0 ? 0 : 1);
            const { report } = parseRunResult(result);
            expect(report.checks).toMatchObject([
                { check: 'docker/hadolint', scope, status: level === 'all' ? 'failed' : 'passed' },
            ]);
            expect(listFindingRows(report)).toStrictEqual(
                pins.map(([file, rule]) => ({ file: posix.join(scope, file), line: 2, rule })),
            );
            await writeFile(join(sandbox.path, dockerfile), DEBIAN_DOCKERFILE.replace('debian:12', 'debian:latest'));
            const unpinned = await spawnGspot(sandbox.path, commandArguments);
            expect(unpinned.code, unpinned.stdout + unpinned.stderr).toBe(1);
            const tagged = parseRunResult(unpinned).report;
            expect(tagged.checks).toMatchObject([{ check: 'docker/hadolint', scope, status: 'failed' }]);
            expect(listFindingRows(tagged)).toStrictEqual([
                { file: dockerfile, line: 1, rule: 'DL3007' },
                ...pins.map(([, rule]) => ({ file: dockerfile, line: 2, rule })),
            ]);
        }
    },
);

test('hadolint refuses a registry outside allowed_registries', async () => {
    const source = 'FROM docker.io/library/debian:12\nUSER 1000\n';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docker'], {
            tables: '[docker]\nallowed_registries = ["registry.example.com"]\n',
        }),
        Dockerfile: source,
    });
    await writeSandboxFiles(sandbox.path);
    const commandArguments = ['check', '--only', 'docker/hadolint', '--json'];

    const refused = await spawnGspot(sandbox.path, commandArguments);
    expect(refused.code, refused.stdout + refused.stderr).toBe(1);
    const refusedRows = listFindingRows(parseRunResult(refused).report);
    expect(refusedRows).toStrictEqual([{ file: 'Dockerfile', line: 1, rule: 'DL3026' }]);
    await writeFile(join(sandbox.path, 'Dockerfile'), source.replace('docker.io/library', 'registry.example.com'));
    const allowed = await spawnGspot(sandbox.path, commandArguments);
    expect(parsePassingReport(allowed).checks).toMatchObject([{ check: 'docker/hadolint', scope: '' }]);
});

describe('docker/trivy-image', () => {
    const isAvailable = hasLinuxDocker();
    const prefix = `gspot-tools-image-${randomUUID()}`;
    const tags = [`${prefix}:defect`, `${prefix}:corrected`] as const;

    if (isAvailable) {
        beforeAll(async () => {
            await using sandbox = await createGitSandbox({});
            const { privateKey: key } = await promisify(generateKeyPair)('rsa', { modulusLength: 2048 });
            const privateKey = key.export({
                type: 'pkcs1',
                format: 'pem',
            });
            await importImage(sandbox.path, tags[0], privateKey);
            await importImage(sandbox.path, tags[1], 'No credentials in this image.\n');
        });

        afterAll(() => {
            spawnBlockingCommand(['docker', 'image', 'rm', '--force', ...tags], { cwd: process.cwd() });
        });
    }

    test.skipIf(!isAvailable)('reports a private key without printing it and passes the corrected image', async () => {
        const failed = await checkImage(tags[0]);
        expect(failed.code, failed.stdout + failed.stderr).toBe(1);
        const findings = parseRunResult(failed).report.checks.flatMap(({ findings }) => findings);
        expect(findings[0]!.message).not.toContain('BEGIN RSA PRIVATE KEY');
        expect(findings).toMatchObject([
            {
                file: 'compose.yaml',
                line: 1,
                rule: 'secret',
                message: expect.stringContaining('private-key') as string,
            },
        ]);
        const corrected = await checkImage(tags[1]);
        expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'docker/trivy-image', scope: '' }]);
    });

    test.skipIf(!isAvailable)('reports a tool error for a broken Trivy configuration', async () => {
        const broken = await checkImage(tags[1], TRIVY_INVALID_CONFIG);
        expect(broken.code, broken.stdout + broken.stderr).toBe(2);
        expect(parseRunResult(broken).report.checks).toMatchObject([
            { status: 'error', note: expect.stringContaining('trivy failed (exit ') as string },
        ]);
    });
});

const installedSandbox = createSharedSandbox(DOCKER_SANDBOX);

test('docker/compose reports api/compose.yml and passes after the fix', async () => {
    const { expected } = DOCKER_COMPOSE_SAMPLE;
    await assertCheckSample(
        installedSandbox(),
        {
            ...DOCKER_COMPOSE_SAMPLE,
            expected: { ...expected, message: expect.stringContaining(expected.message) as string },
        },
        runCheckOnChanges,
    );
});
