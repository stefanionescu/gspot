import { promisify } from 'node:util';
import { test, expect } from 'bun:test';
import { join, posix } from 'node:path';
import { createFileTree } from 'testdirs';
import { LEVELS } from '#cli/config/manifests.ts';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { randomUUID, generateKeyPair } from 'node:crypto';
import { hasLinuxDocker } from '#tests/setup/system/platform.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';
import { getManifestTarget } from '#tests/setup/cli/generated-files.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { spawnCommand, spawnBlockingCommand } from '#tests/setup/system/processes.ts';

import {
    DOCKER_SANDBOX,
    DEBIAN_DOCKERFILE,
    TRIVY_SCOPE_TABLES,
    TRIVY_SCOPE_RESULTS,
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

test('Trivy checks each Dockerfile in its deepest scope and honors an ignore limited to a scope path', async () => {
    const paths = ['Dockerfile', 'app/Dockerfile', 'app/child/Dockerfile', 'sibling/Dockerfile'];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docker'], { tables: TRIVY_SCOPE_TABLES }),
        '.gitignore': 'untracked/\n',
        ...Object.fromEntries(paths.map((path) => [path, ROOT_USER_DOCKERFILE])),
    });
    commitAll(sandbox.path);
    await createFileTree(sandbox.path, { 'untracked/Dockerfile': ROOT_USER_DOCKERFILE });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'docker/trivy-config', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const failedOutput = await spawnCommand(command, options);
    const failed = runReportSchema.parse(JSON.parse(failedOutput.stdout));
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
    const correctedOutput = await spawnCommand(command, options);
    const corrected = runReportSchema.parse(JSON.parse(correctedOutput.stdout));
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

        using generationSession = await openSession(sandbox.path);
        await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
        const pins = level === 'all' ? ([['Dockerfile', 'DL3008']] as const) : [];
        const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
        for (const scope of ['', 'app']) {
            const dockerfile = posix.join(scope, 'Dockerfile');
            const command = [process.execPath, CLI_BIN, 'check', dockerfile, '--only', 'docker/hadolint', '--json'];
            const result = await spawnCommand(command, options);
            expect(result.code, result.stdout + result.stderr).toBe(pins.length === 0 ? 0 : 1);
            const resultRows = listFindingRows(runReportSchema.parse(JSON.parse(result.stdout)));
            expect(resultRows).toStrictEqual(
                pins.map(([file, rule]) => ({ file: posix.join(scope, file), line: 2, rule })),
            );
            await writeFile(join(sandbox.path, dockerfile), DEBIAN_DOCKERFILE.replace('debian:12', 'debian:latest'));
            const unpinned = await spawnCommand(command, options);
            expect(unpinned.code, unpinned.stdout + unpinned.stderr).toBe(1);
            const unpinnedRows = listFindingRows(runReportSchema.parse(JSON.parse(unpinned.stdout)));
            expect(unpinnedRows).toStrictEqual([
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
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'docker/hadolint', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const refused = await spawnCommand(command, options);
    expect(refused.code, refused.stdout + refused.stderr).toBe(1);
    const refusedRows = listFindingRows(runReportSchema.parse(JSON.parse(refused.stdout)));
    expect(refusedRows).toStrictEqual([{ file: 'Dockerfile', line: 1, rule: 'DL3026' }]);
    await writeFile(join(sandbox.path, 'Dockerfile'), source.replace('docker.io/library', 'registry.example.com'));
    const allowed = await spawnCommand(command, options);
    expect(allowed.code, allowed.stdout + allowed.stderr).toBe(0);
    const allowedRows = listFindingRows(runReportSchema.parse(JSON.parse(allowed.stdout)));
    expect(allowedRows).toStrictEqual([]);
});

test.skipIf(!hasLinuxDocker())(
    'docker/trivy-image reports a private key in an image, errors on a broken config file, and passes a clean image',
    async () => {
        const prefix = `gspot-tools-image-${randomUUID()}`;
        const tags = [`${prefix}:defect`, `${prefix}:corrected`] as const;
        const { privateKey: key } = await promisify(generateKeyPair)('rsa', { modulusLength: 2048 });
        const privateKey = key.export({
            type: 'pkcs1',
            format: 'pem',
        });
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['docker']),
            'compose.yaml': `services: {app: {image: "${tags[0]}"}}\n`,
            'payload.pem': privateKey,
        });
        using generationSession = await openSession(sandbox.path);
        await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
        const configPath = join(sandbox.path, getManifestTarget('docker', 'trivy.yml'));
        const configuration = await readFile(configPath, 'utf8');
        const command = [process.execPath, CLI_BIN, 'check', '--only', 'docker/trivy-image', '--json'];
        const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
        try {
            await importImage(sandbox.path, tags[0], privateKey);
            await importImage(sandbox.path, tags[1], 'No credentials in this image.\n');
            const failed = await spawnCommand(command, options);
            expect(failed.code, failed.stdout + failed.stderr).toBe(1);
            const findings = runReportSchema
                .parse(JSON.parse(failed.stdout))
                .checks.flatMap(({ findings }) => findings);
            expect(findings[0]!.message).not.toContain('BEGIN RSA PRIVATE KEY');
            expect(findings).toMatchObject([
                {
                    file: 'compose.yaml',
                    line: 1,
                    rule: 'secret',
                    message: expect.stringContaining('private-key') as string,
                },
            ]);
            await writeFile(configPath, 'severity: [');
            const broken = await spawnCommand(command, options);
            expect(broken.code, broken.stdout + broken.stderr).toBe(2);
            expect(runReportSchema.parse(JSON.parse(broken.stdout)).checks).toMatchObject([
                { status: 'error', note: expect.stringContaining('trivy failed (exit ') as string },
            ]);
            await writeFile(configPath, configuration);
            await writeFile(join(sandbox.path, 'compose.yaml'), `services: {app: {image: "${tags[1]}"}}\n`);
            const corrected = await spawnCommand(command, options);
            expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
            const correctedChecks = runReportSchema.parse(JSON.parse(corrected.stdout)).checks;
            expect(correctedChecks.flatMap(({ findings }) => findings)).toStrictEqual([]);
        } finally {
            spawnBlockingCommand(['docker', 'image', 'rm', '--force', ...tags], { cwd: sandbox.path });
        }
    },
);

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
