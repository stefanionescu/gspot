import { isUtf8 } from 'node:buffer';
import { getExtension } from '#cli/system/paths.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { TomlTable } from '#cli/types/settings.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { SQL_TAG } from '#cli/config/configurations/sql.ts';
import { getLineIndent } from '#cli/system/text/positions.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { readPyproject } from '#cli/parsers/projects/pyproject.ts';
import type { Repository, ConflictingConfig } from '#cli/types/repository.ts';
import { ruffOptionsSchema, ruffProjectSchema } from '#cli/schemas/generation.ts';
import type { RuffOptions, FormatSources, SettingsDraft } from '#cli/types/generation.ts';

import {
    TAB_STEP,
    PYTHON_TAG,
    SCRIPT_FILES,
    EDITORCONFIG_FILE,
    SCRIPT_EXTENSIONS,
    FORMATTER_DEFAULTS,
    UNREADABLE_CONFIG_MESSAGE,
} from '#cli/config/generation/setup.ts';

function convertRuffFormat(options: RuffOptions): TomlTable {
    const fields = {
        indent_style: options.format?.['indent-style'],
        indent_width: options['indent-width'],
        print_width: options['line-length'],
        quotes: options.format?.['quote-style'],
    };
    return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}

function getFormatterDefaults(sources: FormatSources, teamWidth: number | undefined) {
    const ruff = sources.ruff?.options;
    const printWidth = sources.prettier.get('')?.find(({ path }) => path === EDITORCONFIG_FILE)?.options.printWidth;
    const written = printWidth === undefined ? {} : { print_width: printWidth };
    return FORMATTER_DEFAULTS.map(({ tag, paths, format }) => {
        const inherited = tag === SQL_TAG && teamWidth !== undefined ? { print_width: teamWidth } : {};
        const carried = tag === PYTHON_TAG && ruff !== undefined ? convertRuffFormat(ruff) : {};
        return { tag, paths, format: { ...format, ...inherited, ...written, ...carried } };
    });
}

function listDifferingOverrides(
    paths: readonly string[],
    format: TomlTable,
    { fields, repositoryPaths }: { fields: TomlTable; repositoryPaths: readonly string[] },
): TomlTable[] {
    const differing = Object.entries(format).filter(([key, value]) => fields[key] !== value);
    const tracked = paths.filter((glob) => repositoryPaths.some(buildPathMatcher([glob])));
    return differing.length === 0 || tracked.length === 0 ? [] : [{ paths: tracked, ...Object.fromEntries(differing) }];
}

function listIndentSteps(text: string): string[] {
    let previousWidth = 0;
    return text.split('\n').flatMap((line) => {
        const indent = getLineIndent(line);
        if (indent.length === line.length) return [];
        if (indent.includes('\t')) return [TAB_STEP];
        const step = indent.length - previousWidth;
        previousWidth = indent.length;
        return step > 0 ? [String(step)] : [];
    });
}

/**
Find the indent that most lines of the .sh and .bash files use. init records it once, because reading it on each run
makes a new script change a generated file.
*/
function detectScriptIndent(repository: Repository): TomlTable {
    const steps = repository.files
        .filter((file) => file.kind === 'source' && SCRIPT_EXTENSIONS.includes(getExtension(file.path)))
        .flatMap((file) => {
            const bytes = readOptionalBytes(repository.root, file.path, file.path);
            return listIndentSteps(bytes !== undefined && isUtf8(bytes) ? bytes.toString('utf8') : '');
        });
    const [step] =
        [...Map.groupBy(steps, (each) => each)].toSorted(
            ([firstStep, firstLines], [secondStep, secondLines]) =>
                secondLines.length - firstLines.length || compareText(firstStep, secondStep),
        )[0] ?? [];
    if (step === undefined) return {};
    return step === TAB_STEP ? { indent_style: 'tab' } : { indent_style: 'space', indent_width: Number(step) };
}

/**
Read the Ruff options of one settings file.

@returns null when the file is missing, is not UTF-8, or holds no Ruff options, because `tryParseFile` returns
undefined for a file that does not parse.
*/
function readRuffFile(root: string, path: string): RuffOptions | null {
    if (path === PYPROJECT_TOML) return readPyproject(root, path, ruffProjectSchema)?.tool?.ruff ?? null;
    const bytes = readOptionalBytes(root, path, path);
    const text = bytes !== undefined && isUtf8(bytes) ? bytes.toString('utf8') : undefined;
    return text === undefined ? null : parseTomlFile(path, text, ruffOptionsSchema);
}

/**
Read the Ruff config in the root folder that Ruff reads first: `.ruff.toml`, `ruff.toml`, or the `tool.ruff` table of
pyproject.toml. A config that does not parse drops the whole file.
*/
export function readRuffSource(root: string, conflictingConfigs: readonly ConflictingConfig[]): FormatSources['ruff'] {
    const config = conflictingConfigs.find((config) => config.tool === 'ruff' && !config.path.includes('/'));
    if (config === undefined) return undefined;
    const options = tryParseFile(() => readRuffFile(root, config.path));
    return options === null
        ? undefined
        : { path: config.path, options: options ?? { dropped: [UNREADABLE_CONFIG_MESSAGE] } };
}

export function buildFormatterOverrides(
    fields: TomlTable,
    repository: Repository,
    { repositoryPaths, formatSources }: SettingsDraft,
    teamWidth: number | undefined,
): { sql: TomlTable[]; other: TomlTable[] } {
    const tags = new Set(repository.files.filter((file) => file.kind === 'source').flatMap((file) => file.tags));
    const sql: TomlTable[] = [];
    const other: TomlTable[] = [];
    const base = { fields, repositoryPaths };
    for (const { tag, paths, format } of getFormatterDefaults(formatSources, teamWidth)) {
        if (!tags.has(tag)) continue;
        const target = tag === SQL_TAG ? sql : other;
        target.push(...listDifferingOverrides(paths, format, base));
    }
    other.push(...listDifferingOverrides(SCRIPT_FILES, detectScriptIndent(repository), base));
    return { sql, other };
}
