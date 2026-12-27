import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { compareText } from '#cli/system/text/order.ts';
import { buildMiseProject } from '#cli/tools/project-files.ts';
import { NODE_REQUIREMENTS } from '#tests/config/engine/plan.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { listCheckTools, listHostCheckTools, listSecondaryTools } from '#cli/engine/plan/tools.ts';

test.each([...NODE_REQUIREMENTS])(
    'the tools include Node only when an npm tool needs it: $name',
    async ({ configurations, tables, files, needs, skips }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(configurations, { tables }),
            ...files,
        });

        using session = await openSession(sandbox.path);
        const names = new Set(
            session.toolConfigurations.flatMap((configuration) => configuration.tools.map((tool) => tool.name)),
        );
        expect(needs.filter((name) => !names.has(name))).toStrictEqual([]);
        expect(skips.filter((name) => names.has(name))).toStrictEqual([]);
    },
);

test.each([0, 80])(
    'pytest needs its coverage provider only above a zero limit and always lists it among the secondary tools: %d',
    async (lines) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['python', 'pytest'], {
                tables: `[coverage]\nmin_line_percent = ${String(lines)}\n`,
            }),
            'test_math.py': '',
        });
        using session = await openSession(sandbox.path);
        const planned = planChecks(session, { stage: 'push', only: ['pytest/tests'] })[0]!;
        expect(listCheckTools(planned)).toStrictEqual(['pytest', ...(lines === 0 ? [] : ['pytest-cov'])]);
        expect(listSecondaryTools(planned.scope, planned.check, planned.check.command)).toStrictEqual(['pytest-cov']);
    },
);

test('a zero line limit at level all leaves pytest-cov out of the install plan', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python', 'pytest'], {
            level: 'all',
            tables: '[coverage]\nmin_line_percent = { value = 0, reason = "The tests run without coverage." }\n',
        }),
        'test_math.py': '',
    });
    const tools = listHostCheckTools(await openSession(sandbox.path));
    expect(['pytest', 'pytest-cov'].filter((name) => tools.has(name))).toStrictEqual(['pytest']);
});

test('install adds dotenv-linter once an env file exists, and the mise project pins it either way', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    using before = await openSession(sandbox.path);
    await writeFile(join(sandbox.path, '.env.example'), 'API_URL=https://example.com\n');
    using after = await openSession(sandbox.path);
    expect([before, after].map((session) => listHostCheckTools(session).has('dotenv-linter'))).toStrictEqual([
        false,
        true,
    ]);
    const project = buildMiseProject(after.toolConfigurations).content;
    expect(project).toContain('dotenv-linter');
    expect(buildMiseProject(before.toolConfigurations).content).toBe(project);
});

test('Prettier plugins join the selected tools even though checks do not name them', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['astro', 'svelte']),
        'page.astro': '<p>Page</p>\n',
        'Page.svelte': '<p>Page</p>\n',
    });
    using session = await openSession(sandbox.path);
    expect(
        session.toolConfigurations
            .flatMap(({ tools }) => tools.filter(({ prettier }) => prettier !== undefined).map(({ name }) => name))
            .toSorted(compareText),
    ).toStrictEqual(['prettier-plugin-astro', 'prettier-plugin-svelte']);
});
