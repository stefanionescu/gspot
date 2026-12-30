import { testdir } from 'testdirs';
import { basename } from 'node:path';
import { test, expect } from 'bun:test';
import { prepareEslint } from '#tests/setup/eslint/lint.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { ZUSTAND_FILES, ZUSTAND_SETTINGS } from '#tests/config/configurations/library/zustand.ts';

test('at basic, Zustand store files keep your import restrictions and other files get the Zustand restriction', async () => {
    await using sandbox = await testdir({
        ...ZUSTAND_FILES,
        'gspot.toml': buildSandboxSettings(['javascript', 'zustand'], {
            tables: ZUSTAND_SETTINGS,
            level: 'basic',
        }),
    });

    const eslint = await prepareEslint(sandbox.path);
    const results = await eslint.lintFiles(['src/widget.js', 'src/store.js']);
    const ruleId = 'no-restricted-imports';
    const reports = Object.fromEntries(
        results.map(({ filePath, messages }) => [
            basename(filePath),
            messages.filter((message) => message.ruleId === ruleId || message.ruleId === null || message.fatal),
        ]),
    );
    const storage = { ruleId, line: 2, message: expect.stringContaining('Use the storage service.') as string };
    expect(reports).toMatchObject({
        'store.js': [storage],
        'widget.js': [{ ruleId, line: 1 }, storage, { ruleId, line: 3 }],
    });
});
