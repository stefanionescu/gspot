import { join, dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { strict as assert } from 'node:assert';
import type { Page, Locator } from 'playwright';
import { openSession } from '#cli/engine/session.ts';
import { formatSettingsFile } from '#docs/mock-text.ts';
import type { PageFailure } from '#docs/types/pages.ts';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { runCheckPlan } from '#cli/engine/run/checks.ts';
import { readGitText } from '#cli/repository/git/run.ts';
import { SETUP_GROUPS } from '#docs/config/home/mocks.ts';
import type { SetupSettings } from '#docs/types/mocks.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { INTEGRATIONS } from '#docs/config/integrations.ts';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { selectCheckCode } from '#cli/configurations/check-registry.ts';
import { planChecks, buildCheckState } from '#cli/engine/plan/checks.ts';
import { CLI_REFERENCE, selectReferenceConfigurations } from '@gspothq/cli/reference';
import { INTEGRATION_PAGES, INTEGRATION_TIMELINES } from '#docs/config/integration/pages.ts';

const MIGRATION_EXAMPLES = { total: 2, line: 2, column: 26 } as const;

// A check such as pytest needs a test file before the planner can run it.
const PROJECT_FILES: Readonly<Record<string, Record<string, string>>> = {
    cloudflare: { 'wrangler.jsonc': '{}', 'worker-configuration.d.ts': 'interface Env {}' },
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

function writeExampleFiles(root: string, paths: string[], settings: SetupSettings): void {
    const files: Record<string, string> = Object.fromEntries(paths.map((path) => [path, '']));
    const configurations = selectReferenceConfigurations(settings.configurations);
    for (const name of configurations.keys()) Object.assign(files, PROJECT_FILES[name]);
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

async function measureExample(page: Page, id: string): Promise<{ height: number; gap: number; fits: boolean }> {
    return page.locator(`#${id}`).evaluate((panel) => {
        const frame = panel.closest('[data-window]');
        if (!frame) throw new Error(`Missing window around ${panel.id}`);
        const footer = frame.querySelector('.window-footer');
        const pre = panel.querySelector('pre');
        if (!footer || !pre) throw new Error(`Missing code or footer in ${panel.id}`);
        const lines = [...pre.querySelectorAll<HTMLElement>('.line')];
        const gap = footer.getBoundingClientRect().top - pre.getBoundingClientRect().bottom;
        const hasRoom = [pre, ...lines].every((row) => row.scrollWidth <= row.clientWidth + 1);
        const active = [...globalThis.document.querySelectorAll('.setup-file')].filter(
            (file) => !file.closest('[hidden]'),
        );
        return {
            height: frame.getBoundingClientRect().height,
            gap,
            fits: gap >= -1 && hasRoom && active.length === 1 && active[0] === panel && panel.checkVisibility(),
        };
    });
}

async function checkCopy(group: Locator, id: string, expected: string): Promise<PageFailure[]> {
    const failures: PageFailure[] = [];
    await group.locator('.copy-button').press('Enter');
    const copy = await group.evaluate(() => {
        const text = globalThis.document.body.dataset['copy'];
        delete globalThis.document.body.dataset['copy'];
        return text;
    });
    if (copy !== expected)
        failures.push({
            rule: 'copy',
            selector: id,
            text: 'The clipboard differs from the example.',
            measure: copy ?? '',
        });
    return failures;
}

async function checkSettings(page: Page): Promise<PageFailure[]> {
    const failures: PageFailure[] = [];
    const groups = page.locator('.setup-groups [aria-selected="true"]');
    const heights: number[] = [];
    const gaps: number[] = [];
    for (const [index, group] of SETUP_GROUPS.entries()) {
        await groups.press(index === 0 ? 'Home' : 'ArrowRight');
        const panel = page.locator(`#setup-${group.key}-panel`);
        for (const [position, example] of group.examples.entries()) {
            await panel.locator('[aria-selected="true"]').press(position === 0 ? 'Home' : 'ArrowRight');
            const id = `setup-${group.key}-${example.key}-panel`;
            const { height, gap, fits } = await measureExample(page, id);
            heights.push(height);
            gaps.push(gap);
            if (!fits)
                failures.push({
                    rule: 'setup-window',
                    selector: id,
                    text: 'The example does not fit.',
                    measure: String(gap),
                });
            failures.push(...(await checkCopy(panel, id, formatSettingsFile(example.settings))));
        }
    }
    const variation = Math.max(...heights) - Math.min(...heights);
    const unused = Math.min(...gaps);
    if (variation > 1 || unused > 1)
        failures.push({
            rule: 'setup-window',
            selector: '.setup',
            text: 'The window should fit the tallest example.',
            measure: `Height varies by ${variation} px with ${unused} px to spare.`,
        });
    return failures;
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
        writeExampleFiles(project.path, paths, page.settings);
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

/**
Check the first command visitors see and copy, then try each settings example on the home page.
*/
export async function checkSetup(page: Page, route: string): Promise<PageFailure[]> {
    if (route !== '/' && !INTEGRATIONS.some(({ slug }) => route === `/${slug}/`)) return [];
    await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
            value: {
                writeText: (text: string) => {
                    globalThis.document.body.dataset['copy'] = text;
                    return Promise.resolve();
                },
            },
        });
    });
    const bun = CLI_REFERENCE.setup.find(({ name }) => name === 'bun');
    if (bun === undefined) throw new Error('The CLI reference lists no Bun install command.');
    const selector = '[data-install-pill]';
    const pill = page.locator(selector);
    const label = await pill.locator('[data-install-label]').innerText();
    const command = await pill.locator('[data-install-command]').innerText();
    const selected = await pill.locator('[aria-pressed="true"]').getAttribute('data-install-name');
    const failures = await checkCopy(pill, selector, bun.add);
    if (label !== bun.name || selected !== bun.name || command !== bun.add)
        failures.push({
            rule: 'install',
            selector,
            text: 'Expected Bun on first visit.',
            measure: `${label}: ${command}`,
        });
    if (route === '/') failures.push(...(await checkSettings(page)));
    return failures;
}
