import { join, dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { strict as assert } from 'node:assert';
import { openSession } from '#cli/engine/session.ts';
import { formatSettingsFile } from '#docs/mock-text.ts';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { runCheckPlan } from '#cli/engine/run/checks.ts';
import { readGitText } from '#cli/repository/git/run.ts';
import { SETUP_GROUPS } from '#docs/config/home/mocks.ts';
import type { SetupSettings } from '#docs/types/mocks.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { INTEGRATIONS } from '#docs/config/integrations.ts';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { INTEGRATION_PAGES } from '#docs/config/integration/pages.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { selectCheckCode } from '#cli/configurations/check-registry.ts';
import { planChecks, buildCheckState } from '#cli/engine/plan/checks.ts';
import { INTEGRATION_TIMELINES } from '#docs/config/integration/timelines.ts';

const MIGRATION_EXAMPLES = { total: 2, line: 2, column: 26 } as const;

// A check such as pytest needs a test file before the planner can run it.
const PROJECT_FILES: Readonly<Record<string, Record<string, string>>> = {
    javascript: { 'package.json': '{}', 'src/main.js': 'export const name = "orders";' },
    python: { 'tests/test_orders.py': 'def test_orders(): pass', 'pyproject.toml': '[project]\nname = "orders"' },
    supabase: {
        'supabase/config.toml': '[auth]',
        'supabase/functions/orders/index.ts': 'export const name = "orders";',
        'supabase/migrations/20261204_orders.sql': 'SELECT 1;',
    },
    swift: {
        'Package.swift': '// swift-tools-version: 6.0',
        'Tests/OrdersTests.swift': 'import XCTest\nfinal class OrdersTests: XCTestCase {}',
    },
    typescript: {
        'tsconfig.json': '{}',
        'src/orders.test.ts': 'test("orders", () => {});',
        'src/style.css': 'body {}',
    },
};

async function prepareExampleProject(root: string, settings: SetupSettings) {
    writeFileSync(join(root, 'gspot.toml'), formatSettingsFile(settings));
    using session = await openSession(root, { offline: true });
    const [scope] = session.scopes;
    if (scope === undefined) throw new Error('An example project has no scope.');
    const names = scope.configurations.map(({ name }) => name).toSorted();
    for (const name of settings.configurations) assert.ok(names.includes(name), `Missing configuration ${name}`);
    const checks = new Map(planChecks(session, { stage: 'any' }).map((planned) => [planned.check.id, planned]));
    return { names, tables: scope.settings.tables, checks };
}

async function checkDefaults(root: string, slug: string, settings: SetupSettings): Promise<void> {
    const before = await prepareExampleProject(root, {
        configurations: slug === 'nextjs' ? ['typescript', 'nextjs', 'react', 'react-dom'] : settings.configurations,
        tables: { ...settings.tables, javascript: { import_extension: 'extensionless' } },
    });
    const after = await prepareExampleProject(root, settings);
    assert.ok(isDeepStrictEqual(after.names, before.names), `${slug} changed the list of configurations`);
    assert.ok(isDeepStrictEqual(after.tables, before.tables), `${slug} changed the settings`);
    const enabled = new Set(after.checks.keys());
    const defaults = new Set(before.checks.keys());
    assert.ok(isDeepStrictEqual(enabled, defaults), `${slug} changed the checks`);
}

function writeExampleFiles(root: string, paths: string[], settings: SetupSettings, slug: string): void {
    const files: Record<string, string> = Object.fromEntries(paths.map((path) => [path, '']));
    const configurations = new Set<string>(settings.configurations);
    if (slug === 'nextjs') configurations.add('typescript');
    if (configurations.has('typescript')) configurations.add('javascript');
    for (const name of configurations) Object.assign(files, PROJECT_FILES[name]);
    for (const [file, content] of Object.entries(files)) {
        const path = join(root, file);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, `${content}\n`);
    }
}

// Running the published snippets catches changes to the guide itself.
async function checkMigrationExample(): Promise<void> {
    const file = 'migrations/1_orders.sql';
    const guide = readFileSync(new URL('../src/content/docs/docs/postgres.mdx', import.meta.url), 'utf8');
    const blocks = fromMarkdown(guide).children.filter((node) => node.type === 'code');
    const sql = blocks.filter((node) => node.meta === `title="${file}"`);
    assert.equal(sql.length, MIGRATION_EXAMPLES.total);
    const settings = blocks.find((node) => node.lang === 'toml' && node.value.includes('test_runs'));
    assert.ok(settings);
    using project = createTemporaryFolder();
    const root = project.path;
    await readGitText(root, ['init', '--quiet'], {});
    mkdirSync(join(root, 'migrations'));
    mkdirSync(join(root, 'tests'));
    writeFileSync(join(root, 'gspot.toml'), `configurations=["postgres"]\nlevel="all"\n${settings.value}\n`);
    writeFileSync(
        join(root, 'tests/index.pgsql'),
        'CREATE FUNCTION get_total() RETURNS bigint LANGUAGE sql RETURN public.order_count();',
    );
    writeFileSync(join(root, 'tests/state.pgsql'), 'SELECT get_total();');
    writeFileSync(join(root, 'tests/orders.test.sql'), 'SELECT get_total();');
    const only = ['postgres/migration-dependencies', 'postgres/test-dependencies'];
    for (const [index, example] of sql.entries()) {
        writeFileSync(join(root, file), example.value);
        await readGitText(root, ['add', '.'], {});
        using session = await openSession(root, { offline: true });
        const { report } = await runCheckPlan(session, { generation: CHECK_GENERATION, selectCheckCode, only });
        assert.equal(report.exitCode, index === 0 ? 1 : 0);
        assert.deepEqual(
            report.checks.map((row) => [row.check, row.status]),
            [
                [only[0], index === 0 ? 'failed' : 'passed'],
                [only[1], 'passed'],
            ],
        );
        const findings = report.checks.flatMap((row) => row.findings);
        assert.deepEqual(
            findings.map((row) => [row.file, row.rule, row.line, row.column]),
            index === 0 ? [[file, 'late-object', MIGRATION_EXAMPLES.line, MIGRATION_EXAMPLES.column]] : [],
        );
        if (index === 0) assert.match(findings[0]?.message ?? '', /1_orders\.sql:4:1\b/u);
    }
}

/**
Check the TOML readers can copy, including the file names and levels that decide which checks run.
*/
export async function checkExamples(): Promise<void> {
    await checkMigrationExample();
    const home = new Set<SetupSettings>(
        SETUP_GROUPS.flatMap(({ examples }) => examples.map(({ settings }) => settings)),
    );
    for (const { slug } of INTEGRATIONS) {
        const page = INTEGRATION_PAGES[slug];
        const { findings } = INTEGRATION_TIMELINES[slug];
        const paths = findings.map(({ file }) => file.replace(/:\d+$/u, ''));
        using project = createTemporaryFolder();
        await readGitText(project.path, ['init', '--quiet'], {});
        writeExampleFiles(project.path, paths, page.settings, slug);
        const { checks } = await prepareExampleProject(project.path, page.settings);
        for (const id of page.checks)
            assert.deepEqual(buildCheckState(checks.get(id)), { status: 'on' }, `${slug} ${id}`);
        for (const [index, finding] of findings.entries()) {
            const planned = checks.get(finding.check);
            assert.deepEqual(buildCheckState(planned), { status: 'on' }, finding.check);
            assert.ok(
                planned?.files.some(({ path }) => path === paths[index]) === true,
                `${finding.check} skips ${finding.file}`,
            );
        }
        if (['nextjs', 'react', 'astro', 'svelte', 'vue'].includes(slug))
            await checkDefaults(project.path, slug, page.settings);
        home.delete(page.settings);
    }
    for (const settings of home) {
        using project = createTemporaryFolder();
        await readGitText(project.path, ['init', '--quiet'], {});
        await prepareExampleProject(project.path, settings);
    }
}
