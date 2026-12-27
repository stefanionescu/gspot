import { join, dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { openSession } from '#cli/engine/session.ts';
import { formatSettingsFile } from '#docs/mock-text.ts';
import { readGitText } from '#cli/repository/git/run.ts';
import type { SetupSettings } from '#docs/types/mocks.ts';
import { INTEGRATIONS } from '#docs/config/integrations.ts';
import { SETUP_LANGUAGES } from '#docs/config/home/mocks.ts';
import { INTEGRATION_PAGES } from '#docs/config/integration/pages.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { planChecks, buildCheckState } from '#cli/engine/plan/checks.ts';
import { INTEGRATION_TIMELINES } from '#docs/config/integration/timelines.ts';

// A check such as pytest needs a test file before the planner can run it.
const PROJECT_FILES: Readonly<Record<string, Record<string, string>>> = {
    javascript: { 'package.json': '{}', 'src/main.js': 'export const name = "orders";' },
    python: { 'tests/test_orders.py': 'def test_orders(): pass', 'pyproject.toml': '[project]\nname = "orders"' },
    supabase: {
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

/**
Check the TOML readers can copy, including the file names and levels that decide which checks run.
*/
export async function checkExamples(): Promise<void> {
    const home = new Set<SetupSettings>(
        SETUP_LANGUAGES.flatMap(({ frameworks }) => frameworks.map(({ settings }) => settings)),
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
