import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { assertCheckSample } from '#tests/setup/cli/samples.ts';
import { createSandbox } from '#tests/setup/sandboxes/create.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    MESSAGE_LAYOUTS,
    MESSAGE_ARGUMENTS,
    TRANSLATION_SAMPLE,
    TRANSLATION_TABLES,
    TRANSLATION_SANDBOX,
    TRANSLATION_FINDINGS,
} from '#tests/config/configurations/library/translations.ts';

test('a missing base locale is reported and restoring it enables key comparisons', async () => {
    await using sandbox = await createGitSandbox({
        'messages/de.json': '{}',
        'package.json': JSON.stringify({ dependencies: TRANSLATION_SANDBOX.dependencies }),
        'gspot.toml': buildSandboxSettings(['translations'], { level: 'all', tables: TRANSLATION_TABLES }),
    });

    const missing = await runSandboxCheck(sandbox.path, 'translations/messages', { paths: ['messages/de.json'] });
    expect(missing).toMatchObject([{ file: 'messages/en.json', rule: 'base-locale' }]);
    await writeFile(join(sandbox.path, 'messages/en.json'), '{"heading":"Welcome"}');
    const compared = await runSandboxCheck(sandbox.path, 'translations/messages', {
        paths: ['messages/de.json', 'messages/en.json'],
    });
    expect(compared).toMatchObject([{ file: 'messages/de.json', rule: 'missing-key' }]);
});

test('translations/messages reports message in messages/de.json and passes after the fix', async () => {
    await using repository = await createSandbox(TRANSLATION_SANDBOX);
    await assertCheckSample(repository, TRANSLATION_SAMPLE);
});

test.each([...MESSAGE_LAYOUTS])(
    'each message file compares with its own base locale file: $layout',
    async ({ files, expected }) => {
        await using sandbox = await createGitSandbox({
            ...files,
            'package.json': JSON.stringify({ dependencies: TRANSLATION_SANDBOX.dependencies }),
            'gspot.toml': buildSandboxSettings(['translations'], { level: 'all', tables: TRANSLATION_TABLES }),
        });
        const findings = await runSandboxCheck(sandbox.path, 'translations/messages');
        expect(findings.map(({ file, rule, message }) => ({ file, rule, message }))).toStrictEqual(
            expected.map(({ file, key }) => ({
                file,
                rule: 'missing-key',
                message: expect.stringContaining(key) as string,
            })),
        );
    },
);

test('a translation keeps the arguments, tags, and select keys of its base message, and its own plural categories', async () => {
    await using sandbox = await createGitSandbox({
        'messages/en.json': JSON.stringify(MESSAGE_ARGUMENTS.base),
        'messages/fr.json': JSON.stringify(MESSAGE_ARGUMENTS.translated),
        'package.json': JSON.stringify({ dependencies: TRANSLATION_SANDBOX.dependencies }),
        'gspot.toml': buildSandboxSettings(['translations'], { level: 'all', tables: TRANSLATION_TABLES }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'translations/messages');
    expect(findings.map(({ file, rule, message }) => ({ file, rule, message }))).toStrictEqual([
        ...TRANSLATION_FINDINGS,
    ]);
});

test('translations/messages reports an empty message', async () => {
    const files = { 'messages/en.json': '{"greeting":"Hello","farewell":"Bye"}' };
    await using changedSandbox = await createGitSandbox({
        ...files,
        'messages/fr.json': '{"greeting":"Bonjour","farewell":""}',
        'package.json': JSON.stringify({ dependencies: TRANSLATION_SANDBOX.dependencies }),
        'gspot.toml': buildSandboxSettings(['translations'], { level: 'all', tables: TRANSLATION_TABLES }),
    });
    const empty = await runSandboxCheck(changedSandbox.path, 'translations/messages');
    expect(empty.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual([
        { file: 'messages/fr.json', line: 1, rule: 'message', message: expect.stringContaining('farewell') as string },
    ]);
});

test('a malformed locale does not hide missing or extra keys in another locale', async () => {
    await using sandbox = await createGitSandbox({
        'messages/en.json': '{"heading":"Welcome"}',
        'messages/de.json': '{',
        'messages/fr.json': '{\n  "extra": "Bonjour"\n}',
        'package.json': JSON.stringify({ dependencies: TRANSLATION_SANDBOX.dependencies }),
        'gspot.toml': buildSandboxSettings(['translations'], { level: 'all', tables: TRANSLATION_TABLES }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'translations/messages');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: 'messages/de.json', line: 1, rule: 'syntax' },
        { file: 'messages/fr.json', line: 1, rule: 'missing-key' },
        { file: 'messages/fr.json', line: 2, rule: 'extra-key' },
    ]);
});

test('a plural branch can print its enclosing count as an argument or a pound sign', async () => {
    await using sandbox = await createGitSandbox({
        'messages/en.json': '{"items":"{count, plural, one {# item} other {# items}}"}',
        'messages/fr.json': '{"items":"{count, plural, one {{count} item} other {{count} items}}"}',
        'package.json': JSON.stringify({ dependencies: TRANSLATION_SANDBOX.dependencies }),
        'gspot.toml': buildSandboxSettings(['translations'], { level: 'all', tables: TRANSLATION_TABLES }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'translations/messages');
    expect(findings).toStrictEqual([]);
});

test('translations/messages in a nested scope reads only the message files of that scope', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': JSON.stringify({ dependencies: TRANSLATION_SANDBOX.dependencies }),
        'messages/en.json': '{"title":"Home"}',
        'messages/de.json': '{"title":"Start"}',
        'apps/backend/messages/en.json': '{"heading":"Backend"}',
        'apps/backend/messages/de.json': '{}',
        'gspot.toml': buildSandboxSettings(['translations'], {
            level: 'all',
            scopes: [{ path: 'apps/backend' }],
            tables: `${TRANSLATION_TABLES}[scope.translations]\nmessages_folder = "messages"\n`,
        }),
    });
    expect(await runSandboxCheck(sandbox.path, 'translations/messages', { scope: '' })).toStrictEqual([]);
    const nested = await runSandboxCheck(sandbox.path, 'translations/messages', { scope: 'apps/backend' });
    expect(nested.map(({ file }) => file)).toStrictEqual(['apps/backend/messages/de.json']);
});

test('an empty messages folder reports the base locale file', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': JSON.stringify({ dependencies: TRANSLATION_SANDBOX.dependencies }),
        'gspot.toml': buildSandboxSettings(['translations'], { level: 'all', tables: TRANSLATION_TABLES }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'translations/messages');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'messages/en.json', rule: 'base-locale' },
    ]);
});

test('init finds the next-intl messages folder', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true,"dependencies":{"next-intl":"4.0.0"}}',
        'messages/en.json': '{"title":"Shop"}\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings).toMatchObject({ translations: { messages_folder: 'messages' } });
});

test('init writes the messages folder of a nested scope relative to that scope', async () => {
    await using sandbox = await createGitSandbox({
        'apps/web/package.json': '{"private":true,"dependencies":{"next-intl":"4.0.0"}}',
        'apps/web/messages/en.json': '{"title":"Shop"}\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings).toMatchObject({ scope: [{ path: 'apps/web', translations: { messages_folder: 'messages' } }] });
});
