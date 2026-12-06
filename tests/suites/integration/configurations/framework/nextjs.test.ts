import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { existsSync, realpathSync } from 'node:fs';
import { listPackagePins } from '#cli/tools/pins.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { compareText } from '#cli/system/text/order.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { tsconfigSchema } from '#tests/schemas/setup.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { readTsconfig } from '#cli/parsers/projects/tsconfig.ts';
import { changeSandbox } from '#tests/setup/sandboxes/changes.ts';
import workspacePackage from '#root-package' with { type: 'json' };
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';

import {
    NEXT_PACKAGE,
    NEXTJS_SANDBOX,
    REFERENCE_PROJECT_FILES,
    REFERENCED_PROJECT_FINDING,
} from '#tests/config/integration/sites.ts';

const npmPins = listPackagePins(readConfigurations().values().toArray()).npm;

const dependencies = Object.fromEntries(
    Object.entries({
        next: SANDBOX_PACKAGES.next,
        ...NEXT_PACKAGE.dependencies,
        react: SANDBOX_PACKAGES.react,
        'react-dom': SANDBOX_PACKAGES['react-dom'],
        typescript: npmPins['typescript']!,
        '@types/react': SANDBOX_PACKAGES['@types/react'],
        '@types/node': workspacePackage.devDependencies['@types/node'],
    }).toSorted(([left], [right]) => compareText(left, right)),
);

const installedSandbox = createSharedSandbox({
    ...NEXTJS_SANDBOX,
    dependencies,
    files: {
        ...NEXTJS_SANDBOX.files,
        'package.json': `${JSON.stringify({ ...NEXT_PACKAGE, dependencies }, null, JSON_INDENT)}\n`,
    },
});

test('nextjs/tsc generates types and checks a referenced project without writing build output', async () => {
    const { root } = installedSandbox();
    const parsed = readTsconfig(root, join(root, 'tsconfig.json'), {
        root: realpathSync(root),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    })!.raw;
    const authored = JSON.stringify({
        ...parsed,
        references: [{ path: './compiler-ref' }],
        exclude: [...(tsconfigSchema.parse(parsed).exclude ?? []), 'compiler-ref/**'],
    });
    await using _sourceChange = await changeSandbox(installedSandbox(), {
        files: { ...REFERENCE_PROJECT_FILES, 'tsconfig.json': authored },
    });
    const failedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'nextjs/tsc', '--json'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks).toMatchObject([
        { check: 'nextjs/tsc', status: 'failed', findings: [REFERENCED_PROJECT_FINDING] },
    ]);
    await writeFile(join(root, 'compiler-ref/source.ts'), 'export const value: number = 1;\n');
    const passedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'nextjs/tsc', '--json'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const passed = { ...passedOutput, report: runReportSchema.parse(JSON.parse(passedOutput.stdout)) };
    expect(passed.code, passed.stdout + passed.stderr).toBe(0);
    expect(passed.report.checks).toMatchObject([{ check: 'nextjs/tsc', status: 'passed', findings: [] }]);
    expect(await readFile(join(root, 'tsconfig.json'), 'utf8')).toBe(authored);
    expect(await readFile(join(root, 'compiler-ref/tsconfig.json'), 'utf8')).toBe(
        REFERENCE_PROJECT_FILES['compiler-ref/tsconfig.json'],
    );
    expect(existsSync(join(root, 'compiler-ref/dist/source.js'))).toBe(false);
    expect(existsSync(join(root, 'compiler-ref/tsconfig.tsbuildinfo'))).toBe(false);
});
