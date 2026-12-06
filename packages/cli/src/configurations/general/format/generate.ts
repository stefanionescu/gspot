import { GspotError } from '#cli/system/errors.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { PrettierPlugin } from '#cli/types/engine.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { compareScopeDepth } from '#cli/repository/scopes.ts';
import { listPrettierPlugins } from '#cli/engine/plan/tools.ts';
import { includeFolderContents } from '#cli/system/patterns.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { joinScopeSelector } from '#cli/settings/values/paths.ts';
import { DEFAULT_QUOTES } from '#cli/config/configurations/shared.ts';
import { BASH_CONFIGURATION } from '#cli/config/settings/detected.ts';
import type { Settings, WrittenScopeTable } from '#cli/types/settings.ts';
import { GLOB_EXCLUSION, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import type { ScopeFormat, WrittenFormat, FormatOverride } from '#cli/types/configurations/general.ts';
import { keepFirstPatterns, orderIgnorePatterns, listCheckIgnoreSections } from '#cli/configurations/ignores.ts';

import {
    PRETTIER_CHECK,
    EDITORCONFIG_ROOT_LINE,
    UNREPRESENTABLE_SELECTOR,
    PRETTIER_MARKDOWN_OVERRIDE,
    SHFMT_EDITORCONFIG_OPTIONS,
    EDITORCONFIG_FIXED_SECTIONS,
} from '#cli/config/configurations/general.ts';

function buildSectionPath(pattern: string, scopePath: string): string {
    if (GLOB_EXCLUSION.test(pattern) || UNREPRESENTABLE_SELECTOR.test(pattern))
        throw new GspotError(
            'settings',
            `EditorConfig cannot represent selector ${JSON.stringify(pattern)}. Keep this override in a \`[[format.override]]\` record with a selector that EditorConfig can read.`,
        );
    const folder = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
    if (scopePath === '' || pattern.startsWith(`${folder}/`)) return pattern;
    if (!pattern.startsWith('**/') || pattern.slice('**/'.length).includes('/'))
        throw new GspotError(
            'settings',
            `EditorConfig cannot intersect selector ${JSON.stringify(pattern)} with scope ${scopePath}. Use a root-relative selector within that scope.`,
        );
    return `${folder}/${pattern}`;
}

function listScopeFormats(settings: Settings): ScopeFormat[] {
    const orderedTables = [
        { table: settings, scopePath: '', path: [] },
        ...[...settings.scopes].map(
            ([scopePath, table], index) => ({ table, scopePath, path: ['scope', index] }) satisfies WrittenScopeTable,
        ),
    ].toSorted((first, second) => compareScopeDepth(first.scopePath, second.scopePath));
    const tables: Array<{ scopePath: string; format: WrittenFormat }> = [];
    for (const { scopePath, table } of orderedTables) {
        const authored = table.written['format'];
        if (
            table.format === undefined ||
            typeof authored !== 'object' ||
            authored === null ||
            Array.isArray(authored) ||
            authored instanceof Date
        )
            continue;
        const format = Object.fromEntries(
            Object.entries(table.format).filter(([key]) => Object.hasOwn(authored, key)),
        ) as WrittenFormat;
        tables.push({ scopePath, format });
    }
    const base = tables.flatMap(({ scopePath, format: { override: _overrides, ...format } }) =>
        scopePath === '' || Object.keys(format).length === 0 ? [] : { scopePath, paths: ['**/*'], format },
    );
    const overrides = tables.flatMap(({ scopePath, format }) =>
        (format.override ?? []).map(({ paths, ...format }) => ({
            scopePath,
            paths: paths.map((path) => joinScopeSelector(path, scopePath, 'glob')),
            format,
        })),
    );
    return [...base, ...overrides];
}

function listFormatOverrides(settings: Settings): FormatOverride[] {
    return listScopeFormats(settings).map(({ scopePath, paths, format }) => {
        const included = includeFolderContents(paths);
        const files = included.filter((path) => !GLOB_EXCLUSION.test(path));
        const excludeFiles = included
            .filter((path) => GLOB_EXCLUSION.test(path))
            .map((path) => path.replace(GLOB_EXCLUSION, ''));
        if (scopePath !== '') {
            const folder = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
            excludeFiles.push(`!${folder}/**`);
        }
        return {
            files,
            excludeFiles,
            options: {
                tabWidth: format.indent_width,
                useTabs: format.indent_style === undefined ? undefined : format.indent_style === 'tab',
                printWidth: format.print_width,
                singleQuote: format.quotes === undefined ? undefined : format.quotes === 'single',
                trailingComma: format.trailing_commas,
                semi: format.semicolons,
                bracketSpacing: format.bracket_spacing,
                arrowParens: format.arrow_parens,
                proseWrap: format.prose_wrap,
            },
        };
    });
}

function buildPluginsOption(plugins: PrettierPlugin[]): { plugins?: string[] } {
    if (plugins.length === 0) return {};
    const shipped = plugins.map((plugin) => `./${GSPOT_PATHS.nodeModules}/${plugin.name}/${plugin.module}`);
    return { plugins: shipped };
}

function buildEditorconfigFile(planned: PlannedConfig): string {
    const { format } = planned.scope.settings.tables;
    const settings = planned.session.settings;
    const hasBash = isConfigurationSelected(planned.session.scopes, BASH_CONFIGURATION);
    const sections = [
        {
            path: '*',
            options: {
                ...EDITORCONFIG_FIXED_SECTIONS['*'],
                indent_style: format.indent_style,
                indent_size: format.indent_width,
                ...(hasBash && SHFMT_EDITORCONFIG_OPTIONS),
            },
        },
        ...Object.entries(EDITORCONFIG_FIXED_SECTIONS)
            .filter(([path]) => path !== '*')
            .map(([path, options]) => ({ path, options })),
        ...listScopeFormats(settings).flatMap(({ scopePath, paths, format }) => {
            const options = {
                ...(format.indent_style !== undefined && { indent_style: format.indent_style }),
                ...(format.indent_width !== undefined && { indent_size: format.indent_width }),
            };
            if (Object.keys(options).length === 0) return [];
            return includeFolderContents(paths).map((pattern) => ({
                path: `/${buildSectionPath(pattern, scopePath)}`,
                options,
            }));
        }),
    ];
    return `${
        EDITORCONFIG_ROOT_LINE +
        sections
            .map(
                ({ path, options }) =>
                    `[${path}]\n${Object.entries(options)
                        .map(([key, value]) => `${key} = ${String(value)}`)
                        .join('\n')}`,
            )
            .join('\n\n')
    }\n`;
}

function buildPrettierFile(planned: PlannedConfig): string {
    const settings = planned.session.settings;
    const format = planned.scope.settings.tables.format;
    const plugins = listPrettierPlugins(planned.session.scopes.flatMap(({ configurations }) => configurations))
        .values()
        .toArray();
    const overrides = [
        PRETTIER_MARKDOWN_OVERRIDE,
        ...plugins.flatMap((plugin) => plugin.overrides),
        ...listFormatOverrides(settings),
    ];
    const scopeFormat = { ...format, quotes: format.quotes ?? DEFAULT_QUOTES.prettier };
    const value = {
        tabWidth: scopeFormat.indent_width,
        useTabs: scopeFormat.indent_style === 'tab',
        printWidth: scopeFormat.print_width,
        singleQuote: scopeFormat.quotes === 'single',
        trailingComma: scopeFormat.trailing_commas,
        semi: scopeFormat.semicolons,
        bracketSpacing: scopeFormat.bracket_spacing,
        arrowParens: scopeFormat.arrow_parens,
        proseWrap: scopeFormat.prose_wrap,
        ...buildPluginsOption(plugins),
        overrides,
    };
    return JSON.stringify(value, null, JSON_INDENT);
}

function buildPrettierignoreFile(planned: PlannedConfig): string {
    const ordered = [...planned.ignoreSections, ...listCheckIgnoreSections(planned.scope.settings, PRETTIER_CHECK)].map(
        (section) => ({
            ...section,
            // Prettier reads every leading ! of .prettierignore as a negation, !( included.
            patterns: orderIgnorePatterns(section.patterns.toSorted(compareText), (pattern) => pattern.startsWith('!')),
        }),
    );
    const lines = keepFirstPatterns(ordered).flatMap(({ title, patterns }) =>
        patterns.length === 0
            ? []
            : [
                  '',
                  ...title
                      .replaceAll('\r\n', '\n')
                      .replaceAll('\r', '\n')
                      .split('\n')
                      .map((line) => `# ${line}`),
                  ...patterns,
              ],
    );
    return [...lines, ''].join('\n').trimStart();
}

export const FORMAT_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'format/.prettierignore': buildPrettierignoreFile,
    'format/.editorconfig': buildEditorconfigFile,
    'format/prettier.json': buildPrettierFile,
};
