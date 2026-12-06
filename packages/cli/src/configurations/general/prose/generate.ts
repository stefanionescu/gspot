import { stringify } from 'yaml';
import { sep, relative } from 'node:path';
import { dirname } from 'node:path/posix';
import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { compareText } from '#cli/system/text/order.ts';
import { VALE_PACKAGES, VALE_STYLES_PATH } from '#cli/config/tools/vale.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';

import {
    ACRONYMS,
    VOCAB_LINE,
    ACRONYM_NAME,
    BLOCK_IGNORES,
    LENGTH_STYLES,
    TERMS_MESSAGE,
    TOKEN_IGNORES,
    MIN_ALERT_LINE,
    NO_STYLES_LINE,
    PROSE_GRAMMARS,
    VALE_OFF_RULES,
    ACRONYM_MESSAGE,
    ACRONYM_PATTERN,
    BANNED_HEADINGS,
    ALL_FILES_SECTION,
    FILE_NAME_PATTERN,
    VALE_MARKUP_FILES,
    VALE_MARKUP_RULES,
    DIGIT_WORD_PATTERN,
    HEADING_CASE_STYLE,
    VALE_COMMENT_RULES,
    VALE_REGEX_SYMBOLS,
    STYLES_PATH_COMMENT,
    VALE_SKIPPED_SCOPES,
    MARKUP_RULES_COMMENT,
    BANNED_HEADING_MESSAGE,
    ACRONYM_DEFINITION_PATTERN,
} from '#cli/config/configurations/prose.ts';

function listExceptions(words: string[]): string[] {
    return [...new Set([...words, ...ACRONYMS])]
        .toSorted(compareText)
        .map((word) => word.replaceAll(VALE_REGEX_SYMBOLS, (symbol) => `\\${symbol}`));
}

function listAllowedWords(session: Session): string[] {
    const products = session.scopes.flatMap(({ configurations }) =>
        configurations.flatMap((configuration) => [
            ...configuration.tools.map((tool) => tool.name),
            ...configuration.allowed_words,
        ]),
    );
    const words = session.scopes.flatMap((scope) => Object.keys(getTable(scope.settings, 'spelling').allowed_words));
    return [...new Set([...products, ...words])];
}

function buildAcronymsStyle(planned: PlannedConfig): string {
    const words = listAllowedWords(planned.session);

    return stringify({
        extends: 'conditional',
        message: ACRONYM_MESSAGE,
        level: 'error',
        ignorecase: false,
        first: ACRONYM_PATTERN,
        second: ACRONYM_DEFINITION_PATTERN,
        exceptions: listExceptions(words).filter((word) => ACRONYM_NAME.test(word)),
    });
}

function buildValeIniFile(planned: PlannedConfig): string {
    const formats = Object.entries(PROSE_GRAMMARS).flatMap(([extension, grammar]) =>
        'format' in grammar ? [[extension.slice(1), grammar.format] as const] : [],
    );
    const lines = [
        STYLES_PATH_COMMENT,
        ...[VALE_STYLES_PATH, GSPOT_PATHS.valePackages].map((path) => {
            const stylesPath = relative(dirname(planned.targetPath), path);
            return `StylesPath = ${sep === '/' ? stylesPath : stylesPath.split(sep).join('/')}`;
        }),
        MIN_ALERT_LINE,
        `SkippedScopes = ${VALE_SKIPPED_SCOPES}`,
        `Packages = ${VALE_PACKAGES.map(({ url }) => url).join(', ')}`,
        VOCAB_LINE,
        '',
        '[formats]',
        ...formats.map(([extension, format]) => `${extension} = ${format}`),
        '',
        ALL_FILES_SECTION,
        `BasedOnStyles = ${['gspot', 'Vale', ...VALE_PACKAGES.map(({ name }) => name)].join(', ')}`,
        `BlockIgnores = ${BLOCK_IGNORES.join(', ')}`,
        `TokenIgnores = ${TOKEN_IGNORES.join(', ')}`,
        ...Object.entries(VALE_OFF_RULES).flatMap(([rule, reason]) => [`# ${reason}`, `${rule} = NO`]),
        MARKUP_RULES_COMMENT,
        ...VALE_MARKUP_RULES.map((rule) => `${rule} = NO`),
        '',
        `[*.{${formats.map(([extension]) => extension).join(',')}}]`,
        NO_STYLES_LINE,
        ...VALE_COMMENT_RULES.map((rule) => `${rule} = YES`),
        '',
        `[${VALE_MARKUP_FILES}]`,
        ...VALE_MARKUP_RULES.map((rule) => `${rule} = YES`),
    ];
    return lines.join('\n');
}

function buildBannedHeadingsStyle(planned: PlannedConfig): string {
    const headings = [...new Set([...BANNED_HEADINGS, ...getTable(planned.scope.settings, 'prose').banned_headings])];
    return stringify({
        extends: 'existence',
        message: BANNED_HEADING_MESSAGE,
        level: 'error',
        ignorecase: true,
        scope: 'heading',
        nonword: true,
        tokens: headings.map((heading) => {
            const escaped = heading.replaceAll(VALE_REGEX_SYMBOLS, (symbol) => `\\${symbol}`);
            return String.raw`(?:\b|^)${escaped}(?:\b|$)`;
        }),
    });
}

function buildTermsStyle(planned: PlannedConfig): string {
    const terms = Object.entries(getTable(planned.scope.settings, 'naming').terms);
    return stringify({
        extends: 'substitution',
        message: TERMS_MESSAGE,
        level: 'error',
        ignorecase: true,
        swap: Object.fromEntries(terms.toSorted(([left], [right]) => compareText(left, right))),
    });
}

function buildLengthStyle(planned: PlannedConfig, name: keyof typeof LENGTH_STYLES): string {
    const { setting, message, ...style } = LENGTH_STYLES[name];
    const max = getTable(planned.scope.settings, 'prose')[setting];
    return stringify({ ...style, message: message.replace('{{max}}', () => String(max)), level: 'error', max });
}

function buildAcceptedWordsFile(planned: PlannedConfig): string {
    const words = listAllowedWords(planned.session);

    return words.toSorted((left, right) => compareText(left, right)).join('\n');
}

export const PROSE_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'prose/styles/gspot/acronyms.yml': buildAcronymsStyle,
    'prose/styles/config/vocabularies/words/accept.txt': buildAcceptedWordsFile,
    'prose/vale.ini': buildValeIniFile,
    'prose/commit-message.ini': (planned) => {
        const stylesPath = relative(dirname(planned.targetPath), VALE_STYLES_PATH);
        return [
            `StylesPath = ${sep === '/' ? stylesPath : stylesPath.split(sep).join('/')}`,
            MIN_ALERT_LINE,
            VOCAB_LINE,
            '',
            ALL_FILES_SECTION,
            'BasedOnStyles = gspot',
            `TokenIgnores = ${TOKEN_IGNORES.join(', ')}`,
        ].join('\n');
    },
    'prose/styles/gspot/heading-case.yml': (planned) => {
        return stringify({
            ...HEADING_CASE_STYLE,
            extends: 'capitalization',
            level: 'error',
            exceptions: [...listExceptions(listAllowedWords(planned.session)), FILE_NAME_PATTERN, DIGIT_WORD_PATTERN],
        });
    },
    'prose/styles/gspot/paragraph-length.yml': (planned) => buildLengthStyle(planned, 'paragraph'),
    'prose/styles/gspot/banned-headings.yml': buildBannedHeadingsStyle,
    'prose/styles/gspot/terms.yml': buildTermsStyle,
    'prose/styles/gspot/sentence-length.yml': (planned) => buildLengthStyle(planned, 'sentence'),
    'prose/styles/gspot/item-length.yml': (planned) => buildLengthStyle(planned, 'item'),
};
