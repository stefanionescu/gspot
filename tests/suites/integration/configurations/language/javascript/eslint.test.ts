import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { ESLINT_SANDBOX, DEBUGGER_SAMPLE, JAVASCRIPT_MODULE } from '#tests/config/integration/javascript.ts';

const eslintSandbox = createSharedSandbox({ ...ESLINT_SANDBOX, level: 'basic' });

const strictSandbox = createSharedSandbox({ ...ESLINT_SANDBOX, level: 'all' });

test('javascript/eslint runs with only the packages that the javascript configuration installs', async () => {
    await assertCheckSample(eslintSandbox(), DEBUGGER_SAMPLE, runCheckOnChanges);
});

test('javascript/import-cycles reports a cycle and skips a disable comment for a plugin it does not load', async () => {
    await assertCheckSample(
        eslintSandbox(),
        {
            check: 'javascript/import-cycles',
            files: {
                'src/first.js':
                    "import { second } from './second.js';\n\n// eslint-disable-next-line acme/no-loops -- reason: the project loads acme.\nexport const first = second;\n",
                'src/second.js': "import { first } from './first.js';\n\nexport const second = first;\n",
            },
            expected: { file: 'src/first.js', line: 1, rule: 'import-x/no-cycle' },
            findings: [
                { file: 'src/first.js', line: 1, rule: 'import-x/no-cycle' },
                { file: 'src/second.js', line: 1, rule: 'import-x/no-cycle' },
            ],
            corrected: { files: { 'src/second.js': 'export const second = 2;\n' } },
        },
        runCheckOnChanges,
    );
});

test('check --fix removes an unused disable comment and leaves the doc comment above its function', async () => {
    const { root } = strictSandbox();
    const path = join(root, 'src/stale.js');
    await writeFile(
        path,
        JAVASCRIPT_MODULE.replace('*/\nexport', '*/\n// eslint-disable-next-line no-console\nexport'),
    );

    const fixed = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--fix', '--only', 'javascript/eslint', 'src/stale.js'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );

    expect(fixed.code, fixed.stdout + fixed.stderr).toBe(0);
    expect(await readFile(path, 'utf8'), fixed.stdout + fixed.stderr).toBe(JAVASCRIPT_MODULE);
});

test('ESLint applies an override with paths !(scripts)/** to the files outside scripts only', async () => {
    const looseModule = JAVASCRIPT_MODULE.replace('Number.isNaN(value)', 'value == null || Number.isNaN(value)');
    await assertCheckSample(
        eslintSandbox(),
        {
            check: 'javascript/eslint',
            apply: true,
            settings: `[[tools.eslint.override]]
paths = ["!(scripts)/**"]
rules = { eqeqeq = ["smart"] }
`,
            files: {
                'a.js': looseModule,
                'src/missing.js': looseModule,
                'scripts/missing.js': looseModule,
                'scriptsx/a.js': looseModule,
            },
            expected: { file: 'scripts/missing.js', line: 10, rule: 'eqeqeq' },
            findings: [
                { file: 'scripts/missing.js', line: 10, rule: 'eqeqeq' },
                { file: 'scriptsx/a.js', line: 10, rule: 'eqeqeq' },
            ],
            corrected: { files: { 'scripts/missing.js': JAVASCRIPT_MODULE, 'scriptsx/a.js': JAVASCRIPT_MODULE } },
        },
        runCheckOnChanges,
    );
});
