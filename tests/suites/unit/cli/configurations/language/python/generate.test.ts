import { test, expect } from 'bun:test';
import { parse } from '@decimalturn/toml-patch';
import type { RuffConfig } from '#tests/types/configurations.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';

import {
    EVERY_CHECK_IGNORE_TABLES,
    EXCLUSION_IGNORE_KINDS_TABLES,
} from '#tests/config/configurations/language/python.ts';

test('python.import_folders reach the basedpyright search paths', async () => {
    const config = JSON.parse(
        await readGeneratedFile(
            buildSandboxSettings(['python'], { tables: '[python]\nimport_folders = ["vendor/host"]\n' }),
            getManifestTarget('python', 'basedpyright.json'),
            { 'main.py': 'VALUE = 1\n' },
        ),
    ) as { extraPaths: string[] };
    expect(config.extraPaths).toStrictEqual(['../../..', '../../../vendor/host']);
});

test('basedpyright names the project environment only beside a uv lockfile', async () => {
    const target = getManifestTarget('python', 'basedpyright.json');
    const files = { 'main.py': 'VALUE = 1\n' };
    const locked = JSON.parse(
        await readGeneratedFile(buildSandboxSettings(['python']), target, { ...files, 'uv.lock': 'version = 1\n' }),
    ) as Record<string, unknown>;
    const unlocked = JSON.parse(await readGeneratedFile(buildSandboxSettings(['python']), target, files)) as Record<
        string,
        unknown
    >;
    expect(locked).toMatchObject({ venvPath: '../../..', venv: expect.any(String) as string });
    expect(Object.keys(unlocked).filter((key) => key.startsWith('venv'))).toStrictEqual([]);
});

test('basedpyright takes the lowest Python of requires-python, and leaves a nested scope out', async () => {
    const config = JSON.parse(
        await readGeneratedFile(
            buildSandboxSettings(['python'], { scopes: [{ path: 'docs/source', configurations: ['python'] }] }),
            getManifestTarget('python', 'basedpyright.json'),
            {
                'pyproject.toml': '[project]\nname = "app"\nversion = "1.0.0"\nrequires-python = ">=3.8,<4"\n',
                'main.py': 'VALUE = 1\n',
                'docs/source/conf.py': 'project = "app"\n',
            },
        ),
    ) as { pythonVersion?: string; exclude: string[] };
    expect(config.pythonVersion).toBe('3.8');
    expect(config.exclude).toContain('../../../docs/source');
});

test('a Python entry point that is also a test keeps both Ruff exceptions', async () => {
    const settings = buildSandboxSettings(['python', 'pytest'], { tables: 'test_files = ["**/__main__.py"]\n' });
    const ruff = parse(
        await readGeneratedFile(settings, getManifestTarget('python', 'ruff.toml'), {
            'app/__main__.py': 'assert True\n',
        }),
    ) as RuffConfig;
    expect(ruff.lint['per-file-ignores']?.['../../../**/__main__.py']).toStrictEqual(['S101', 'T20']);
});

test('ignores of one test path share one Ruff per-file-ignores list', async () => {
    const ignored = parse(
        await readGeneratedFile(
            buildSandboxSettings(['python', 'pytest'], {
                tables: '[[ignore]]\ncheck = "python/ruff"\nrule = "D102"\npaths = ["**/test_*.py"]\nreason = "Samples are documented by their names."\n[[ignore]]\ncheck = "python/ruff"\nrule = "D103"\npaths = ["**/test_*.py"]\nreason = "Samples are documented by their names."\n',
            }),
            getManifestTarget('python', 'ruff.toml'),
            { 'example.py': 'value = 1\n' },
        ),
    ) as RuffConfig;
    expect(ignored.lint['per-file-ignores']?.['../../../**/test_*.py']).toStrictEqual(['S101', 'D102', 'D103']);
});

test('an ignore with a ! path stays out of the Ruff per-file-ignores and excludes, and of the basedpyright exclude', async () => {
    const settings = buildSandboxSettings(['python'], { tables: EXCLUSION_IGNORE_KINDS_TABLES });
    const files = { 'exclusions/src/keep.py': 'VALUE = 1\n' };
    const ruff = parse(
        await readGeneratedFile(settings, getManifestTarget('python', 'ruff.toml'), files),
    ) as RuffConfig;
    const basedpyright = JSON.parse(
        await readGeneratedFile(settings, getManifestTarget('python', 'basedpyright.json'), files),
    ) as { exclude: string[] };
    const written = [
        ...Object.keys(ruff.lint['per-file-ignores']!),
        ...ruff['extend-exclude'],
        ...basedpyright.exclude,
    ];
    expect(written.filter((path) => path.includes('exclusions'))).toStrictEqual([]);
});

test('Ruff excludes the folder path of an ignore that names no check once, and no path of other files', async () => {
    const ruff = parse(
        await readGeneratedFile(
            buildSandboxSettings(['python'], { tables: EVERY_CHECK_IGNORE_TABLES }),
            getManifestTarget('python', 'ruff.toml'),
            { 'example.py': 'value = 1\n', 'legacy/old.py': 'VALUE = 1\n' },
        ),
    ) as RuffConfig;
    expect(ruff['extend-exclude'].filter((path) => path.includes('legacy'))).toStrictEqual(['../../../legacy/**']);
});

test('tools.ruff.rules turns on a rule that gspot leaves off, and an ignore of it still wins', async () => {
    const ignores: string[][] = [];
    for (const tables of [
        '[tools.ruff]\nrules = ["D100"]\n',
        '',
        '[tools.ruff]\nrules = ["D100"]\n[[ignore]]\ncheck = "python/ruff"\nrule = "D100"\nreason = "Modules need no docstring here."\n',
    ]) {
        const ruff = parse(
            await readGeneratedFile(
                buildSandboxSettings(['python'], { tables }),
                getManifestTarget('python', 'ruff.toml'),
                { 'example.py': 'value = 1\n' },
            ),
        ) as { lint: { ignore: string[] } };
        ignores.push(ruff.lint.ignore);
    }
    const [turnedOn, byDefault, ignored] = ignores;
    expect(turnedOn).not.toContain('D100');
    expect(byDefault).toContain('D100');
    expect(ignored).toContain('D100');
});

test('Ruff accepts print in a module that pyproject.toml names as a console script', async () => {
    const ruff = parse(
        await readGeneratedFile(buildSandboxSettings(['python']), getManifestTarget('python', 'ruff.toml'), {
            'example.py': 'value = 1\n',
            'pyproject.toml': '[project]\nname = "sample"\n[project.scripts]\nsample = "sample.cli:main"\n',
        }),
    ) as RuffConfig;
    expect(ruff.lint['per-file-ignores']?.['../../../**/sample/cli.py']).toStrictEqual(['T20']);
});

test.each([
    {
        name: 'FastAPI configuration',
        configurations: ['python', 'fastapi'],
        files: { 'example.py': 'value = 1\n' },
        expected: expect.arrayContaining(['pydantic.BaseModel']) as string[],
    },
    {
        name: 'Pydantic dependency',
        configurations: ['python'],
        files: { 'pyproject.toml': '[project]\nname = "shop"\ndependencies = ["pydantic>=2"]\n' },
        expected: expect.arrayContaining(['pydantic.BaseModel']) as string[],
    },
    {
        name: 'no Pydantic dependency',
        configurations: ['python'],
        files: { 'example.py': 'value = 1\n' },
        expected: undefined,
    },
])('Ruff runtime imports with $name', async ({ configurations, files, expected }) => {
    const ruff = parse(
        await readGeneratedFile(buildSandboxSettings(configurations), getManifestTarget('python', 'ruff.toml'), files),
    ) as { lint: Record<string, Record<string, string[]>> };
    expect(ruff.lint['flake8-type-checking']?.['runtime-evaluated-base-classes']).toEqual(expected);
});

test('Ruff takes its style from a format override that names every Python file', async () => {
    const tables =
        '[format]\nprint_width = 120\n[[format.override]]\npaths = ["**/*.py"]\nquotes = "single"\nprint_width = 88\n';
    const ruff = parse(
        await readGeneratedFile(
            buildSandboxSettings(['python'], { tables }),
            getManifestTarget('python', 'ruff.toml'),
            {
                'example.py': 'value = 1\n',
            },
        ),
    ) as RuffConfig & { 'line-length': number };
    expect(ruff.format['quote-style']).toBe('single');
    expect(ruff['line-length']).toBe(88);
});
