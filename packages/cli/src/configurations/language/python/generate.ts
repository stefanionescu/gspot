import { sep, posix, relative } from 'node:path';
import { isInFolder } from '#cli/system/paths.ts';
import { stringify } from '@decimalturn/toml-patch';
import type { Pyproject } from '#cli/types/parsers.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { pyprojectSchema } from '#cli/schemas/parsers.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { listNestedScopePaths } from '#cli/repository/scopes.ts';
import { readPyproject } from '#cli/parsers/projects/pyproject.ts';
import { CONFIG_TOML_FORMAT } from '#cli/config/parsers/formats.ts';
import { DEFAULT_QUOTES } from '#cli/config/configurations/shared.ts';
import { FASTAPI_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import { UV_LOCKFILE, PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import { buildPathMatcher, escapeGlobLiteral } from '#cli/system/patterns.ts';
import { GLOB_EXCLUSION, PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { getLimit, getTable, selectFormat, listIgnoredRules } from '#cli/settings/tables.ts';
import { convertIgnoreSections, listCheckIgnoreSections } from '#cli/configurations/ignores.ts';

import {
    RUFF_CHECK,
    RUFF_ISORT,
    PYTHON_FILES,
    MINIMUM_PYTHON,
    RUFF_UNFIXABLE,
    RUFF_TEST_RULE,
    PYDANTIC_PACKAGE,
    RUFF_MAIN_PATTERN,
    RUFF_TIDY_IMPORTS,
    RUFF_CONSOLE_RULE,
    BASEDPYRIGHT_CHECK,
    RUFF_RUNTIME_TYPES,
    BASEDPYRIGHT_LEVELS,
    BASEDPYRIGHT_OPTIONS,
    BASEDPYRIGHT_DEFAULT_OPTIONS,
    BASEDPYRIGHT_ALL_LEVEL_OPTIONS,
} from '#cli/config/configurations/python.ts';

/**
List the ignored paths of a check from the folder of the generated config.
*/
function listIgnoredGlobs(planned: PlannedConfig, checkId: string, root: string): string[] {
    const shared = convertIgnoreSections(planned.ignoreSections, 'exclude-glob')
        .flatMap(({ patterns }) => patterns)
        .filter(
            (pattern) =>
                pattern.endsWith('/**') ||
                planned.configuration.files.extensions.some((extension) => pattern.endsWith(extension)),
        );
    const own = convertIgnoreSections(listCheckIgnoreSections(planned.scope.settings, checkId), 'exclude-glob').flatMap(
        ({ patterns }) => patterns,
    );
    return [...shared, ...own].map((path) => `${root}/${path}`);
}

function readProjectTable(planned: PlannedConfig): Pyproject['project'] {
    const path = planned.scope.path === '' ? PYPROJECT_TOML : `${planned.scope.path}/${PYPROJECT_TOML}`;
    return tryParseFile(() => readPyproject(planned.session.cache, path, pyprojectSchema))?.project;
}

function readMinimumPython(planned: PlannedConfig): string | undefined {
    const requirement = readProjectTable(planned)?.['requires-python'];
    if (requirement === undefined) return undefined;
    return MINIMUM_PYTHON.exec(requirement)?.groups?.['version'];
}

function listConsoleModules(planned: PlannedConfig): string[] {
    const scripts = readProjectTable(planned)?.scripts;
    return scripts === undefined
        ? []
        : Object.values(scripts).map((target) => (target.split(':', 1)[0] as string).replaceAll('.', '/'));
}

function buildRuntimeTypeOptions(planned: PlannedConfig): Record<string, unknown> {
    const { configurations } = planned.scope.settings;
    const { dependencyFiles } = planned.session.repository;
    const hasPydantic = dependencyFiles.some(
        (file) => isInFolder(file.path, planned.scope.path) && file.dependencies[PYDANTIC_PACKAGE] !== undefined,
    );
    return hasPydantic || configurations.includes(FASTAPI_CONFIGURATION)
        ? { 'flake8-type-checking': RUFF_RUNTIME_TYPES }
        : {};
}

function buildBasedpyrightFile(planned: PlannedConfig): string {
    const relativeRoot = relative(posix.dirname(planned.targetPath), '.');
    const root = sep === '/' ? relativeRoot : relativeRoot.split(sep).join('/');
    const pythonScopePath = posix.join(root, planned.scope.path);
    const pythonVenv = planned.session.repository.files.some(
        (file) => file.path === (planned.scope.path === '' ? UV_LOCKFILE : `${planned.scope.path}/${UV_LOCKFILE}`),
    )
        ? PYTHON_ENVIRONMENT_FOLDER
        : undefined;
    const extraPaths = planned.scope.settings.tables.python?.import_folders ?? [];
    const pythonVersion = readMinimumPython(planned);
    const nested = listNestedScopePaths(planned.session.scopes, planned.scope.path);
    return JSON.stringify(
        {
            ...BASEDPYRIGHT_OPTIONS,
            ...(planned.level === 'all' ? BASEDPYRIGHT_ALL_LEVEL_OPTIONS : BASEDPYRIGHT_DEFAULT_OPTIONS),
            typeCheckingMode: BASEDPYRIGHT_LEVELS[planned.level],
            ...(pythonVenv !== undefined && { venvPath: pythonScopePath, venv: pythonVenv }),
            include: [pythonScopePath],
            extraPaths: [pythonScopePath, ...extraPaths.map((path) => posix.join(root, path))],
            ...(pythonVersion !== undefined && { pythonVersion }),
            exclude: [
                ...listIgnoredGlobs(planned, BASEDPYRIGHT_CHECK, root),
                ...nested.map((path) => posix.join(root, path)),
            ],
        },
        null,
        JSON_INDENT,
    );
}

/**
Combine the rules for each path. A console entry point can also match a test pattern or a user exception.
*/
function buildPerFileIgnores(planned: PlannedConfig, root: string): Record<string, string[]> {
    const pythonScopePath = posix.join(root, planned.scope.path);
    const byPath = new Map<string, Set<string>>();
    function ignore(path: string, rule: string): void {
        const rules = byPath.get(path) ?? new Set<string>();
        rules.add(rule);
        byPath.set(path, rules);
    }
    for (const path of listPythonTestPatterns(planned)) ignore(`${root}/${path}`, RUFF_TEST_RULE);
    ignore(`${root}/${RUFF_MAIN_PATTERN}`, RUFF_CONSOLE_RULE);
    for (const module of listConsoleModules(planned)) ignore(`${pythonScopePath}/**/${module}.py`, RUFF_CONSOLE_RULE);
    const pathRules = planned.scope.settings.ignores
        .filter((ignore) => ignore.check === RUFF_CHECK || ignore.check === undefined)
        .flatMap(({ rule, paths }) =>
            rule === undefined || paths === undefined || paths.some((path) => GLOB_EXCLUSION.test(path))
                ? []
                : paths.map((path) => ({ path, rule })),
        );
    for (const { path, rule } of pathRules) {
        // A settings path may escape a glob character with `\`, which a Windows path function reads as a separator.
        const target = `${pythonScopePath}/${posix.relative(planned.scope.path, path)}`;
        ignore(target, rule);
    }
    return Object.fromEntries(byPath.entries().map(([path, rules]) => [path, [...rules]]));
}

function buildRuffFile(planned: PlannedConfig): string {
    const format = selectFormat(planned.scope.settings.tables.format, PYTHON_FILES, planned.scope.path);
    const relativeRoot = relative(posix.dirname(planned.targetPath), '.');
    const root = sep === '/' ? relativeRoot : relativeRoot.split(sep).join('/');
    const ruffRules = planned.scope.configurations.flatMap((configuration) => [
        ...configuration.ruff.basic,
        ...(planned.level === 'all' ? configuration.ruff.all : []),
    ]);
    const written = getTable(planned.scope.settings, 'tools.ruff').rules;
    const ignored = listIgnoredRules(planned.scope, RUFF_CHECK);
    const convention = getTable(planned.scope.settings, 'python').docstring_convention;
    const { ignored: scopeIgnored, always, levelOff } = splitDisabledRules(planned);
    const disabledRules = [...new Set([...scopeIgnored, ...always, ...levelOff])];
    const document = {
        'line-length': format.print_width,
        'indent-width': format.indent_width,
        'extend-exclude': listIgnoredGlobs(planned, RUFF_CHECK, root),
        format: {
            'indent-style': format.indent_style === 'tab' ? 'tab' : 'space',
            'quote-style': format.quotes ?? DEFAULT_QUOTES.ruff,
            'line-ending': 'lf',
            'docstring-code-format': true,
        },
        lint: {
            preview: true,
            'explicit-preview-rules': true,
            select: [...ruffRules, ...written],
            ignore: disabledRules.filter((rule) => ignored.includes(rule) || !written.includes(rule)),
            unfixable: RUFF_UNFIXABLE,
            isort: RUFF_ISORT,
            'flake8-tidy-imports': RUFF_TIDY_IMPORTS,
            mccabe: { 'max-complexity': getLimit(planned.scope.settings, 'max_cyclomatic_complexity', 'python') },
            ...(convention !== undefined && { pydocstyle: { convention } }),
            ...buildRuntimeTypeOptions(planned),
            pylint: {
                'max-statements': getLimit(planned.scope.settings, 'max_function_statements', 'python'),
                'max-args': getLimit(planned.scope.settings, 'max_function_parameters', 'python'),
                'max-branches': getLimit(planned.scope.settings, 'max_function_branches', 'python'),
                'max-returns': getLimit(planned.scope.settings, 'max_function_returns', 'python'),
            },
            'per-file-ignores': buildPerFileIgnores(planned, root),
        },
    };

    return stringify(document, CONFIG_TOML_FORMAT);
}

/**
Neither Ruff nor coverage can subtract an exclusion from a positive glob. For a selection with exclusions give
both tools the Python files that match. Keep patterns in every other case so newly added tests work immediately.
*/
export function listPythonTestPatterns({ scope, session }: PlannedConfig): string[] {
    const patterns = scope.settings.test_files;
    if (!patterns.some((pattern) => GLOB_EXCLUSION.test(pattern))) return patterns;
    const isTestFile = buildPathMatcher(patterns);
    return session.repository.files
        .filter(
            (file) =>
                file.kind === 'source' &&
                file.tags.includes('python') &&
                isTestFile(file.path) &&
                (scope.path === '' || file.path.startsWith(`${scope.path}/`)),
        )
        .map((file) => escapeGlobLiteral(file.path));
}

export const PYTHON_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'python/basedpyright.json': buildBasedpyrightFile,
    'python/ruff.toml': buildRuffFile,
};
