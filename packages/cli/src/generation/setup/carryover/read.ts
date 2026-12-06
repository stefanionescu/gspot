import { posix } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { buildRuffCarryover } from '#cli/generation/setup/carryover/ruff.ts';
import { listUnparsedCiFiles } from '#cli/repository/setup/lint-commands.ts';
import { nameSharedSections } from '#cli/generation/setup/carryover/sections.ts';
import { readIgnoreFiles } from '#cli/generation/setup/carryover/ignore-files.ts';
import { readPyrightCarryover } from '#cli/generation/setup/carryover/pyright.ts';
import { listUnparsedDependencyFiles } from '#cli/repository/projects/dependencies.ts';
import type { Carryover, CarryoverRow, CarryoverInput } from '#cli/types/generation.ts';
import { parsePrettierFile, buildPrettierOverrides } from '#cli/generation/setup/format/prettier.ts';
import { readCommitlintCarryover, readMarkdownlintCarryover } from '#cli/generation/setup/carryover/rules.ts';

import {
    CARRIED_TOOLS,
    EMPTY_CARRYOVER,
    EDITORCONFIG_FILE,
    EDITORCONFIG_WORDS,
    PRINTED_RULE_TOOLS,
    SCAN_FIRST_MESSAGE,
    CARRYOVER_ROW_START,
    PRETTIER_EXCLUDE_KEY,
    UNREAD_TYPOS_MESSAGE,
    UNREAD_CONFIG_MESSAGE,
    PRETTIER_OVERRIDES_KEY,
    UNREADABLE_CONFIG_MESSAGE,
} from '#cli/config/generation/setup.ts';

function listUncomparedRows({ conflictingConfigs, tools }: CarryoverInput): CarryoverRow[] {
    return PRINTED_RULE_TOOLS.flatMap(({ tool }) =>
        conflictingConfigs
            .filter((config) => config.tool === tool && tools.has(tool))
            .map(({ path }) => ({ ...CARRYOVER_ROW_START, path, tool, dropped: [SCAN_FIRST_MESSAGE] })),
    );
}

function listUnreadRows(input: CarryoverInput, rows: CarryoverRow[]): CarryoverRow[] {
    const { conflictingConfigs, tools, repository, prettierScripts } = input;
    // A shared file holds the config of each tool under its own key, so only a row of that tool reads the key.
    const unread = conflictingConfigs.filter(
        ({ path, tool, shared }) =>
            CARRIED_TOOLS.has(tool) &&
            tools.has(tool) &&
            rows.every((row) => row.path !== path || (shared && row.tool !== tool)),
    );
    return [...new Map(unread.map(({ path, tool }) => [path, tool]))].map(([path, tool]) => {
        let isUnreadable = false;
        if (tool === 'prettier') {
            const bytes = readOptionalBytes(repository.root, path, path);
            const text = bytes !== undefined && isUtf8(bytes) ? bytes.toString('utf8') : '';
            isUnreadable = parsePrettierFile(path, text, prettierScripts) === undefined;
        }
        let dropped = UNREAD_CONFIG_MESSAGE;
        if (isUnreadable) dropped = UNREADABLE_CONFIG_MESSAGE;
        else if (tool === 'typos') dropped = UNREAD_TYPOS_MESSAGE;
        return { ...CARRYOVER_ROW_START, path, tool, dropped: [dropped] };
    });
}

function renameEditorconfigKeys(row: CarryoverRow): CarryoverRow {
    if (posix.basename(row.path) !== EDITORCONFIG_FILE) return row;
    return {
        ...row,
        carried: row.carried.map((key) => EDITORCONFIG_WORDS[key] ?? key),
        dropped: row.dropped.map((key) => EDITORCONFIG_WORDS[key] ?? key),
    };
}

function listPrettierRows(input: CarryoverInput): CarryoverRow[] {
    const { session, formatSources, repositoryPaths, tools } = input;
    if (!tools.has('prettier')) return [];
    return session.scopes.flatMap(({ path: scopePath }) => {
        const sources = formatSources.prettier.get(scopePath) ?? [];
        const readPath = sources[0]?.path;
        const readKeys = new Set(sources.slice(0, 1).flatMap(({ options }) => Object.keys(options)));
        return sources.map(({ path, options }) => {
            const { dropped, overrides, ...style } = options;
            const inOverrides = (overrides ?? []).flatMap((override) => [
                ...override.options.dropped,
                ...(override.excludeFiles === undefined ? [] : [PRETTIER_EXCLUDE_KEY]),
            ]);
            const keys = Object.keys(style);
            const held = new Set(
                [...keys, PRETTIER_OVERRIDES_KEY].filter(
                    (key) => path === readPath || (posix.basename(path) === EDITORCONFIG_FILE && !readKeys.has(key)),
                ),
            );
            const isOverridden =
                held.has(PRETTIER_OVERRIDES_KEY) &&
                buildPrettierOverrides(options, scopePath, repositoryPaths).length > 0;
            return renameEditorconfigKeys({
                ...CARRYOVER_ROW_START,
                path,
                tool: 'prettier',
                carried: [...keys.filter((key) => held.has(key)), ...(isOverridden ? [PRETTIER_OVERRIDES_KEY] : [])],
                dropped: [...new Set([...dropped, ...inOverrides, ...keys.filter((key) => !held.has(key))])],
            });
        });
    });
}

export async function readCarryover(input: CarryoverInput): Promise<Carryover> {
    const sections = [
        { ...EMPTY_CARRYOVER, rows: [...listPrettierRows(input), ...listUncomparedRows(input)] },
        readIgnoreFiles(input),
        buildRuffCarryover(input),
        readPyrightCarryover(input),
        readMarkdownlintCarryover(input),
        await readCommitlintCarryover(input),
        {
            ...EMPTY_CARRYOVER,
            rows: [
                ...listUnparsedDependencyFiles(input.repository.files, input.repository.dependencyFiles),
                ...listUnparsedCiFiles(input.repository),
            ].map((path) => ({ ...CARRYOVER_ROW_START, path, tool: 'gspot', dropped: [UNREADABLE_CONFIG_MESSAGE] })),
        },
    ];
    const rows = sections.flatMap((section) => section.rows);
    const tools = Object.fromEntries(sections.flatMap((section) => Object.entries(section.tools)));
    const ignore = [...input.templateIgnore, ...sections.flatMap((section) => section.ignore)];
    return {
        settings: {
            ...(Object.keys(tools).length > 0 && { tools }),
            ...(ignore.length > 0 && { ignore }),
        },
        rows: nameSharedSections([...rows, ...listUnreadRows(input, rows)], input.conflictingConfigs),
    };
}
