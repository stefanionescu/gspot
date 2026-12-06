import { getTable } from '#cli/settings/tables.ts';
import { stringify } from '@decimalturn/toml-patch';
import { compareText } from '#cli/system/text/order.ts';
import { GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import { CONFIG_TOML_FORMAT } from '#cli/config/parsers/formats.ts';
import { MESSAGE_FILE_SUFFIX, TRANSLATIONS_CONFIGURATION } from '#cli/config/settings/detected.ts';
import type { ConfigBuilder, IgnoreSection, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { convertToGlobs, keepFirstPatterns, listCheckIgnoreSections } from '#cli/configurations/ignores.ts';

import {
    TYPOS_CHECK,
    LOCKFILE_GLOB,
    LOCKFILE_EXTENSION,
    TYPOS_FORMAT_GLOBS,
    EXTEND_EXCLUDE_LINE,
    MESSAGE_FILES_TITLE,
    ENGLISH_LOCALE_GLOBS,
    TYPOS_LOCKFILE_GLOBS,
    TYPOS_IGNORE_PATTERNS,
} from '#cli/config/configurations/general.ts';

// typos reads every file as English. The section comes first, so that a later path that you ignore still wins.
function listMessageSections({ scope }: PlannedConfig): IgnoreSection[] {
    const folder = scope.settings.tables.translations?.messages_folder;
    if (folder === undefined || !scope.settings.configurations.includes(TRANSLATIONS_CONFIGURATION)) return [];
    const path = folder.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
    const english = ENGLISH_LOCALE_GLOBS.flatMap((locale) => [
        `!${path}/${locale}${MESSAGE_FILE_SUFFIX}`,
        `!${path}/${locale}/**`,
    ]);
    return [
        {
            key: 'configurations',
            title: MESSAGE_FILES_TITLE,
            patterns: [`${path}/**/*${MESSAGE_FILE_SUFFIX}`, ...english],
        },
    ];
}

function buildTyposSections(planned: PlannedConfig): IgnoreSection[] {
    const sections = [
        ...listMessageSections(planned),
        ...planned.ignoreSections,
        ...listCheckIgnoreSections(planned.scope.settings, TYPOS_CHECK),
    ].map((section) => {
        if (section.key === 'lockfiles')
            return {
                ...section,
                patterns: [...section.patterns, ...TYPOS_LOCKFILE_GLOBS].filter(
                    (path) => path === LOCKFILE_GLOB || !path.endsWith(LOCKFILE_EXTENSION),
                ),
            };
        return section.key === 'generators'
            ? { ...section, patterns: [...section.patterns, ...TYPOS_FORMAT_GLOBS] }
            : section;
    });
    return keepFirstPatterns(
        sections.map((section) => ({
            ...section,
            patterns: convertToGlobs([section]),
        })),
    );
}

function serializeIgnoredGlobs(sections: IgnoreSection[]): string {
    return [
        EXTEND_EXCLUDE_LINE,
        ...sections.flatMap(({ title, patterns }) =>
            patterns.length === 0
                ? []
                : [
                      ...title
                          .replaceAll('\r\n', '\n')
                          .replaceAll('\r', '\n')
                          .split('\n')
                          .map((line) => `  # ${line}`),
                      ...patterns.map((pattern) => `  ${JSON.stringify(pattern)},`),
                  ],
        ),
        ']',
    ].join('\n');
}

function buildTyposFile(planned: PlannedConfig): string {
    const spelling = getTable(planned.scope.settings, 'spelling');
    const allowed = Object.fromEntries<string>(
        Object.keys(spelling.allowed_words)
            .toSorted(compareText)
            .map((word) => [word, word]),
    );
    const text = stringify(
        {
            default: {
                locale: spelling.locale,
                'extend-ignore-re': TYPOS_IGNORE_PATTERNS,
                'extend-words': allowed,
            },
        },
        CONFIG_TOML_FORMAT,
    );
    return [text, '[files]', serializeIgnoredGlobs(buildTyposSections(planned))].join('\n');
}

export const SPELLING_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'spelling/typos.toml': buildTyposFile,
};
