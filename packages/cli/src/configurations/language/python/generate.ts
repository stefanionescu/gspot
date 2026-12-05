import { posix } from 'node:path';
import { stringify } from '@decimalturn/toml-patch';
import type { Pyproject } from '#cli/types/parsers.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { pyprojectSchema } from '#cli/schemas/parsers.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';
import { readPyproject } from '#cli/parsers/projects/pyproject.ts';
import { CONFIG_TOML_FORMAT } from '#cli/config/parsers/formats.ts';
import { isInFolder, buildRelativePath } from '#cli/system/paths.ts';
import { DEFAULT_QUOTES } from '#cli/config/configurations/shared.ts';
import { listDisabledRules } from '#cli/configurations/rule-options.ts';
import { joinScope, listNestedScopes } from '#cli/repository/scopes.ts';
import { FASTAPI_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { UV_LOCKFILE, PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { getLimit, getTable, listIgnores, selectFormat, listIgnoredRules } from '#cli/settings/tables.ts';

import {
    convertToGlobs,
    hasExclusionPath,
    removeExclusionIgnores,
    listCheckIgnoreSections,
} from '#cli/configurations/ignores.ts';
import {
    RUFF_CHECK,
    RUFF_ISORT,
    PYTHON_FILES,
    MINIMUM_PYTHON,
    RUFF_UNFIXABLE,
    RUFF_PATH_RULES,
    PYDANTIC_PACKAGE,
    RUFF_TIDY_IMPORTS,
    BASEDPYRIGHT_CHECK,
    RUFF_CONSOLE_RULES,
    RUFF_RUNTIME_TYPES,
    BASEDPYRIGHT_LEVELS,
    BASEDPYRIGHT_OPTIONS,
    BASEDPYRIGHT_DEFAULT_OPTIONS,
    BASEDPYRIGHT_ALL_LEVEL_OPTIONS,
} from '#cli/config/configurations/python.ts';

function listIgnoredGlobs(planned: PlannedConfig, checkId: string, root: string): string[] {
    const shared = convertToGlobs(removeExclusionIgnores(planned.ignoreSections)).filter(
        (pattern) =>
            pattern.endsWith('/**') ||
            planned.configuration.files.extensions.some((extension) => pattern.endsWith(extension)),
    );
    const own = removeExclusionIgnores(listCheckIgnoreSections(planned.scope.settings, checkId)).flatMap(
        ({ patterns }) => patterns,
    );
    return [...shared, ...own].map((path) => `${root}/${path}`);
}

function readProjectTable(planned: PlannedConfig): Pyproject['project'] {
    const path = joinScope(planned.scope.path, PYPROJECT_TOML);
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
    const root = buildRelativePath(posix.dirname(planned.targetPath), '.');
    const pythonScopePath = posix.join(root, planned.scope.path);
    const pythonVenv = planned.session.repository.files.some(
        (file) => file.path === joinScope(planned.scope.path, UV_LOCKFILE),
    )
        ? PYTHON_ENVIRONMENT_FOLDER
        : undefined;
    const extraPaths = planned.scope.settings.tables.python?.import_folders ?? [];
    const pythonVersion = readMinimumPython(planned);
    const nested = listNestedScopes(
        planned.session.scopes.map((scope) => scope.path),
        planned.scope.path,
    );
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

function buildRuffFile(planned: PlannedConfig): string {
    const format = selectFormat(planned.scope.settings.tables.format, PYTHON_FILES);
    const root = buildRelativePath(posix.dirname(planned.targetPath), '.');
    const pythonScopePath = posix.join(root, planned.scope.path);
    const ruffRules = planned.scope.configurations.flatMap((configuration) => [
        ...configuration.ruff.basic,
        ...(planned.level === 'all' ? configuration.ruff.all : []),
    ]);
    const byPath = new Map<string, string[]>([
        ...Object.entries(RUFF_PATH_RULES).map(([path, rules]): [string, string[]] => [`${root}/${path}`, [...rules]]),
        ...listConsoleModules(planned).map((module): [string, string[]] => [
            `${pythonScopePath}/**/${module}.py`,
            [...RUFF_CONSOLE_RULES],
        ]),
    ]);
    const pathRules = listIgnores(planned.scope.settings, { id: RUFF_CHECK }).flatMap(({ rule, paths }) =>
        rule === undefined || paths === undefined || hasExclusionPath(paths)
            ? []
            : paths.map((path) => ({ path, rule })),
    );
    for (const { path, rule } of pathRules) {
        // A settings path may escape a glob character with `\`, which a Windows path function reads as a separator.
        const target = `${pythonScopePath}/${posix.relative(planned.scope.path, path)}`;
        byPath.set(target, [...(byPath.get(target) ?? []), rule]);
    }
    const written = getTable(planned.scope.settings, 'tools.ruff').rules;
    const ignored = listIgnoredRules(planned.scope, RUFF_CHECK);
    const convention = getTable(planned.scope.settings, 'python').docstring_convention;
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
            ignore: listDisabledRules(planned).filter((rule) => ignored.includes(rule) || !written.includes(rule)),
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
            'per-file-ignores': Object.fromEntries(byPath),
        },
    };

    return stringify(document, CONFIG_TOML_FORMAT);
}

export const PYTHON_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'python/basedpyright.json': buildBasedpyrightFile,
    'python/ruff.toml': buildRuffFile,
};
