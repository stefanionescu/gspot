import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { doctorOutputSchema } from '#tests/schemas/setup.ts';
import { runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { changeSandbox } from '#tests/setup/sandboxes/changes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';
import { ASTRO_PAGE, ASTRO_PAGE_PATH } from '#tests/config/integration/components.ts';
import { ANSWER_MODULE, COMPONENT_TSCONFIG } from '#tests/config/integration/general.ts';

const installedSandbox = createSharedSandbox({
    configurations: ['typescript', 'astro', 'format'],
    dependencies: { astro: SANDBOX_PACKAGES.astro },
    json: { 'tsconfig.json': COMPONENT_TSCONFIG },
    files: { 'src/answer.ts': ANSWER_MODULE, [ASTRO_PAGE_PATH]: ASTRO_PAGE },
});

test('ESLint, astro check, and Prettier each report a finding in one Astro project and pass after each fix', async () => {
    const { root } = installedSandbox();
    const lintedOutput = await runCheckOnChanges(installedSandbox(), {
        check: 'javascript/eslint',
        files: {
            [ASTRO_PAGE_PATH]: `${ASTRO_PAGE}{[title].map((text) => <b>{text}</b>)}
<div set:html={title} />
<script>
    import './answer';
</script>
`,
            'src/pages/answer.ts': ANSWER_MODULE,
        },
    });
    const linted = { ...lintedOutput, report: runReportSchema.parse(JSON.parse(lintedOutput.stdout)) };
    expect(linted.code, linted.stdout + linted.stderr).toBe(1);
    expect(listFindingRows(linted.report)).toStrictEqual([
        { file: ASTRO_PAGE_PATH, line: 8, rule: 'astro/no-set-html-directive' },
    ]);
    const typedOutput = await runCheckOnChanges(installedSandbox(), {
        check: 'astro/astro-check',
        files: { [ASTRO_PAGE_PATH]: ASTRO_PAGE.replace('const title: string', 'const title: number') },
    });
    const typed = { ...typedOutput, report: runReportSchema.parse(JSON.parse(typedOutput.stdout)) };
    expect(typed.code, typed.stdout + typed.stderr).toBe(1);
    expect(typed.report.checks[0]!.findings).toMatchObject([
        {
            file: ASTRO_PAGE_PATH,
            line: 2,
            column: 7,
            rule: 'ts(2322)',
        },
    ]);
    await writeFile(join(root, ASTRO_PAGE_PATH), ASTRO_PAGE.replace('<h1>{title}</h1>', '<h1>{title}</h1   >'));
    const looseOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'format/prettier', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const loose = { ...looseOutput, report: runReportSchema.parse(JSON.parse(looseOutput.stdout)) };
    expect(loose.code, loose.stdout + loose.stderr).toBe(1);
    expect(loose.report.checks[0]!.findings.map(({ file }) => file)).toStrictEqual([ASTRO_PAGE_PATH]);
    const fixed = await spawnCommand([process.execPath, CLI_BIN, 'check', '--fix', '--only', 'format/prettier'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(fixed.code, fixed.stdout + fixed.stderr).toBe(0);
    expect(await readFile(join(root, ASTRO_PAGE_PATH), 'utf8')).toBe(ASTRO_PAGE);
    const clean = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--json', '--only', 'javascript/eslint,astro/astro-check'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(clean.code, clean.stdout + clean.stderr).toBe(0);
});

test('install and doctor accept astro-check when the project has a type error', async () => {
    const sandbox = installedSandbox();
    await using _change = await changeSandbox(sandbox, {
        files: { [ASTRO_PAGE_PATH]: ASTRO_PAGE.replace('const title: string', 'const title: number') },
    });
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: sandbox.root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const diagnosed = await spawnCommand([process.execPath, CLI_BIN, 'doctor', '--json'], {
        cwd: sandbox.root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const report = doctorOutputSchema.parse(JSON.parse(diagnosed.stdout));
    expect(report.tools.find(({ name }) => name === 'astro-check')).toMatchObject({ state: 'ok' });
});
