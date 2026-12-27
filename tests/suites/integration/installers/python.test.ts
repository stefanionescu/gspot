import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strToU8, zipSync } from 'fflate';
import { join, basename } from 'node:path';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { test, expect, afterAll, beforeAll } from 'bun:test';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { readToolProjectFiles } from '#tests/setup/cli/tools.ts';
import { UV_SETTINGS_FILE } from '#cli/config/tools/installers.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { executableLayout } from '#cli/system/processes/programs.ts';
import type { IndexedPythonProject } from '#tests/types/integration.ts';
import { PYTHON_PROJECT_IGNORES } from '#tests/config/setup/sandboxes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { createPythonProject } from '#tests/setup/sandboxes/projects/python.ts';
import { REGISTRY_HOST, AUTHENTICATION_REQUIRED_MESSAGE } from '#tests/config/setup/runner.ts';

import {
    ZIP_FILE_OPTIONS,
    UV_RELEASE_CUTOFF_LINE,
    PYTHON_INDEX_CREDENTIALS,
} from '#tests/config/integration/python.ts';

const resources = new AsyncDisposableStack();

const pythonIndex = Promise.withResolvers<{ url: string }>();

beforeAll(async () => {
    const work = resources.use(await createGitSandbox({}));
    pythonIndex.resolve(resources.use(await createPythonIndex(work.path)));
});

afterAll(() => resources.disposeAsync());

async function createPythonIndex(workFolder: string): Promise<Disposable & { url: string }> {
    await using _source = await createPythonProject(workFolder, { indexFile: UV_SETTINGS_FILE });
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: workFolder,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const binary = join(
        workFolder,
        GSPOT_PATHS.pythonEnvironment,
        executableLayout.environmentFolder,
        `ruff${executableLayout.environmentSuffix}`,
    );
    const inspected = await spawnCommand([binary, '--version'], { cwd: workFolder });
    if (inspected.code !== 0) throw new Error(`Ruff version failed: ${inspected.stderr}`);
    const version = /^ruff (?<version>\d+\.\d+\.\d[-+\w.]*)$/u.exec(inspected.stdout.trim())?.groups?.['version'];
    if (version === undefined) throw new Error('Ruff version output is invalid.');
    const wheel = `ruff-${version}-py3-none-any.whl`;
    const wheelFiles = await buildWheelFiles(binary, version);
    const archive = zipSync(
        Object.fromEntries(
            wheelFiles.map(([name, bytes]) => [
                name,
                [bytes, name.endsWith(`/${basename(binary)}`) ? ZIP_FILE_OPTIONS.executable : ZIP_FILE_OPTIONS.regular],
            ]),
        ),
    );
    const digest = createHash('sha256').update(archive).digest('hex');
    const { user, password } = PYTHON_INDEX_CREDENTIALS;
    const credentials = `${user}:${password}`;
    const authentication = `Basic ${Buffer.from(credentials).toString('base64')}`;
    const server = Bun.serve({
        hostname: REGISTRY_HOST,
        port: 0,
        fetch(request) {
            if (request.headers.get('authorization') !== authentication)
                return new Response(AUTHENTICATION_REQUIRED_MESSAGE, { status: 401 });
            if (new URL(request.url).pathname.endsWith('.whl')) return new Response(archive);
            const file = {
                filename: wheel,
                url: `/${wheel}`,
                hashes: { sha256: digest },
                'upload-time': '2020-01-01T00:00:00Z',
            };
            return Response.json(
                { meta: { 'api-version': '1.1' }, name: 'ruff', files: [file] },
                { headers: { 'content-type': 'application/vnd.pypi.simple.v1+json' } },
            );
        },
    });
    return {
        url: `http://${user}:${password}@${REGISTRY_HOST}:${String(server.port)}/simple`,
        [Symbol.dispose]: server[Symbol.dispose].bind(server),
    };
}

async function buildWheelFiles(binary: string, version: string): Promise<Array<[string, Buffer]>> {
    const metadata = `ruff-${version}.dist-info`;
    const files: Array<[string, Buffer]> = [
        [`ruff-${version}.data/scripts/${basename(binary)}`, Buffer.from(await readFile(binary))],
        [
            `${metadata}/METADATA`,
            Buffer.from(`Metadata-Version: 2.1
Name: ruff
Version: ${version}
`),
        ],
        [
            `${metadata}/WHEEL`,
            Buffer.from(`Wheel-Version: 1.0
Generator: gspot
Root-Is-Purelib: false
Tag: py3-none-any
`),
        ],
    ];
    const record = files
        .map(
            ([name, bytes]) =>
                `${name},sha256=${createHash('sha256').update(bytes).digest('base64url')},${String(bytes.length)}\r\n`,
        )
        .join('');
    files.push([`${metadata}/RECORD`, Buffer.from(`${record}${metadata}/RECORD,,\r\n`)]);
    return files;
}

async function createIndexedPythonProject(root: string): Promise<IndexedPythonProject> {
    await using resources = new AsyncDisposableStack();
    const index = await pythonIndex.promise;
    const project = resources.use(
        await createPythonProject(root, { indexFile: UV_SETTINGS_FILE, indexUrl: index.url }),
    );
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const projectFiles = await readToolProjectFiles(root, 'uv');
    const owned = resources.move();
    return {
        rootProject: project.rootProject,
        rootConfiguration: project.rootConfiguration,
        files: projectFiles,
        [Symbol.asyncDispose]: owned[Symbol.asyncDispose].bind(owned),
    };
}

test('install from an authenticated uv.toml index keeps the authored project files', async () => {
    await using sandbox = await createGitSandbox({});
    await using project = await createIndexedPythonProject(sandbox.path);
    const { rootProject } = project;
    expect(await readFile(join(sandbox.path, 'pyproject.toml'))).toStrictEqual(rootProject);
    expect(await readFile(join(sandbox.path, '.venv/authored.txt'), 'utf8')).toBe('keep the project environment');
});

test('a fresh Python clone with uv.toml installs the locked tools twice without changing tracked files, and its Python runs from .gspot/.venv', async () => {
    await using sandbox = await createGitSandbox({});
    await using artifacts = await createGitSandbox({});
    await using project = await createPythonProject(sandbox.path, { indexFile: UV_SETTINGS_FILE });
    const firstInstall = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(firstInstall.code, firstInstall.stdout + firstInstall.stderr).toBe(0);
    const { projectFile, lockfile } = await readToolProjectFiles(sandbox.path, 'uv');
    const { rootConfiguration } = project;
    const clone = join(artifacts.path, 'clone');
    commitAll(sandbox.path);
    runGitStep(sandbox.path, ['clone', '--quiet', '--no-local', sandbox.path, clone]);
    expect(existsSync(join(clone, GSPOT_PATHS.pythonEnvironment))).toBe(false);
    for (let round = 0; round < 2; round++) {
        const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
            cwd: clone,
            env: { ...GSPOT_ENVIRONMENT },
        });
        expect(installed.code, installed.stdout + installed.stderr).toBe(0);
        expect(runGitStep(clone, ['status', '--porcelain'])).toBe('');
        expect({
            projectFile: await readFile(join(clone, GSPOT_PATHS.pythonProject)),
            lockfile: await readFile(join(clone, GSPOT_PATHS.uvLockfile)),
            configuration: await readFile(join(clone, UV_SETTINGS_FILE)),
        }).toStrictEqual({ projectFile, lockfile, configuration: rootConfiguration });
    }
    expect(existsSync(join(clone, GSPOT_PATHS.pythonEnvironment, 'pyvenv.cfg'))).toBe(true);
    const python = await spawnCommand(
        [
            join(
                clone,
                GSPOT_PATHS.pythonEnvironment,
                executableLayout.environmentFolder,
                `python${executableLayout.environmentSuffix}`,
            ),
            '--version',
        ],
        { cwd: clone },
    );
    expect(python.code, python.stdout + python.stderr).toBe(0);
});

test('gspot install keeps a package that the project installed from an extra', async () => {
    const metadata = 'local_extra-1.0.0.dist-info';
    const wheel = zipSync({
        'local_extra.py': strToU8('VALUE = 1\n'),
        [`${metadata}/METADATA`]: strToU8('Metadata-Version: 2.1\nName: local-extra\nVersion: 1.0.0\n'),
        [`${metadata}/WHEEL`]: strToU8(
            'Wheel-Version: 1.0\nGenerator: gspot\nRoot-Is-Purelib: true\nTag: py3-none-any\n',
        ),
        [`${metadata}/RECORD`]: strToU8(''),
    });
    await using sandbox = await createGitSandbox({
        '.gitignore': '.venv/\n',
        'gspot.toml': buildSandboxSettings(['python'], {
            ignore: { checks: PYTHON_PROJECT_IGNORES, reason: 'This test exercises the project environment only.' },
            level: 'basic',
        }),
        'pyproject.toml': `[project]
name = "authored"
version = "1.0.0"
requires-python = ">=3.10"
dependencies = []

[project.optional-dependencies]
local = ["local-extra"]

[tool.uv]
package = false

[tool.uv.sources]
local-extra = { path = "wheels/local_extra-1.0.0-py3-none-any.whl" }
`,
        'wheels/local_extra-1.0.0-py3-none-any.whl': wheel,
    });
    const root = sandbox.path;
    for (const command of [['lock'], ['sync', '--locked', '--extra', 'local']]) {
        const step = await spawnCommand(['uv', ...command], { cwd: root });
        expect(step.code, step.stdout + step.stderr).toBe(0);
    }
    commitAll(root);
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFileSystem(root));
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const python = join(
        root,
        '.venv',
        executableLayout.environmentFolder,
        `python${executableLayout.environmentSuffix}`,
    );
    const imported = await spawnCommand([python, '-c', 'import local_extra'], { cwd: root });
    expect(imported.code, imported.stdout + imported.stderr).toBe(0);
});

test('apply keeps a conflicted Python lockfile and install repairs it', async () => {
    await using sandbox = await createGitSandbox({});
    await using project = await createIndexedPythonProject(sandbox.path);
    const { lockfilePath, lockfile } = project.files;
    const { rootConfiguration } = project;
    const conflict = '<<<<<<< interrupted lockfile\n';
    await chmod(lockfilePath, 0o644);
    await writeFile(lockfilePath, conflict);
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    expect(await readFile(lockfilePath, 'utf8')).toBe(conflict);
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const repaired = await readFile(lockfilePath, 'utf8');
    expect(repaired.replace(UV_RELEASE_CUTOFF_LINE, '')).toBe(
        lockfile.toString('utf8').replace(UV_RELEASE_CUTOFF_LINE, ''),
    );
    expect(await readFile(join(sandbox.path, UV_SETTINGS_FILE))).toStrictEqual(rootConfiguration);
});

test('install after a changed release age relocks the Python tools', async () => {
    await using sandbox = await createGitSandbox({});
    await using _project = await createIndexedPythonProject(sandbox.path);
    const relocked = [['set', 'dependencies.min_release_age_days', '14'], ['install']];
    for (const commandArguments of relocked) {
        const output = await spawnCommand([process.execPath, CLI_BIN, ...commandArguments], {
            cwd: sandbox.path,
            env: { ...GSPOT_ENVIRONMENT },
        });
        expect(output.code, output.stdout + output.stderr).toBe(0);
    }
    expect(await readFile(join(sandbox.path, GSPOT_PATHS.uvLockfile), 'utf8')).toContain('exclude-newer-span = "P14D"');
});

test('a repeated install reports No change while a uv-locked project matches its lockfile', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python']),
        'pyproject.toml':
            '[project]\nname = "example"\nversion = "1.0.0"\nrequires-python = ">=3.10"\ndependencies = []\n',
        'main.py': 'VALUE = 1\n',
    });
    const locked = await spawnCommand(['uv', 'lock'], { cwd: sandbox.path });
    expect(locked.code, locked.stdout + locked.stderr).toBe(0);
    commitAll(sandbox.path);
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], options);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const repeated = await spawnCommand([process.execPath, CLI_BIN, 'install', '--json'], options);
    expect(repeated.code, repeated.stdout + repeated.stderr).toBe(0);
    expect(JSON.parse(repeated.stdout)).toMatchObject({ installed: [], written: [], deleted: [], updated: [] });
});
