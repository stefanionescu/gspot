import { isInScope } from '#cli/repository/scopes.ts';
import { extractExtension } from '#cli/system/paths.ts';
import { listPathTags } from '#cli/repository/files/tags.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { listSourceConfigurations } from '#cli/manifests/select.ts';
import { SETTING_PLACEHOLDER } from '#cli/config/repository/files.ts';
import type { TrackedFile, CoverageScope } from '#cli/types/repository.ts';
import { escapeGlob, buildPathMatcher, buildFilenameMatcher } from '#cli/system/patterns.ts';

function buildCoverageMatcher(
    table: Configuration['files'],
    { configurations, path: scopePath, settings }: CoverageScope,
): (file: Pick<TrackedFile, 'path' | 'tags'>) => boolean {
    const isTestFile = buildPathMatcher(table.test_files ? settings.test_files : []);
    const defaults: Array<Configuration['files']> = [];
    const settingPatterns = table.paths.flatMap((path) => {
        const names = path
            .matchAll(SETTING_PLACEHOLDER)
            .map((placeholder) => placeholder.groups?.['name'] ?? '')
            .toArray();
        const unset = new Set(
            names.filter((name) => settings.valuesByKey[name] === undefined).map((name) => name.split('.', 1)[0]),
        );
        defaults.push(
            ...configurations
                .filter((configuration) => unset.has(configuration.name))
                .map((configuration) => configuration.files),
        );
        return names.length === 0 ? [] : fillSettingGlobs(path, settings.valuesByKey);
    });
    const isSettingPath = buildPathMatcher(settingPatterns);
    const owners = addPluginExtensions(
        {
            ...table,
            paths: table.paths.filter((path) => path.matchAll(SETTING_PLACEHOLDER).toArray().length === 0),
        },
        configurations,
    );
    const matches = [
        owners,
        ...defaults,
        ...(owners.languages ? listSourceConfigurations(configurations).map(({ files }) => files) : []),
    ].map((files) => buildFileMatcher(files));
    return (file) => {
        const scopeFile = { ...file, path: scopePath === '' ? file.path : file.path.slice(scopePath.length + 1) };
        return isTestFile(file.path) || isSettingPath(file.path) || matches.some((match) => match(scopeFile));
    };
}

/**
Fill each {setting:<name>} placeholder of a glob from the setting of that name, escaped as a glob. A placeholder that is
the whole glob takes the globs of a list setting. A glob that names a setting without a value fills nothing.
*/
export function fillSettingGlobs(glob: string, valuesByKey: Readonly<Record<string, unknown>>): string[] {
    const placeholders = glob.matchAll(SETTING_PLACEHOLDER).toArray();
    const values = placeholders.map((placeholder) => valuesByKey[placeholder.groups?.['name'] ?? '']);
    const list = placeholders[0]?.[0] === glob ? values[0] : undefined;
    if (Array.isArray(list)) return list.filter((value): value is string => typeof value === 'string');
    if (values.some((value) => typeof value !== 'string')) return [];
    return [
        glob.replaceAll(SETTING_PLACEHOLDER, (_placeholder, name: string) => escapeGlob(valuesByKey[name] as string)),
    ];
}

export function addPluginExtensions(
    table: Configuration['files'],
    configurations: Configuration[],
): Configuration['files'] {
    if (!table.prettier_plugins && !table.eslint_plugins) return table;
    const extensions = configurations
        .flatMap((configuration) => configuration.tools)
        .flatMap((tool) => [
            ...(table.prettier_plugins ? (tool.prettier?.extensions ?? []) : []),
            ...(table.eslint_plugins ? (tool.eslint?.extensions ?? []) : []),
        ]);
    return { ...table, extensions: [...table.extensions, ...extensions] };
}

export function buildFileMatcher(table: Configuration['files']): (file: Pick<TrackedFile, 'path' | 'tags'>) => boolean {
    const isListedFilename = buildFilenameMatcher(table.filenames);
    const isListedPath = buildPathMatcher(table.paths);
    return (file) =>
        table.extensions.includes(extractExtension(file.path)) ||
        isListedFilename(file.path) ||
        table.tags.some((tag) => file.tags.includes(tag)) ||
        isListedPath(file.path);
}

/**
Build a test of whether a files table covers a file of the scope, by its kind and by its path and tags.
*/
export function buildCoveredFileMatcher(
    table: Configuration['files'],
    scope: CoverageScope,
): (file: Pick<TrackedFile, 'path' | 'tags' | 'kind'>) => boolean {
    const isCovered = buildCoverageMatcher(table, scope);
    return (file) => isInScope(file.path, scope.path) && table.kinds.includes(file.kind) && isCovered(file);
}

export function listCoveredFiles(
    table: Configuration['files'],
    files: TrackedFile[],
    scope: CoverageScope,
): TrackedFile[] {
    const isCovered = buildCoveredFileMatcher(table, scope);
    return files.filter((file) => isCovered(file));
}

/**
Build the file record of a path that the working tree may not hold, such as a path that the change deletes or a path of
the base revision. It counts as a source file, a kind that every files table lists, with the tags of its name.
*/
export function buildFileFromPath(path: string): Pick<TrackedFile, 'path' | 'tags' | 'kind'> {
    return { path, tags: listPathTags(path), kind: 'source' };
}

export function listSourcePaths(files: TrackedFile[], endings: readonly string[]): string[] {
    return files
        .filter(
            (file) =>
                file.kind === 'source' &&
                endings.some((ending) =>
                    ending.startsWith('.')
                        ? file.path.endsWith(ending)
                        : file.path === ending || file.path.endsWith(`/${ending}`),
                ),
        )
        .map((file) => file.path);
}
