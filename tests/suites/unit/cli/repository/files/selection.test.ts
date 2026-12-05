import { test, expect } from 'bun:test';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { selectConfigurations } from '#cli/manifests/select.ts';
import { buildFileMatcher, listSelectedFiles } from '#cli/repository/files/selection.ts';
import { JEST_CASES, JEST_PATHS, TRACKED_SOURCE } from '#tests/config/repository/files.ts';

test('files are selected by extension, file name at any depth, tag and glob', () => {
    const configurationsByName = readConfigurations();

    const bash = configurationsByName.get('bash')!;
    expect(
        buildFileMatcher(bash.files)({
            ...TRACKED_SOURCE,
            path: 'scripts/build.sh',
        }),
    ).toBe(true);
    expect(
        buildFileMatcher(bash.files)({
            path: `${GSPOT_PATHS.hooks}/pre-commit`,
            ...TRACKED_SOURCE,
            tags: ['text', 'shebang:shell'],
        }),
    ).toBe(true);
    expect(
        buildFileMatcher(bash.files)({
            ...TRACKED_SOURCE,
            path: 'README.md',
        }),
    ).toBe(false);
    const filenames = { ...bash.files, extensions: [], filenames: ['_headers'], tags: [] };
    expect(
        buildFileMatcher(filenames)({
            ...TRACKED_SOURCE,
            path: 'public/_headers',
        }),
    ).toBe(true);
    const paths = { ...bash.files, extensions: [], tags: [], paths: ['infra/**'] };
    expect(
        buildFileMatcher(paths)({
            ...TRACKED_SOURCE,
            path: 'infra/config.txt',
        }),
    ).toBe(true);
    expect(
        buildFileMatcher(paths)({
            ...TRACKED_SOURCE,
            path: 'docs/config.txt',
        }),
    ).toBe(false);
});

test('with bash selected, structure selects the Bash script and not README.md', () => {
    const configurationsByName = readConfigurations();

    const selected = selectConfigurations(['bash']);
    const structure = configurationsByName.get('structure')!;
    const owned = listSelectedFiles(
        structure.files,
        [
            { path: 'a.sh', ...TRACKED_SOURCE },
            { path: 'README.md', ...TRACKED_SOURCE },
        ],
        {
            configurations: selected,
            path: '',
            settings: { test_files: [], valuesByKey: {} },
        },
    );
    expect(owned.map((file) => file.path)).toStrictEqual(['a.sh']);
});

test.each([
    [['format', 'typescript'], ['src/index.ts']],
    [
        ['format', 'typescript', 'astro'],
        ['src/Page.astro', 'src/index.ts'],
    ],
] as const)('the Prettier plugin files follow the selected configurations %j', (configurationNames, expected) => {
    const configurationsByName = readConfigurations();

    const files = [
        { path: 'src/Page.astro', ...TRACKED_SOURCE },
        { path: 'src/App.svelte', ...TRACKED_SOURCE },
        { path: 'src/index.ts', ...TRACKED_SOURCE },
    ];
    expect(
        listSelectedFiles(configurationsByName.get('format')!.files, files, {
            configurations: selectConfigurations([...configurationNames]),
            path: '',
            settings: { test_files: [], valuesByKey: {} },
        }).map((selectedFile) => selectedFile.path),
    ).toStrictEqual([...expected]);
});

test.each([
    ['', ['migrations/V1_root.sql']],
    ['app', ['app/migrations/V2_first.sql']],
] as const)('migration paths in scope "%s" are selected and other file kinds are not', (scope, expected) => {
    const configurationsByName = readConfigurations();

    const files = ['migrations/V1_root.sql', 'app/migrations/V2_first.sql', 'other/migrations/V3_other.sql'].map(
        (path) => ({
            path,
            ...TRACKED_SOURCE,
        }),
    );
    const table = configurationsByName.get('postgres')!.files;
    const options = {
        configurations: selectConfigurations(['postgres']),
        path: scope,
        settings: { test_files: [], valuesByKey: {} },
    };
    const owned = listSelectedFiles(table, files, options);
    expect(owned.map((file) => file.path)).toStrictEqual([...expected]);
    expect(listSelectedFiles({ ...table, kinds: ['binary'] }, files, options)).toStrictEqual([]);
    expect(listSelectedFiles({ ...table, paths: [] }, files, options)).toStrictEqual([]);
});

test.each([...JEST_CASES])(
    'Jest selects the test paths of scope "$scope" with $tests',
    ({ scope, tests, expected }) => {
        const configurationsByName = readConfigurations();

        const selected = selectConfigurations(['jest']);
        const files = JEST_PATHS.map((path) => ({
            path,
            ...TRACKED_SOURCE,
        }));
        const owned = listSelectedFiles(configurationsByName.get('jest')!.files, files, {
            configurations: selected,
            path: scope,
            settings: { test_files: [...tests], valuesByKey: {} },
        });
        expect(owned.map(({ path }) => path)).toStrictEqual([...expected]);
    },
);
