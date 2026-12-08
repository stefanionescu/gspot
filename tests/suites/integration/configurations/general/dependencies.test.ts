import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { CAUGHT_EXAMPLE } from '#docs/config/home/mocks.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SYNCPACK_PACKAGE_FILES } from '#tests/config/integration/general.ts';

function writeKatexLockfile(root: string, version: string): void {
    const project = { name: 'katex-example', private: true, dependencies: { katex: version } };
    const lockfile = {
        name: project.name,
        lockfileVersion: 3,
        requires: true,
        packages: {
            '': { name: project.name, dependencies: project.dependencies },
            'node_modules/katex': {
                version,
                resolved: `https://registry.npmjs.org/katex/-/katex-${version}.tgz`,
            },
        },
    };
    writeFileSync(join(root, 'package.json'), `${JSON.stringify(project, null, 4)}\n`);
    writeFileSync(join(root, 'package-lock.json'), `${JSON.stringify(lockfile, null, 4)}\n`);
}

test('dependencies/syncpack reports each mismatched package.json and passes once the versions match', async () => {
    await using sandbox = await createGitSandbox({
        ...SYNCPACK_PACKAGE_FILES,
        'gspot.toml': buildSandboxSettings(['dependencies', 'javascript'], { level: 'all' }),
    });
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], options);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'dependencies/syncpack', '--json'];
    const mismatched = await spawnCommand(command, options);
    expect(mismatched.code, mismatched.stdout + mismatched.stderr).toBe(1);
    const mismatchedRows = listFindingRows(runReportSchema.parse(JSON.parse(mismatched.stdout)));
    expect(mismatchedRows).toStrictEqual(
        ['packages/app/package.json', 'package.json'].map((file) => ({
            file,
            line: undefined,
            rule: 'SameRangeMismatch',
        })),
    );
    await writeFile(
        join(sandbox.path, 'packages/app/package.json'),
        SYNCPACK_PACKAGE_FILES['package.json'].replace('"root"', '"app"'),
    );
    const corrected = await spawnCommand(command, options);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    const correctedRows = listFindingRows(runReportSchema.parse(JSON.parse(corrected.stdout)));
    expect(correctedRows).toStrictEqual([]);
});

test('osv-scanner reports the katex advisory of the home example, and passes after the override', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['dependencies']) });
    const root = sandbox.path;
    const { pulled, advisory, fix } = CAUGHT_EXAMPLE;
    writeKatexLockfile(root, pulled.version);
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFiles(root));
    const cases: Array<{ version: string; code: number; advisories: string[] }> = [
        { version: pulled.version, code: 1, advisories: [advisory] },
        { version: fix.version, code: 0, advisories: [] },
    ];
    for (const expected of cases) {
        writeKatexLockfile(root, expected.version);
        runGitStep(root, ['add', '-A']);
        const checked = await spawnCommand(
            [process.execPath, CLI_BIN, 'check', '--only', 'dependencies/osv-scanner', '--json'],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        expect(checked.code, checked.stdout + checked.stderr).toBe(expected.code);
        const findings = runReportSchema.parse(JSON.parse(checked.stdout)).checks.flatMap((check) => check.findings);
        const shown = findings.filter((finding) => expected.advisories.includes(finding.rule ?? ''));
        expect(shown.map(({ file, rule }) => ({ file, rule }))).toStrictEqual(
            expected.advisories.map((rule) => ({ file: 'package-lock.json', rule })),
        );
        for (const finding of shown) {
            expect(finding.message).toStartWith(`${pulled.name}@${pulled.version}: `);
            expect(finding.message).toMatch(/ Fixed in \S+(?:, \S+)*\.$/u);
        }
    }
});
