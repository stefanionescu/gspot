import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import type { GspotError } from '#cli/system/errors.ts';
import type { RunSelection } from '#cli/types/engine.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { isActive, planChecks } from '#cli/engine/plan/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { NOTES_IGNORE_TABLES, SCOPE_WIDE_IGNORE_CASES, EVERY_PATH_IGNORE_TABLES } from '#tests/config/engine/plan.ts';

test('a check takes no file of another selected language in its scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python', 'bash']),
        'source.sh': 'echo example\n',
    });

    const session = await openSession(sandbox.path);
    expect(
        planChecks(session, { stage: 'all', only: ['python/ruff'] }).map((planned) => ({
            check: planned.check.id,
            files: planned.files.length,
            active: isActive(planned),
        })),
    ).toStrictEqual([{ check: 'python/ruff', files: 0, active: false }]);
});

test.each([...SCOPE_WIDE_IGNORE_CASES])(
    'an ignore of a whole scope keeps the replaced check running there and nowhere else: $paths',
    async ({ paths, ignored }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['typescript'], {
                rules: true,
                scopes: [
                    { path: 'api', configurations: ['nextjs'] },
                    { path: 'web', configurations: ['nextjs'] },
                ],
                tables: stringify({
                    ignore: [
                        {
                            check: 'nextjs/tsc',
                            paths: [...paths],
                            reason: 'The API check is provided by its own native build pipeline.',
                        },
                    ],
                }),
            }),
            'api/app/page.tsx': 'export default function Page() { return null; }',
            'web/app/page.tsx': 'export default function Page() { return null; }',
        });

        const session = await openSession(sandbox.path);
        const plannedChecks = planChecks(session, { stage: 'all', only: ['nextjs/tsc', 'typescript/tsc'] });
        const scopes = plannedChecks.filter((planned) => ['api', 'web'].includes(planned.scope.path));
        const results = new Map(
            scopes.map((planned) => [`${planned.scope.path}:${planned.check.id}`, planned.skip?.cause]),
        );
        expect(results).toStrictEqual(
            new Map([
                ['api:nextjs/tsc', ignored ? 'ignore' : undefined],
                ['api:typescript/tsc', ignored ? undefined : 'replaced'],
                ['web:nextjs/tsc', undefined],
                ['web:typescript/tsc', 'replaced'],
            ]),
        );
    },
);

test('all plans history checks once at the root and only for pushed commits', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['commits', 'secrets'], {
            level: 'all',
            scopes: [{ path: 'app', configurations: ['commits', 'secrets'] }],
            tables: stringify({
                command_check: [
                    {
                        id: 'sandbox/once',
                        command: ['git', 'log'],
                        paths: ['source.txt', 'app/source.txt'],
                        stage: 'push',
                    },
                ],
            }),
        }),
        'source.txt': 'Root source.\n',
        'app/source.txt': 'Child source.\n',
    });
    const session = await openSession(sandbox.path);
    const names = ['commits/commitlint-pushed', 'secrets/gitleaks-pushed'];
    const pushed: RunSelection = { content: 'commit', paths: [], commits: ['selected'] };
    const plannedChecks = planChecks(session, { stage: 'push', only: [...names, 'sandbox/once'], selection: pushed });
    expect(plannedChecks.map((planned) => planned.scope.path)).toStrictEqual([...names.map(() => ''), '']);
    expect(plannedChecks.map((planned) => isActive(planned, pushed))).toStrictEqual([...names.map(() => true), false]);
    const empty: RunSelection = { content: 'commit', paths: [], commits: [] };
    expect(
        planChecks(session, { stage: 'push', only: names, selection: empty }).map((planned) =>
            isActive(planned, empty),
        ),
    ).toStrictEqual(names.map(() => false));
    const shallow: RunSelection = { content: 'commit', shallow: true };
    expect(() => planChecks(session, { stage: 'push', only: ['secrets/gitleaks-pushed'], selection: shallow })).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'git',
            message: expect.stringContaining('secrets/gitleaks-pushed') as string,
        }),
    );
    expect(planChecks(session, { stage: 'push', only: ['sandbox/once'], selection: shallow })).toHaveLength(1);
});

test('vue/vue-tsc replaces typescript/tsc only while it runs', async () => {
    const check = 'vue/vue-tsc';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript', 'vue']),
        'source.ts': 'export const port = 8080;\n',
        'src/App.vue': '<template><p>App</p></template>',
    });
    const session = await openSession(sandbox.path);
    const options = { stage: 'all' as const, only: ['typescript/tsc', check] };
    expect(planChecks(session, options).find(({ check }) => check.id === 'typescript/tsc')?.skip).toStrictEqual({
        cause: 'replaced',
        note: expect.stringContaining(check) as string,
    });
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings(['typescript', 'vue'], {
            tables: stringify({ ignore: [{ check, reason: 'The separate compiler checks this source.' }] }),
        }),
    );
    const ignored = await openSession(sandbox.path);
    expect(planChecks(ignored, options).find(({ check }) => check.id === 'typescript/tsc')?.skip).toBeUndefined();
    expect(
        planChecks(session, { ...options, only: ['typescript/tsc'] }).find(({ check }) => check.id === 'typescript/tsc')
            ?.skip,
    ).toBeUndefined();
});

test('stage all leaves out message checks even when only names one', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['commits'], { level: 'all' }) });
    const session = await openSession(sandbox.path);
    expect(
        planChecks(session, { stage: 'all', only: ['commits/commitlint'] }).map(({ check }) => check.id),
    ).toStrictEqual([]);
    expect(
        planChecks(session, {
            stage: 'message',
            only: ['commits/commitlint'],
            selection: { content: 'message', messageFile: 'message.txt' },
        }).map(({ check, scope }) => [check.id, scope.path]),
    ).toStrictEqual([['commits/commitlint', '']]);
});

test('a check selected in two scopes runs once at the root', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docker'], {
            scopes: [{ path: 'app', configurations: ['docker'] }],
        }),
        Dockerfile: 'FROM scratch\n',
        'app/Dockerfile': 'FROM scratch\n',
    });
    const session = await openSession(sandbox.path);
    expect(
        planChecks(session, { stage: 'all', only: ['docker/dockerignore'] }).map(({ check, scope }) => [
            check.id,
            scope.path,
        ]),
    ).toStrictEqual([['docker/dockerignore', '']]);
});

test('a replacer with no matching files leaves the original check active', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript', 'vue']),
        'source.ts': 'export const value = 1;\n',
    });
    const session = await openSession(sandbox.path);
    expect(
        planChecks(session, { stage: 'push', only: ['typescript/tsc', 'vue/vue-tsc'] }).map((planned) => ({
            check: planned.check.id,
            active: isActive(planned),
            skip: planned.skip,
        })),
    ).toStrictEqual([
        { check: 'typescript/tsc', active: true, skip: undefined },
        { check: 'vue/vue-tsc', active: false, skip: undefined },
    ]);
});

test.each([
    ['vue', 'vue/vue-tsc', 'App.vue'],
    ['svelte', 'svelte/svelte-check', 'App.svelte'],
    ['nextjs', 'nextjs/tsc', 'app/page.tsx'],
] as const)('excluding the %s compiler restores typescript/tsc in that scope', async (configuration, id, file) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript', configuration]),
        'source.ts': 'export const value = 1;\n',
        [file]: '<p>Hello</p>\n',
    });
    using session = await openSession(sandbox.path);
    const options = { stage: 'push' as const, only: ['typescript/tsc', id] };
    const before = planChecks(session, options);
    expect(before.find(({ check }) => check.id === 'typescript/tsc')?.skip).toMatchObject({
        cause: 'replaced',
        note: expect.stringContaining(id) as string,
    });
    const plannedChecks = planChecks(session, { ...options, skip: [id] });
    expect(plannedChecks.map(({ check }) => check.id)).toStrictEqual(['typescript/tsc']);
    expect(plannedChecks[0]?.skip).toBeUndefined();
    expect(isActive(plannedChecks[0]!)).toBe(true);
});

test('explicit paths intersect the staged set', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript']),
        'first.js': 'export const first = 1;\n',
        'second.js': 'export const second = 2;\n',
        'third.js': 'export const third = 3;\n',
    });
    const session = await openSession(sandbox.path);
    expect(
        planChecks(session, {
            stage: 'commit',
            only: ['javascript/eslint'],
            paths: ['first.js', 'second.js'],
            selection: { content: 'index', paths: ['second.js', 'third.js'] },
        }).map(({ check, files }) => ({ check: check.id, files: files.map(({ path }) => path) })),
    ).toStrictEqual([{ check: 'javascript/eslint', files: ['second.js'] }]);
});

test('a path-only ignore keeps a staged file from spelling/typos and leaves it to secrets/gitleaks-staged', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: NOTES_IGNORE_TABLES }),
        'notes.md': 'Notes.\n',
    });
    const session = await openSession(sandbox.path);
    expect(
        planChecks(session, {
            stage: 'commit',
            only: ['secrets/gitleaks-staged', 'spelling/typos'],
            selection: { content: 'index', paths: ['notes.md'] },
        }).map(({ check, files, skip }) => ({
            check: check.id,
            isNotesPlanned: files.some(({ path }) => path === 'notes.md'),
            skip: skip?.cause,
        })),
    ).toStrictEqual([
        { check: 'secrets/gitleaks-staged', isNotesPlanned: true, skip: undefined },
        { check: 'spelling/typos', isNotesPlanned: false, skip: 'ignore' },
    ]);
});

test('a path-only ignore of every file turns no secret scan off', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: EVERY_PATH_IGNORE_TABLES }),
        'notes.md': 'Notes.\n',
    });
    const session = await openSession(sandbox.path);
    expect(
        planChecks(session, { stage: 'commit', only: ['secrets/gitleaks-staged'] }).map(({ skip }) => skip),
    ).toStrictEqual([undefined]);
});

test('a skipped history check does not refuse a shallow push', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets'], {
            tables: '[[ignore]]\ncheck = "secrets/gitleaks-pushed"\nreason = "The server scans pushed history."\n',
        }),
        'source.js': 'export const value = 1;\n',
    });
    const session = await openSession(sandbox.path);
    expect(
        planChecks(session, {
            stage: 'push',
            only: ['secrets/gitleaks-pushed'],
            selection: { content: 'commit', shallow: true, commits: ['selected'] },
        }).map(({ check, skip }) => ({ check: check.id, skip })),
    ).toStrictEqual([
        {
            check: 'secrets/gitleaks-pushed',
            skip: { cause: 'ignore', note: expect.stringContaining('The server scans pushed history.') as string },
        },
    ]);
});
