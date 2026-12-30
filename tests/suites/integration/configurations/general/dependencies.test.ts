import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { writeSandboxFiles } from '#tests/setup/cli/generated-files.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { KATEX_ADVISORY, SYNCPACK_PACKAGE_FILES } from '#tests/config/integration/general.ts';
import { spawnGspot, parseRunResult, listFindingRows, parsePassingReport } from '#tests/setup/cli/commands.ts';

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

test.each([
    { atRoot: true, name: 'and at the root' },
    { atRoot: false, name: 'only' },
])('Syncpack checks both versions with JavaScript in a child $name', async ({ atRoot }) => {
    await using sandbox = await createGitSandbox({
        ...SYNCPACK_PACKAGE_FILES,
        'gspot.toml': buildSandboxSettings(atRoot ? ['dependencies', 'javascript'] : ['dependencies'], {
            level: 'all',
            scopes: [{ path: 'packages/app', configurations: ['javascript'] }],
        }),
    });

    const installed = await spawnGspot(sandbox.path, ['install']);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const commandArguments = ['check', '--only', 'dependencies/syncpack', '--json'];
    const mismatched = await spawnGspot(sandbox.path, commandArguments);
    expect(mismatched.code, mismatched.stdout + mismatched.stderr).toBe(1);
    const mismatchedRows = listFindingRows(parseRunResult(mismatched).report);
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
    const corrected = await spawnGspot(sandbox.path, commandArguments);
    expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'dependencies/syncpack', scope: '' }]);
});

test('osv-scanner reports a katex advisory, and passes after the override', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['dependencies']) });
    const root = sandbox.path;
    const { pulled, advisory, fixed } = KATEX_ADVISORY;
    writeKatexLockfile(root, pulled.version);
    await writeSandboxFiles(root);
    runGitStep(root, ['add', '-A']);
    const args = ['check', '--only', 'dependencies/osv-scanner', '--json'];
    const failed = parseRunResult(await spawnGspot(root, args));
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks).toMatchObject([{ check: 'dependencies/osv-scanner', scope: '', status: 'failed' }]);
    const findings = failed.report.checks[0]!.findings.filter((finding) => finding.rule === advisory);
    expect(findings).toMatchObject([{ file: 'package-lock.json', rule: advisory }]);
    expect(findings[0]!.message).toStartWith(`${pulled.name}@${pulled.version}: `);
    expect(findings[0]!.message).toMatch(/ Fixed in \S+(?:, \S+)*\.$/u);
    writeKatexLockfile(root, fixed.version);
    runGitStep(root, ['add', '-A']);
    const passed = parsePassingReport(await spawnGspot(root, args));
    expect(passed.checks).toMatchObject([{ check: 'dependencies/osv-scanner', scope: '' }]);
});

test('syncpack skips a project that selects JavaScript nowhere', async () => {
    await using sandbox = await createGitSandbox({
        ...SYNCPACK_PACKAGE_FILES,
        'gspot.toml': buildSandboxSettings(['dependencies'], { level: 'all' }),
    });
    const output = await spawnGspot(sandbox.path, ['check', '--only', 'dependencies/syncpack', '--json', '--verbose']);
    expect(output.code, output.stdout + output.stderr).toBe(0);
    expect(parseRunResult(output).report.checks).toMatchObject([
        {
            check: 'dependencies/syncpack',
            status: 'skipped',
            cause: 'condition',
            note: expect.stringContaining('javascript') as string,
        },
    ]);
});
