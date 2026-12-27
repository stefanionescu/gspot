import { isUtf8 } from 'node:buffer';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getTool } from '#cli/manifests/tools.ts';
import { findValueAt } from '#cli/system/tables.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { muteOutput } from '#cli/system/terminal.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { parseYamlFile } from '#cli/parsers/formats/yaml.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { joinScopeSelector } from '#cli/settings/values/paths.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { convertToGlob } from '#cli/repository/files/gitignore.ts';
import { prettierSettingsSchema } from '#cli/schemas/generation.ts';
import { FORMAT_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { tryParseFile, parseFileFields } from '#cli/parsers/validation.ts';
import type { TomlTable, ScopeConfigurations } from '#cli/types/settings.ts';
import { readEditorconfig } from '#cli/generation/setup/format/editorconfig.ts';
import { readRuffSource, buildFormatterOverrides } from '#cli/generation/setup/format/overrides.ts';
import type { Repository, ScopeFolder, TrackedFile, ConflictingConfig } from '#cli/types/repository.ts';

import type {
    FormatSearch,
    PrettierStyle,
    SettingsDraft,
    FormatSources,
    PrettierOptions,
    PrettierScripts,
} from '#cli/types/generation.ts';
import {
    PROSE_TAGS,
    IGNORE_FILE_NAME,
    EDITORCONFIG_FILE,
    PRETTIER_DEFAULTS,
    SCRIPT_CONFIG_FILE,
    PRETTIER_PACKAGE_KEY,
    PRETTIER_SCRIPT_NAME,
    PRETTIER_FILE_FORMATS,
} from '#cli/config/generation/setup.ts';

function convertQuotes({ singleQuote }: Pick<PrettierStyle, 'singleQuote'>): 'single' | 'double' | undefined {
    if (singleQuote === undefined) return undefined;
    return singleQuote ? 'single' : 'double';
}

function buildFormatTable(fields: TomlTable, overrides: TomlTable[]): TomlTable {
    const table: TomlTable = { ...fields };
    if (overrides.length > 0) table['override'] = overrides;
    return Object.values(table).every((value) => value === undefined) ? {} : { format: table };
}

function convertPrettierFormat(options: PrettierStyle): TomlTable {
    const indent = options.useTabs === true ? 'tab' : 'space';
    const indentStyle = options.useTabs === undefined ? undefined : indent;
    return {
        indent_style: indentStyle,
        indent_width: options.tabWidth,
        print_width: options.printWidth,
        quotes: convertQuotes(options),
        semicolons: options.semi,
        trailing_commas: options.trailingComma,
        bracket_spacing: options.bracketSpacing,
        arrow_parens: options.arrowParens,
        prose_wrap: options.proseWrap,
    };
}

function getRootStyle(style: PrettierStyle | null, repository: Repository, draft: SettingsDraft) {
    const width = findValueAt(draft.template?.table, ['format', 'print_width']);
    const teamWidth = typeof width === 'number' ? width : undefined;
    const options = hasNonProseSource(repository) ? { ...PRETTIER_DEFAULTS, ...style } : style;
    if (teamWidth === undefined || style?.printWidth !== undefined) return { style: options, teamWidth };
    return { style: { ...options, printWidth: teamWidth }, teamWidth };
}

function hasNonProseSource(repository: Repository): boolean {
    return repository.files.some((file) => file.kind === 'source' && file.tags.some((tag) => !PROSE_TAGS.has(tag)));
}

function readPrettierFile(
    { root, scopePath, scripts }: FormatSearch,
    name: string,
): { path: string; options: PrettierOptions } | undefined {
    const path = scopePath === '' ? name : `${scopePath}/${name}`;
    const bytes = readOptionalBytes(root, path, path);
    const text = bytes !== undefined && isUtf8(bytes) ? bytes.toString('utf8') : undefined;
    const options = text === undefined ? undefined : parsePrettierFile(path, text, scripts);
    return options === undefined ? undefined : { path, options };
}

/**
Read every Prettier source of a scope: the configs of the replace list of Prettier, in its order, and then the
EditorConfig source. The first entry is the one whose settings init carries over. A `prettier` key of package.json that
is not a valid Prettier config holds only the note that names the key. The key of package.yaml stays unread, and so
does the ignore file, which holds no settings.

@param replaced the replace list of the Prettier tool of the format manifest.
*/
function readPrettierOptions(
    search: FormatSearch,
    replaced: NonNullable<Tool['replace']>,
): Array<{ path: string; options: PrettierOptions }> {
    const { root, scopePath } = search;
    const packagePath = scopePath === '' ? PACKAGE_JSON : `${scopePath}/${PACKAGE_JSON}`;
    const sources = replaced.flatMap((entry) => {
        if (typeof entry === 'string') {
            const source = IGNORE_FILE_NAME.test(entry) ? undefined : readPrettierFile(search, entry);
            return source === undefined ? [] : [source];
        }
        const key =
            entry.file === PACKAGE_JSON ? tryParseFile(() => readPackageJson(root, packagePath))?.prettier : undefined;
        if (key === undefined) return [];
        const options = prettierSettingsSchema.safeParse(key).data ?? { dropped: [PRETTIER_PACKAGE_KEY] };
        return [{ path: packagePath, options }];
    });
    const editorconfig = readEditorconfig(posix.join(root, scopePath));
    return [
        ...sources,
        ...(editorconfig === null
            ? []
            : [
                  {
                      path: scopePath === '' ? EDITORCONFIG_FILE : `${scopePath}/${EDITORCONFIG_FILE}`,
                      options: editorconfig,
                  },
              ]),
    ];
}

/**
Get the format options of a scope from its sources. A scope with no Prettier source and no Prettier dependency keeps
only its EditorConfig options.
*/
function getFormatOptions(scopePath: string, draft: SettingsDraft, repository: Repository): PrettierStyle | null {
    const sources = draft.formatSources.prettier.get(scopePath) ?? [];
    const editorconfig = sources.find(({ path }) => posix.basename(path) === EDITORCONFIG_FILE)?.options ?? null;
    const prettier = sources.find(({ path }) => posix.basename(path) !== EDITORCONFIG_FILE)?.options;
    const dependencyFiles = repository.dependencyFiles.filter(
        (file) => selectScopePath(file.path, draft.scopes) === scopePath,
    );
    if (prettier === undefined && dependencyFiles.every(({ dependencies }) => dependencies['prettier'] === undefined))
        return editorconfig;
    const overrides = [editorconfig, prettier].flatMap((source) => source?.overrides ?? []);
    return { ...PRETTIER_DEFAULTS, ...editorconfig, ...prettier, overrides };
}

/**
Build the format overrides of a Prettier config. A glob that matches no tracked file and no folder of one stays out,
because `gspot/unmatched-paths` reports such a glob.
*/
export function buildPrettierOverrides(
    options: PrettierStyle | null,
    scopePath: string,
    repositoryPaths: readonly string[],
): TomlTable[] {
    return (options?.overrides ?? [])
        .map((override) => ({
            paths: [override.files]
                .flat()
                .map((glob) => convertToGlob(glob, ''))
                .filter((glob) => repositoryPaths.some(buildPathMatcher([joinScopeSelector(glob, scopePath, 'glob')]))),
            ...convertPrettierFormat(override.options),
        }))
        .filter(
            (override: TomlTable & { paths: string[] }) =>
                override.paths.length > 0 && Object.values(override).filter((value) => value !== undefined).length > 1,
        );
}

/**
Read the format sources of each scope once, before init builds its settings: the Prettier sources of the scope, and the
Ruff config in the root folder.
*/
export function readFormatSources(
    root: string,
    scopes: readonly ScopeFolder[],
    scripts: PrettierScripts,
    conflictingConfigs: readonly ConflictingConfig[],
): FormatSources {
    const replaced = getTool(readConfigurations().values(), 'prettier').replace ?? [];
    return {
        prettier: new Map(
            scopes.map(({ path }) => [path, readPrettierOptions({ root, scopePath: path, scripts }, replaced)]),
        ),
        ruff: readRuffSource(root, conflictingConfigs),
    };
}

export async function readPrettierScripts(
    root: string,
    files: TrackedFile[],
    scopes: ScopeFolder[],
): Promise<PrettierScripts> {
    const folders = new Set(['.', ...scopes.map(({ path }) => path)]);
    const scripts = files
        .map(({ path }) => path)
        .filter((path) => PRETTIER_SCRIPT_NAME.test(posix.basename(path)) && folders.has(posix.dirname(path)));
    using _output = muteOutput();
    const results = await Promise.all(
        scripts.map(async (path): Promise<Array<[string, PrettierOptions]>> => {
            let options: PrettierOptions | undefined;
            try {
                const module = (await import(pathToFileURL(join(root, path)).href)) as { default?: unknown };
                options = parseFileFields(path, module.default ?? module, prettierSettingsSchema);
            } catch {
                // A script that does not load or holds other fields stays out, and the carryover table names it.
            }
            return options === undefined ? [] : [[path, options]];
        }),
    );
    return new Map(results.flat());
}

export function parsePrettierFile(path: string, text: string, scripts: PrettierScripts): PrettierOptions | undefined {
    if (SCRIPT_CONFIG_FILE.test(path)) return scripts.get(path);
    const format = PRETTIER_FILE_FORMATS[posix.basename(path)];
    const parsers = { yaml: parseYamlFile, json: parseJsonFile, toml: parseTomlFile };
    return tryParseFile(() =>
        parseFileFields(path, format === undefined ? {} : parsers[format](path, text), prettierSettingsSchema),
    );
}

/**
Tell whether init cannot read a Prettier config that it replaces. `readFormatSources` parses the configs in the folder
of each scope and keeps each one that parses, so a config there that the sources lack does not parse. It skips the
ignore file, which holds no settings. A config in another folder is parsed here, and init loads no script config there.
*/
export function isUnreadablePrettierConfig(path: string, text: string, formatSources: FormatSources): boolean {
    if (IGNORE_FILE_NAME.test(path)) return false;
    const slash = path.lastIndexOf('/');
    const sources = formatSources.prettier.get(slash === -1 ? '' : path.slice(0, slash));
    return sources === undefined
        ? parsePrettierFile(path, text, new Map<string, PrettierOptions>()) === undefined
        : sources.every((source) => source.path !== path);
}

export function readScopeFormat(
    { scopePath, configurations }: ScopeConfigurations,
    draft: SettingsDraft,
    repository: Repository,
): TomlTable {
    if (!isConfigurationSelected([{ configurations }], FORMAT_CONFIGURATION)) return {};
    const read = getFormatOptions(scopePath, draft, repository);
    const { style, teamWidth } =
        scopePath === '' ? getRootStyle(read, repository, draft) : { style: read, teamWidth: undefined };
    const fields = style === null ? {} : convertPrettierFormat(style);
    const imported = buildPrettierOverrides(style, scopePath, draft.repositoryPaths);
    if (scopePath !== '') return buildFormatTable(fields, imported);
    const defaults = buildFormatterOverrides(fields, repository, draft, teamWidth);
    // Imported overrides win for SQL. Ruff and shell settings still win for their files.
    return buildFormatTable(fields, [...defaults.sql, ...imported, ...defaults.other]);
}
