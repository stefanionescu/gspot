import { isDeepStrictEqual } from 'node:util';
import { sep, posix, relative } from 'node:path';
import { getTable } from '#cli/settings/tables.ts';
import { GspotError } from '#cli/system/errors.ts';
import type { Scope } from '#cli/types/settings.ts';
import { GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import { JAVASCRIPT_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { ESLINT_SETTINGS_TABLE } from '#cli/config/configurations/shared.ts';
import type { EslintPlugins, EslintBlockFields } from '#cli/types/configurations/javascript.ts';
import { buildScopeOverrideBlocks } from '#cli/configurations/language/javascript/eslint/scopes.ts';

function listPluginRecords(scopes: Scope[]) {
    return buildScopeOverrideBlocks(
        scopes.filter(({ settings }) => settings.configurations.includes(JAVASCRIPT_CONFIGURATION)),
        {
            get: ({ settings }) => getTable(settings, ESLINT_SETTINGS_TABLE).plugins,
            build: ({ scope, parent, value }) => {
                const inherited = parent?.settings.tables[ESLINT_SETTINGS_TABLE]?.plugins ?? [];
                return value
                    .filter((plugin) => inherited.every((record) => !isDeepStrictEqual(record, plugin)))
                    .map((plugin) => ({ ...plugin, scopePath: scope.path }));
            },
        },
    );
}

export function listLocalPlugins(
    scopes: Scope[],
    targetPath: string,
    shipped: ReadonlySet<string | undefined>,
): EslintPlugins {
    const sources = new Map<string, string>();
    const plugins = listPluginRecords(scopes);
    for (const plugin of plugins) {
        const source: string = plugin.package ?? (plugin.path as string);
        const previous = sources.get(plugin.name);
        if (previous !== undefined && previous !== source)
            throw new GspotError(
                'settings',
                `tools.eslint.plugins: ${plugin.name} names two modules, ${previous} and ${source}. Give each its own prefix.`,
            );
        sources.set(plugin.name, source);
    }
    const packages = new Set(plugins.map((plugin) => plugin.package));
    return Object.fromEntries(
        [...sources].map(([name, source], index) => {
            if (shipped.has(name))
                throw new GspotError(
                    'settings',
                    `tools.eslint.plugins: ${name} is the rule prefix of a plugin that gspot loads. Choose another name.`,
                );
            let module = source;
            if (!packages.has(source)) {
                const nativePath = relative(posix.dirname(targetPath), source);
                const relativePath = sep === '/' ? nativePath : nativePath.split(sep).join('/');
                module = relativePath.startsWith('../') ? relativePath : `./${relativePath}`;
            }
            return [name, [`localPlugin${String(index)}`, module] as const];
        }),
    );
}

export function buildLocalPluginBlocks(scopes: Scope[], codeFiles: string[]): EslintBlockFields[] {
    return listPluginRecords(scopes).map(({ name, rules, scopePath }) => {
        const folder = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
        return {
            files: scopePath === '' ? codeFiles : codeFiles.map((pattern) => [pattern, `${folder}/**/*`]),
            rules: Object.fromEntries(
                Object.entries(rules).map(([rule, options]) => [`${name}/${rule}`, ['error', ...options]]),
            ),
        };
    });
}
