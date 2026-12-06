import type { Scope } from '#cli/types/settings.ts';
import type { DependencyFile } from '#cli/types/parsers.ts';
import { compareScopeDepth } from '#cli/repository/scopes.ts';
import { GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import { ESLINT_SETTINGS_TABLE } from '#cli/config/configurations/shared.ts';
import { findNearestPackageJson } from '#cli/repository/projects/dependencies.ts';
import { splitGlobs } from '#cli/configurations/language/javascript/eslint/files.ts';
import { listScriptPatterns } from '#cli/configurations/language/javascript/sources.ts';
import { NODE_RULES, NON_NODE_RULES } from '#cli/config/configurations/javascript/rules.ts';
import { NEXTJS_CONFIGURATION, REACT_NATIVE_CONFIGURATION } from '#cli/config/settings/detected.ts';
import type { EslintFiles, EslintRuntime, ConfigurationBlocks } from '#cli/types/configurations/javascript.ts';

import {
    NODE_RUNTIMES,
    COMMONJS_FILES,
    RUNTIME_GLOBALS,
    COMMONJS_PACKAGE_TYPE,
    TYPELESS_JAVASCRIPT_FILES,
    ESLINT_BROWSER_CONFIGURATIONS,
} from '#cli/config/configurations/javascript/blocks.ts';

function selectFrameworkRuntime(configurations: string[]): string | undefined {
    if (configurations.includes(REACT_NATIVE_CONFIGURATION)) return 'react-native';
    if (configurations.includes(NEXTJS_CONFIGURATION)) return undefined;
    return ESLINT_BROWSER_CONFIGURATIONS.some((name) => configurations.includes(name)) ? 'browser' : undefined;
}

function isRuntimeRoot(scopePath: string, scopes: Scope[]): boolean {
    return (
        scopePath === '' ||
        scopes.some(
            (ancestor) =>
                ancestor.path !== scopePath &&
                (ancestor.path === '' || scopePath === ancestor.path || scopePath.startsWith(`${ancestor.path}/`)) &&
                (selectFrameworkRuntime(ancestor.settings.configurations) !== undefined ||
                    (ancestor.settings.tables[ESLINT_SETTINGS_TABLE]?.override ?? []).some(
                        (override) => override.runtime !== undefined,
                    )),
        )
    );
}

function buildFrameworkRuntime(scope: Scope, escaped: string): EslintRuntime | undefined {
    const runtime = selectFrameworkRuntime(scope.settings.configurations);
    if (runtime === undefined) return undefined;
    const commonjsFiles = escaped === '' ? COMMONJS_FILES : `${escaped}/${COMMONJS_FILES}`;
    return {
        scopePath: scope.path,
        runtime,
        ...splitGlobs([
            escaped === '' ? '**/*' : `${escaped}/**/*`,
            `!${commonjsFiles}`,
            ...listScriptPatterns(scope).map((path) => `!${path}`),
        ]),
    };
}

/**
List the Node.js runtime of a runtime root and the CommonJS runtime of its CommonJS files.
*/
function listRootRuntimes(scope: Scope, scopes: Scope[], escaped: string): EslintRuntime[] {
    if (!isRuntimeRoot(scope.path, scopes)) return [];
    return [
        { scopePath: scope.path, runtime: 'node', ...splitGlobs([escaped === '' ? '**/*' : `${escaped}/**/*`]) },
        {
            scopePath: scope.path,
            runtime: 'commonjs',
            ...splitGlobs([escaped === '' ? COMMONJS_FILES : `${escaped}/${COMMONJS_FILES}`]),
        },
    ];
}

function buildPackageRuntime(scope: Scope, escaped: string, packageType: string | undefined): EslintRuntime[] {
    if (packageType === undefined || scope.settings.configurations.includes(NEXTJS_CONFIGURATION)) return [];
    const isCommonjs = packageType === COMMONJS_PACKAGE_TYPE;
    return isCommonjs || scope.path !== ''
        ? [
              {
                  scopePath: scope.path,
                  runtime: isCommonjs ? COMMONJS_PACKAGE_TYPE : 'node',
                  ...splitGlobs([
                      escaped === '' ? TYPELESS_JAVASCRIPT_FILES : `${escaped}/${TYPELESS_JAVASCRIPT_FILES}`,
                  ]),
              },
          ]
        : [];
}

/**
Resolve one runtime per file from the package type, scoped framework defaults, and your own runtime settings. More
specific scopes and your later selectors win. Build scripts keep Node.js unless your own runtime names them.
*/
export function buildRuntimes(scopes: Scope[], dependencyFiles: DependencyFile[]): EslintRuntime[] {
    const blocks: EslintRuntime[] = [];
    const orderedScopes = scopes.toSorted((left, right) => compareScopeDepth(left.path, right.path));
    for (const scope of orderedScopes) {
        const scopePath = scope.path;
        const escaped = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
        blocks.push(...listRootRuntimes(scope, scopes, escaped));
        const found = findNearestPackageJson(dependencyFiles, scopePath);
        const packageType = found === undefined ? undefined : (found.moduleType ?? COMMONJS_PACKAGE_TYPE);
        blocks.push(...buildPackageRuntime(scope, escaped, packageType));
        const framework = buildFrameworkRuntime(scope, escaped);
        if (framework !== undefined) blocks.push(framework);
        blocks.push(
            ...(scope.settings.tables[ESLINT_SETTINGS_TABLE]?.override ?? []).flatMap((override) =>
                override.runtime === undefined
                    ? []
                    : { scopePath, runtime: override.runtime, ...splitGlobs(override.paths) },
            ),
        );
    }
    return blocks;
}

export function buildRuntimeBlocks(eslintFiles: EslintFiles, runtimeBlocks: EslintRuntime[]): ConfigurationBlocks {
    const runtimes: ConfigurationBlocks = runtimeBlocks.map(({ runtime }, index) => {
        const names = RUNTIME_GLOBALS[runtime] ?? runtime;
        return {
            fields: {
                files: eslintFiles.code.map((pattern) => [pattern, { runtime: index }]),
                rules: {
                    ...(runtime === 'commonjs' && { 'unicorn/prefer-module': 'off' }),
                    ...(!NODE_RUNTIMES.includes(runtime) && NON_NODE_RULES),
                },
            },
            calls: [
                {
                    name: 'setRuntime',
                    args: [
                        { package: 'globals' },
                        { value: names },
                        { value: runtime === 'commonjs' ? 'commonjs' : 'module' },
                    ],
                },
            ],
        };
    });
    const nodeIndexes = runtimeBlocks.flatMap(({ runtime }, index) => (NODE_RUNTIMES.includes(runtime) ? index : []));
    return [
        ...runtimes,
        {
            fields: {
                files: eslintFiles.code.flatMap((pattern) => nodeIndexes.map((index) => [pattern, { runtime: index }])),
                rules: NODE_RULES,
            },
        },
    ];
}
