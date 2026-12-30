import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { Level } from '#cli/types/settings.ts';
import { openSession } from '#cli/engine/session.ts';
import { packageFolder } from '#cli/system/package/assets.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { fakePackageFolder } from '#tests/setup/system/fakes.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { readRuleFiles } from '#cli/generation/builders/rule-files.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { listRuleFiles, readConfigurations } from '#cli/manifests/read.ts';

import {
    CI_RULE_CASES,
    LEVEL_ALL_GUIDE,
    LEVEL_ALL_SECTION,
    RUNTIME_RULE_CASES,
    TAILWIND_SCOPE_RULE,
    GUIDE_AFTER_SECTION,
    POSTGRES_RULE_LIMITS,
    TAILWIND_PARENT_RULE,
    GUIDE_BEFORE_SECTION,
    GUIDE_WITHOUT_MARKER,
    PLAYWRIGHT_RULE_CASES,
    POSTGRES_RULE_SETTINGS,
    UNSELECTED_SETTING_RULE,
} from '#tests/config/generation/builders.ts';

const PLACEHOLDER_RULES = readConfigurations()
    .values()
    .flatMap((configuration) =>
        listRuleFiles(configuration)
            .filter(({ source }) => readFileSync(join(packageFolder, source), 'utf8').includes('{setting:'))
            .map(({ path }) => ({ configuration: configuration.name, path })),
    )
    .toArray();

/**
Select the rule files of a sandbox whose one configuration ships the given text as its one rule file.
*/
async function selectGuideContents(text: string, level: Level): Promise<string[]> {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { rules: true, level }),
        'rules/GUIDE.md': text,
    });
    using session = await openSession(sandbox.path);
    const configuration = { ...readConfigurations().get('bash')!, folder: '.', rules: {} };
    const scopes = [{ ...session.scopes[0]!, configurations: [configuration] }];
    await using _assets = await fakePackageFolder(sandbox.path);
    return readRuleFiles({ ...session, scopes }).map(({ content }) => content);
}

test.each([...RUNTIME_RULE_CASES])('$name selects the runtime rules $rules', async ({ runtime, rules }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], { rules: true, level: 'all' }),
        'main.js': `#!/usr/bin/env ${runtime}\nconsole.log("ready");\n`,
        'package.json': JSON.stringify({
            engines: { [runtime]: '>=1' },
        }),
    });
    using session = await openSession(sandbox.path);
    const paths = readRuleFiles(session).map((file) => file.path);
    expect(paths.filter((path) => /^DENO\.md$/u.test(path))).toStrictEqual([...rules]);
});

test.each([...CI_RULE_CASES])('$name', async ({ files, rules }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown'], { rules: true }),
        ...files,
    });
    using session = await openSession(sandbox.path);
    const paths = readRuleFiles(session).map((file) => file.path);
    expect(paths.filter((path) => path === 'CI.md')).toStrictEqual([...rules]);
});

test.each([...PLAYWRIGHT_RULE_CASES])('$name', async ({ files, rules }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], { rules: true }),
        ...files,
    });
    using session = await openSession(sandbox.path);
    const paths = readRuleFiles(session).map((file) => file.path);
    expect(paths.filter((path) => path === 'PLAYWRIGHT.md')).toStrictEqual([...rules]);
});

test('a rule file shows the limit that gspot.toml sets', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown'], {
            rules: true,
            level: 'all',
            tables: '[prose]\nmax_sentence_words = 24\n',
        }),
    });
    using session = await openSession(sandbox.path);
    const writing = readRuleFiles(session).find(({ path }) => path.endsWith('WRITING.md'));
    expect(writing?.content).toContain('Keep a sentence within 24 words');
    expect(writing?.content).not.toContain('{setting:');
});

test('at level basic, a rule file loses its level-all sections with their subsections, but keeps fenced examples and the next heading of the same depth', async () => {
    const text = GUIDE_BEFORE_SECTION + LEVEL_ALL_SECTION + GUIDE_AFTER_SECTION;
    expect(await selectGuideContents(text, 'basic')).toStrictEqual([GUIDE_BEFORE_SECTION + GUIDE_AFTER_SECTION]);
    expect(await selectGuideContents(text, 'all')).toStrictEqual([
        `${GUIDE_BEFORE_SECTION}## Convention\n\nContent.\n\n### Detail\n\n\`\`\`md\n## Not a boundary\n\`\`\`\n\n${GUIDE_AFTER_SECTION}`,
    ]);
});

test('a rule file whose sections are all for level all is written only at all', async () => {
    expect(await selectGuideContents(LEVEL_ALL_GUIDE, 'basic')).toStrictEqual([]);
    expect(await selectGuideContents(LEVEL_ALL_GUIDE, 'all')).toStrictEqual([GUIDE_WITHOUT_MARKER]);
});

test.each([
    { name: 'without tailwindcss', dependencies: {}, rules: [] },
    { name: 'with tailwindcss', dependencies: { tailwindcss: '4.1.0' }, rules: ['TAILWIND.md'] },
])(
    'a rule file that needs a dependency is written only when the repository declares it: $name',
    async ({ dependencies, rules }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['css'], { rules: true, level: 'all' }),
            'package.json': JSON.stringify({ name: 'example', devDependencies: dependencies }),
        });
        using session = await openSession(sandbox.path);
        const paths = readRuleFiles(session).map(({ path }) => path);
        expect(paths.filter((path) => path === 'TAILWIND.md')).toStrictEqual([...rules]);
    },
);

test('a rule file that needs a dependency names only the scopes whose own files declare it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            rules: true,
            level: 'all',
            scopes: [
                { path: 'admin', configurations: ['css'] },
                { path: 'web', configurations: ['css'] },
            ],
        }),
        ...TAILWIND_SCOPE_RULE.files,
    });
    using session = await openSession(sandbox.path);
    const rules = readRuleFiles(session).filter(({ path }) => path === 'TAILWIND.md');
    expect(rules.map(({ scopes }) => scopes)).toStrictEqual([[...TAILWIND_SCOPE_RULE.scopes]]);
});

test('a rule file that needs a dependency names a scope whose nearest package.json above it declares it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            rules: true,
            level: 'all',
            scopes: [{ path: 'web', configurations: ['css'] }],
        }),
        ...TAILWIND_PARENT_RULE.files,
    });
    using session = await openSession(sandbox.path);
    const rules = readRuleFiles(session).filter(({ path }) => path === 'TAILWIND.md');
    expect(rules.map(({ scopes }) => scopes)).toStrictEqual([[...TAILWIND_PARENT_RULE.scopes]]);
});

test.each(PLACEHOLDER_RULES)(
    '$path fills each setting it names when only $configuration is selected',
    async ({ configuration, path }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([configuration], { rules: true, level: 'all' }),
        });
        using session = await openSession(sandbox.path);
        const rules = readRuleFiles(session).filter((rule) => rule.path === path);
        expect(rules).toHaveLength(1);
        expect(rules[0]!.content).toMatch(/^# \S/mu);
        expect(rules[0]!.content).not.toContain('{setting:');
    },
);

test('POSTGRES.md shows a general limit and an SQL limit from gspot.toml, and the defaults of the others', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            rules: true,
            level: 'all',
            tables: POSTGRES_RULE_SETTINGS,
        }),
    });
    using session = await openSession(sandbox.path);
    const postgres = readRuleFiles(session).find(({ path }) => path === 'POSTGRES.md');
    expect(postgres?.content).toMatch(/^# \S/mu);
    for (const limit of POSTGRES_RULE_LIMITS) expect(postgres?.content).toContain(limit);
});

test('POSTGRES.md shows the limits of the sub-scope that selects PostgreSQL when the root does not', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            rules: true,
            level: 'all',
            scopes: [{ path: 'db', configurations: ['postgres'] }],
        }),
        'db/migrations/0001_init.sql': 'CREATE TABLE notes (id bigint PRIMARY KEY);\n',
    });
    using session = await openSession(sandbox.path);
    const postgres = readRuleFiles(session).find(({ path }) => path === 'POSTGRES.md');
    expect(postgres?.content).toContain('Inline functions of 2 statements or fewer');
});

test('a rule file that names a setting of an unselected configuration is refused', async () => {
    const error = await captureRejection(selectGuideContents(UNSELECTED_SETTING_RULE.text, 'all'));
    expect(error.message).toBe(UNSELECTED_SETTING_RULE.message);
});
