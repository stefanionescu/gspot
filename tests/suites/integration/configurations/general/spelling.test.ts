import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { compareText } from '#cli/system/text/order.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { TYPO } from '#tests/config/setup/configurations.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { changeSandbox, writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

import {
    SPELLING_SANDBOX,
    SPELLING_IGNORE_CASES,
    SPELLING_LOCALE_SETTINGS,
} from '#tests/config/integration/general.ts';

const installedSandbox = createSharedSandbox(SPELLING_SANDBOX);

async function runTyposCheck(files: Record<string, string>) {
    const sandbox = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(sandbox, {
        files,
    });
    const checkedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'spelling/typos', '--json'],
        { cwd: sandbox.root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    return {
        ...checked,
        files: checked.report.checks
            .flatMap(({ findings }) => findings)
            .map(({ file }) => file)
            .toSorted(compareText),
    };
}

test('typos uses the spelling locale of each scope at level all', async () => {
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['spelling'], SPELLING_LOCALE_SETTINGS),
        'sample.txt': `${TYPO.color} ${TYPO.the}\n`,
        'british/sample.txt': `${TYPO.color} ${TYPO.the}\n`,
        'british/child/sample.txt': `${TYPO.color} ${TYPO.the}\n`,
    };
    const checked = await runTyposCheck(sourceFiles);
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    expect(checked.files).toStrictEqual(['british/child/sample.txt', 'british/sample.txt', 'sample.txt', 'sample.txt']);
    const fixed = await runTyposCheck({
        ...sourceFiles,
        'sample.txt': 'color the\n',
        'british/sample.txt': 'colour the\n',
        'british/child/sample.txt': 'colour the\n',
    });
    expect(parsePassingReport(fixed).checks).toMatchObject([
        { check: 'spelling/typos', scope: '' },
        { check: 'spelling/typos', scope: 'british' },
        { check: 'spelling/typos', scope: 'british/child' },
    ]);
});

test.each([...SPELLING_IGNORE_CASES])(
    'spelling ignore paths $patterns exclude the same files in the root and scope config files',
    async ({ patterns, expected }) => {
        const paths = ['src/bad.txt', 'src/keep.txt', 'trc/bad.txt', 'child/src/bad.txt', 'child/bad.txt', 'bad.txt'];
        const sourceFiles = {
            'gspot.toml': buildSandboxSettings(['spelling'], {
                rules: true,
                tables: stringify({
                    ignore: [
                        {
                            check: 'spelling/typos',
                            paths: patterns,
                            reason: 'These imported files keep their original spelling.',
                        },
                    ],
                    scope: [{ path: 'nested' }, { path: 'nested/child' }],
                }),
            }),
            ...Object.fromEntries(paths.map((path) => [`nested/${path}`, `${TYPO.the}\n`])),
        };
        const checked = await runTyposCheck(sourceFiles);
        expect(checked.code, checked.stdout + checked.stderr).toBe(1);
        expect(checked.files).toStrictEqual([...expected]);
    },
);

test('typos reports Unicode columns in files whose names hold a space, a typo, or a colon', async () => {
    const paths = ['space name.txt', `${TYPO.the}.txt`, ...(isWindows ? [] : ['name:part.txt'])];
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['spelling']),
        ...Object.fromEntries(paths.map((path) => [`nested/${path}`, `café ${TYPO.the}\n`])),
    };
    const checked = await runTyposCheck(sourceFiles);
    const typoFinding = { line: 1, column: 6, fixable: false, message: `\`${TYPO.the}\` is a typo for \`the\`` };
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    expect(
        checked.report.checks.flatMap(({ findings }) =>
            findings.map(({ file, line, column, fixable, message }) => ({ file, line, column, fixable, message })),
        ),
    ).toStrictEqual([
        ...(isWindows ? [] : [{ file: 'nested/name:part.txt', ...typoFinding }]),
        { file: 'nested/space name.txt', ...typoFinding },
        {
            file: `nested/${TYPO.the}.txt`,
            line: undefined,
            column: undefined,
            fixable: false,
            message: `Filename: \`${TYPO.the}\` is a typo for \`the\``,
        },
        { file: `nested/${TYPO.the}.txt`, ...typoFinding },
    ]);
    const corrected = await runTyposCheck({
        'gspot.toml': sourceFiles['gspot.toml'],
        ...Object.fromEntries(paths.map((path) => [`nested/${path.replace(TYPO.the, 'the')}`, 'café the\n'])),
    });
    expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'spelling/typos', scope: '' }]);
});

test('typos skips the message files of other languages, and checks the English ones and files outside the folder', async () => {
    const checked = await runTyposCheck({
        'gspot.toml': buildSandboxSettings(['spelling', 'javascript', 'translations'], {
            tables: stringify({ translations: { messages_folder: 'src/translations' } }),
        }),
        'src/translations/en.json': `{ "title": "${TYPO.the}" }\n`,
        'src/translations/en-GB/home.json': `{ "title": "${TYPO.the}" }\n`,
        'src/translations/de.json': `{ "title": "${TYPO.the}" }\n`,
        'src/translations/fr/home.json': `{ "title": "${TYPO.the}" }\n`,
        'src/de.json': `{ "title": "${TYPO.the}" }\n`,
    });
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    expect(checked.files).toStrictEqual([
        'src/de.json',
        'src/translations/en-GB/home.json',
        'src/translations/en.json',
    ]);
});

test('typos keeps its excluded paths for a file named on the command line', async () => {
    const { root } = installedSandbox();
    await using _change = await changeSandbox(installedSandbox(), {
        files: { 'assets/mark.svg': `<svg><title>${TYPO.the}</title></svg>\n` },
    });

    const excludedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'spelling/typos', '--json', '--', 'assets/mark.svg'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const excluded = { ...excludedOutput, report: runReportSchema.parse(JSON.parse(excludedOutput.stdout)) };
    expect(excluded.code, excluded.stdout + excluded.stderr).toBe(0);
    expect(excluded.report.checks).toMatchObject([{ check: 'spelling/typos', status: 'passed', fileCount: 1 }]);
});
