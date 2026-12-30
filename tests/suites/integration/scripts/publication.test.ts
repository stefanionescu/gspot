import { test, expect } from 'bun:test';
import cli from '#cli-package' with { type: 'json' };
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import plugin from '#eslint-plugin-package' with { type: 'json' };
import { runRelease, checkPinAges } from '#cli-scripts/publication.ts';
import { PIN_QUERIES, recordRelease } from '#tests/setup/cli/scripts.ts';

import {
    CLI_REF,
    CLI_TAG,
    UNTAGGED,
    PLUGIN_REF,
    TEST_COMMIT,
    STAGE_REQUEST,
    PREVIOUS_COMMIT,
    PUBLISH_REQUEST,
    RELEASE_REQUEST,
    PUBLISHED_PLUGIN,
    RELEASE_COMMANDS,
} from '#tests/config/integration/scripts.ts';

test.each([
    { name: 'timeout', response: new Error('Request timeout private-marker') },
    { name: 'denied', response: new Error('403 private-marker') },
    { name: 'malformed JSON', response: '{' },
    { name: 'unexpected version text', response: '"garbage"' },
    { name: 'invalid versions', response: '["0.0.1","unexpected"]' },
    { name: 'empty registry result', response: '[]' },
])('an npm $name stops tag creation and publication for both packages', async ({ response }) => {
    for (const { name, version } of [plugin, cli]) {
        for (const action of [RELEASE_REQUEST, PUBLISH_REQUEST]) {
            const query = name === cli.name ? RELEASE_COMMANDS.cli : RELEASE_COMMANDS.plugin;
            const { calls, run, writes } = recordRelease({ [query]: response });
            const error = await captureRejection(runRelease(action, run));
            expect(error.message).toContain(`${name}@${version}`);
            expect(error.message).not.toContain('private-marker');
            expect(calls).not.toContain(RELEASE_COMMANDS.build);
            expect(writes).toStrictEqual([]);
        }
    }
});

test.each([
    'status',
    'head',
    'tests',
    'gspot',
    'pluginRef',
    'pluginTarget',
    'pluginRemote',
    'cliRef',
    'cliTarget',
    'cliRemote',
    'releases',
] as const)('a failed %s lookup leaves both tags and the release alone', async (key) => {
    const failure = new Error('Request lookup failed');
    const { calls, writes, run } = recordRelease({ [RELEASE_COMMANDS[key]]: failure });
    const error = await captureRejection(runRelease(RELEASE_REQUEST, run));
    expect(calls).toContain(RELEASE_COMMANDS[key]);
    expect(error).toBe(failure);
    expect(writes).toStrictEqual([]);
});

test.each([
    { name: 'dirty checkout', key: RELEASE_COMMANDS.status, answer: ' M src/dirty.ts' },
    { name: 'another branch', key: RELEASE_COMMANDS.branch, answer: 'feature' },
    { name: 'malformed remote reply', key: RELEASE_COMMANDS.cliRemote, answer: 'unexpected answer' },
    { name: 'missing tag object', key: RELEASE_COMMANDS.cliRemote, answer: `${TEST_COMMIT}\t${CLI_REF}^{}` },
    { name: 'unknown release list', key: RELEASE_COMMANDS.releases, answer: '{}' },
    { name: 'invalid release page', key: RELEASE_COMMANDS.releases, answer: '[[{}]]' },
])('a $name stops a release before either tag is written', async ({ key, answer }) => {
    const { run, calls, writes } = recordRelease({ ...UNTAGGED, [key]: answer });
    await captureRejection(runRelease(RELEASE_REQUEST, run));
    expect(calls).toContain(key);
    expect(writes).toStrictEqual([]);
});

test.each([
    { annotated: true, name: 'annotated' },
    { annotated: false, name: 'lightweight' },
])('a conflicting $name CLI tag stops the first plugin write', async ({ annotated }) => {
    const remote = annotated
        ? `${TEST_COMMIT}\t${CLI_REF}\n${PREVIOUS_COMMIT}\t${CLI_REF}^{}`
        : `${PREVIOUS_COMMIT}\t${CLI_REF}`;
    const { writes, run } = recordRelease({
        ...UNTAGGED,
        [RELEASE_COMMANDS.cliRef]: CLI_REF,
        [RELEASE_COMMANDS.cliRemote]: remote,
    });
    const error = await captureRejection(runRelease(RELEASE_REQUEST, run));
    expect(error.message).toContain(TEST_COMMIT);
    expect(error.message).toContain(PREVIOUS_COMMIT);
    expect(writes).toStrictEqual([]);
});

test('the CLI tag must match the intended commit even when Git agrees locally and remotely', async () => {
    for (const action of [PUBLISH_REQUEST, RELEASE_REQUEST]) {
        const { writes, run } = recordRelease({
            [RELEASE_COMMANDS.cliTarget]: PREVIOUS_COMMIT,
            [RELEASE_COMMANDS.cliRemote]: `${PREVIOUS_COMMIT}\t${CLI_REF}`,
        });
        const error = await captureRejection(runRelease(action, run));
        expect(error.message).toContain(TEST_COMMIT);
        expect(error.message).toContain(PREVIOUS_COMMIT);
        expect(writes).toStrictEqual([]);
    }
});

test('confirmed absence creates two tags on the tested commit and pushes both atomically', async () => {
    const { run, writes, calls } = recordRelease(UNTAGGED);
    await runRelease(RELEASE_REQUEST, run);
    expect(calls).toContain(RELEASE_COMMANDS.releases);
    expect(calls.filter((command) => command.endsWith(' time --json'))).toStrictEqual(
        PIN_QUERIES.map(({ command }) => command),
    );
    expect(writes).toStrictEqual([
        `git tag eslint-plugin-v${plugin.version} ${TEST_COMMIT}`,
        `git tag ${CLI_TAG} ${TEST_COMMIT}`,
        RELEASE_COMMANDS.push,
        RELEASE_COMMANDS.create,
        RELEASE_COMMANDS.edit,
    ]);
});

test('existing tags and release need no new push or creation, including an older unchanged plugin', async () => {
    const { run, writes, calls } = recordRelease({
        ...PUBLISHED_PLUGIN,
        [RELEASE_COMMANDS.releases]: JSON.stringify([[], [{ tag_name: CLI_TAG }]]),
    });
    await runRelease(RELEASE_REQUEST, run);
    expect(calls).toContain(RELEASE_COMMANDS.pluginDiff);
    expect(writes).toStrictEqual([RELEASE_COMMANDS.edit]);
});

test('a changed plugin requires a new version before either publication or tagging', async () => {
    for (const action of [PUBLISH_REQUEST, RELEASE_REQUEST]) {
        const { run, writes } = recordRelease({
            ...PUBLISHED_PLUGIN,
            [RELEASE_COMMANDS.pluginDiff]: 'packages/eslint-plugin/src/plugin.ts',
        });
        const error = await captureRejection(runRelease(action, run));
        expect(error.message).toContain('Raise its version');
        expect(writes).toStrictEqual([]);
    }
});

test('publish builds only after a clean tree, CI, both registry reads and both pushed tags', async () => {
    const { run, writes, calls } = recordRelease();
    await runRelease(PUBLISH_REQUEST, run);
    expect(writes).toStrictEqual([RELEASE_COMMANDS.publishPlugin, RELEASE_COMMANDS.publishCli]);
    for (const read of ['status', 'tests', 'gspot', 'plugin', 'cli', 'pluginRemote', 'cliRemote'] as const) {
        const index = calls.indexOf(RELEASE_COMMANDS[read]);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(calls.indexOf(RELEASE_COMMANDS.build));
    }
});

test('staging submits both packages for approval and never publishes either directly', async () => {
    const { run, writes } = recordRelease({
        [RELEASE_COMMANDS.stagedCli]: JSON.stringify([{ packageName: cli.name, version: '0.0.1' }]),
    });
    await runRelease(STAGE_REQUEST, run);
    expect(writes).toStrictEqual([RELEASE_COMMANDS.stagePlugin, RELEASE_COMMANDS.stageCli]);
});

test('a retry stages only the missing version and skips a build when both versions await approval', async () => {
    const pending = {
        [RELEASE_COMMANDS.stagedPlugin]: JSON.stringify([{ packageName: plugin.name, version: plugin.version }]),
    };
    const first = recordRelease(pending);
    await runRelease(STAGE_REQUEST, first.run);
    expect(first.writes).toStrictEqual([RELEASE_COMMANDS.stageCli]);
    const again = recordRelease({
        ...pending,
        [RELEASE_COMMANDS.stagedCli]: JSON.stringify([{ packageName: cli.name, version: cli.version }]),
    });
    await runRelease(STAGE_REQUEST, again.run);
    expect(again.calls).not.toContain(RELEASE_COMMANDS.build);
    expect(again.writes).toStrictEqual([]);
});

test.each([
    { name: 'a missing tag', key: RELEASE_COMMANDS.cliRemote, result: '', message: `Push ${CLI_TAG}` },
    { name: 'an invalid staging list', key: RELEASE_COMMANDS.stagedCli, result: '[{}]', message: cli.name },
])('$name stops staging before either upload', async ({ key, result, message }) => {
    const { run, writes, calls } = recordRelease({ [key]: result });
    const error = await captureRejection(runRelease(STAGE_REQUEST, run));
    expect(error.message).toContain(message);
    expect(calls).toContain(key);
    expect(calls).not.toContain(RELEASE_COMMANDS.build);
    expect(writes).toStrictEqual([]);
});

test.each([
    { name: 'dirty', key: RELEASE_COMMANDS.status, result: '?? local.ts' },
    { name: 'failed CI', key: RELEASE_COMMANDS.tests, result: new Error('Request failed') },
    { name: 'missing tag', key: RELEASE_COMMANDS.pluginRemote, result: '' },
    { name: 'wrong plugin commit', key: RELEASE_COMMANDS.pluginRemote, result: `${PREVIOUS_COMMIT}\t${PLUGIN_REF}` },
])('a $name publish attempt never builds or publishes', async ({ key, result }) => {
    const { run, calls, writes } = recordRelease({ [key]: result });
    await captureRejection(runRelease(PUBLISH_REQUEST, run));
    expect(calls).toContain(key);
    expect(calls).not.toContain(RELEASE_COMMANDS.build);
    expect(writes).toStrictEqual([]);
});

test('publish skips the unchanged plugin, and skips the build when both packages exist', async () => {
    const first = recordRelease(PUBLISHED_PLUGIN);
    await runRelease(PUBLISH_REQUEST, first.run);
    expect(first.writes).toStrictEqual([RELEASE_COMMANDS.publishCli]);
    const again = recordRelease({ ...PUBLISHED_PLUGIN, [RELEASE_COMMANDS.cli]: JSON.stringify([cli.version]) });
    await runRelease(PUBLISH_REQUEST, again.run);
    expect(again.calls).not.toContain(RELEASE_COMMANDS.build);
    expect(again.writes).toStrictEqual([]);
});

test.each(['failure', 'cancelled', ''])(
    'a workflow conclusion of "%s" blocks tags and publication',
    async (conclusion) => {
        for (const key of ['tests', 'gspot'] as const) {
            for (const action of [RELEASE_REQUEST, PUBLISH_REQUEST]) {
                const { run, calls, writes } = recordRelease({ [RELEASE_COMMANDS[key]]: conclusion });
                const error = await captureRejection(runRelease(action, run));
                expect(error.message).toContain(`${key}.yml has not passed on ${TEST_COMMIT}`);
                expect(calls).not.toContain(RELEASE_COMMANDS.build);
                expect(writes).toStrictEqual([]);
            }
        }
    },
);

test('a failed pin lookup stops the release before the first write and redacts the registry error', async () => {
    const { command, pin } = PIN_QUERIES[0]!;
    const { run, writes } = recordRelease({ ...UNTAGGED, [command]: new Error('Request private-marker') });
    const error = await captureRejection(runRelease(RELEASE_REQUEST, run));
    expect(error.message).toContain(`Cannot read npm publish times for ${pin}`);
    expect(error.message).not.toContain('private-marker');
    expect(writes).toStrictEqual([]);
});

test.each([
    { name: 'young', time: '2026-01-01T00:00:00.001Z', message: 'wait for the 7 days' },
    { name: 'future', time: '2027-01-01T00:00:00.000Z', message: 'in the future' },
    { name: 'invalid', time: 'not a date', message: 'Invalid publish time' },
    { name: 'invalid day', time: '2025-02-30T00:00:00Z', message: 'Invalid publish time' },
    { name: 'missing', time: undefined, message: 'no publish time' },
    { name: 'invalid JSON', reply: '{', message: 'Invalid JSON' },
    { name: 'wrong shape', reply: '[]', message: 'Unexpected answer' },
])('a $name release time identifies the offending npm pin', async (sample) => {
    const { command, pin, version } = PIN_QUERIES.at(-1)!;
    const reply = 'reply' in sample ? sample.reply : JSON.stringify({ [version]: sample.time });
    const { run } = recordRelease({ [command]: reply });
    const error = await captureRejection(checkPinAges(run, Date.parse('2026-01-08T00:00:00.000Z')));
    expect(error.message).toContain(sample.message);
    expect(error.message).toContain(pin);
});

test('the age check accepts the exact cutoff, skips Gspot and limits simultaneous npm queries', async () => {
    const { command, version } = PIN_QUERIES[0]!;
    const { calls, run } = recordRelease({ [command]: JSON.stringify({ [version]: '2026-01-01T00:00:00.000Z' }) });
    let active = 0;
    let peak = 0;
    await checkPinAges(async (program, ...commandArguments) => {
        active++;
        peak = Math.max(peak, active);
        const reply = await run(program, ...commandArguments);
        active--;
        return reply;
    }, Date.parse('2026-01-08T00:00:00.000Z'));
    expect(peak).toBe(8);
    expect(calls).toStrictEqual(PIN_QUERIES.map(({ command }) => command));
    expect(calls.some((command) => command.includes('@gspothq/'))).toBe(false);
});
