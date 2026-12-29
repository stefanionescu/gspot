import { test, expect } from 'bun:test';
import { join, posix } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { compareText } from '#cli/system/text/order.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { NESTJS_PREFIX_RESULTS } from '#tests/config/configurations/general/structure/files.ts';

test("shared-prefixes and file-folder-clashes leave gspot's own file names out", async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript'], { level: 'all' }),
        'gspot/index.ts': 'export const name = "gspot";\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'structure/shared-prefixes')).toStrictEqual([]);
    expect(await runSandboxCheck(sandbox.path, 'structure/file-folder-clashes')).toStrictEqual([]);
});

test('shared-prefixes leaves out the test_ prefix that pytest requires', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['pytest'], { level: 'all' }),
        'tests/test_first.py': '',
        'tests/test_second.py': '',
        'tests/test_third.py': '',
    });
    expect(await runSandboxCheck(sandbox.path, 'structure/shared-prefixes')).toStrictEqual([]);
});

test('shared-prefixes groups files and folders once, and honors an ignore and a raised limit', async () => {
    const settings = buildSandboxSettings(['typescript'], { level: 'all' });
    await using sandbox = await createGitSandbox({
        'gspot.toml': settings,
        'cards/asset-card.ts': '',
        'cards/asset-list.ts': '',
        'cards/asset-row.ts': '',
        'cards/other.ts': '',
        'mixed/turn.ts': '',
        'mixed/turn-flow/first.ts': '',
        'mixed/turn-flow/second.ts': '',
        'fine/index.ts': '',
        'fine/index-page.ts': '',
        'fine/first.ts': '',
        'fine/second.ts': '',
        'components/button.tsx': '',
        'components/button.module.css': '',
        'components/button.test.tsx': '',
        'components/card.tsx': '',
        'paired/api.ts': '',
        'paired/api.d.ts': '',
        'paired/view.mts': '',
        'paired/view.d.mts': '',
        'paired/social.png': '',
        'paired/social.svg': '',
        'npm/package.json': '{}',
        'npm/package-lock.json': '{}',
        'pnpm/pnpm-lock.yaml': '',
        'pnpm/pnpm-workspace.yaml': '',
    });

    const options = { only: ['structure/shared-prefixes'] };
    const initial = await runSandboxChecks(sandbox.path, options);
    expect(initial.report.checks).toMatchObject([
        { check: 'structure/shared-prefixes', scope: '', status: 'failed' },
        { check: 'structure/shared-prefixes', scope: 'npm', status: 'passed', findings: [] },
    ]);
    expect(initial.report.checks[0]?.findings).toMatchObject([
        { file: 'cards/asset-card.ts', rule: 'shared-prefix' },
        { file: 'mixed/turn.ts', rule: 'shared-prefix' },
    ]);
    const allowed = `${
        settings
    }[[ignore]]\ncheck = "structure/shared-prefixes"\npaths = ["cards/**"]\nreason = "Required public names."\n`;
    await writeFile(join(sandbox.path, 'gspot.toml'), allowed);
    const kept = await runSandboxChecks(sandbox.path, options);
    expect(kept.report.checks).toMatchObject([
        { check: 'structure/shared-prefixes', scope: '', status: 'failed' },
        { check: 'structure/shared-prefixes', scope: 'npm', status: 'passed', findings: [] },
    ]);
    expect(kept.report.checks[0]?.findings).toMatchObject([{ file: 'mixed/turn.ts' }]);
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        `${allowed}[limits]\nmin_shared_prefix_files = { value = 3, reason = "Required grouping limit." }\n`,
    );
    const raised = await runSandboxChecks(sandbox.path, options);
    expect(raised.report.checks).toMatchObject([
        { check: 'structure/shared-prefixes', scope: '', status: 'passed', findings: [] },
        { check: 'structure/shared-prefixes', scope: 'npm', status: 'passed', findings: [] },
    ]);
});

test('hook scripts under .husky do not count; other files beside them still do', async () => {
    const folder = '.husky';
    const hooks = Object.fromEntries(
        [folder, `${folder}/nested`, `app/${folder}`, `app/${folder}/nested`].flatMap((path) =>
            ['hook-first.ts', 'hook-second.ts'].map((name) => [`${path}/${name}`, '']),
        ),
    );
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript'], {
            level: 'all',
            scopes: [{ path: 'app', configurations: ['typescript'] }],
        }),
        ...hooks,
        [`${folder}-other/hook-first.ts`]: '',
        [`${folder}-other/hook-second.ts`]: '',
        [`app/${folder}-other/hook-first.ts`]: '',
        [`app/${folder}-other/hook-second.ts`]: '',
        'app/src/action-one.ts': '',
        'app/src/action-two.ts': '',
        'src/action-one.ts': '',
        'src/action-two.ts': '',
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: ['structure/shared-prefixes'] });

    expect(
        report.checks.flatMap((check) => check.findings.map(({ file }) => file)).toSorted(compareText),
    ).toStrictEqual(
        [
            `${folder}-other/hook-first.ts`,
            `app/${folder}-other/hook-first.ts`,
            'app/src/action-one.ts',
            'src/action-one.ts',
        ].toSorted(compareText),
    );
});

test('NestJS kind suffixes do not count in NestJS scopes; JSX files and unknown kinds still do', async () => {
    const sourceFiles: Record<string, string> = {};
    for (const scope of ['', 'app', 'app/deep', 'sibling']) {
        for (const kind of ['controller', 'service']) {
            for (const suffix of ['ts', 'spec.ts']) sourceFiles[posix.join(scope, `feature.${kind}.${suffix}`)] = '';
        }
    }
    await using sandbox = await createGitSandbox({
        ...sourceFiles,
        'gspot.toml': buildSandboxSettings(['typescript'], {
            level: 'all',
            scopes: [{ path: 'app', configurations: ['nestjs'] }, { path: 'app/deep' }, { path: 'sibling' }],
        }),
        'app/jsx.view.tsx': '',
        'app/jsx.service.tsx': '',
        'app/jsx.controller.tsx': '',
        'app/custom.one.ts': '',
        'app/custom.two.ts': '',
        'app/custom.three.ts': '',
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: ['structure/shared-prefixes'] });
    expect(
        report.checks.map(({ scope, findings, status }) => ({
            scope,
            status,
            paths: findings.map(({ file }) => file),
        })),
    ).toStrictEqual([...NESTJS_PREFIX_RESULTS]);
});

test('a folder that carries the prefix as its name and Swift files named after their types report nothing', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript', 'swift'], { level: 'all' }),
        'invoice/invoice-list.ts': '',
        'invoice/invoice-row.ts': '',
        'Sources/InvoiceList.swift': '',
        'Sources/InvoiceRow.swift': '',
    });
    expect(await runSandboxCheck(sandbox.path, 'structure/shared-prefixes')).toStrictEqual([]);
});

test('snake_case and PascalCase siblings share their first word', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript'], { level: 'all' }),
        'snake/invoice_list.ts': '',
        'snake/invoice_row.ts': '',
        'pascal/InvoiceList.ts': '',
        'pascal/InvoiceRow.ts': '',
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/shared-prefixes');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'pascal/InvoiceList.ts', rule: 'shared-prefix' },
        { file: 'snake/invoice_list.ts', rule: 'shared-prefix' },
    ]);
});
