import { YAML_FORMAT } from '#cli/config/parsers/formats.ts';
import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import { getLimit, getTable, selectFormat } from '#cli/settings/tables.ts';
import { Document, type Node, type Scalar, type YAMLMap, type YAMLSeq } from 'yaml';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';

import {
    SWIFT_FILES,
    SWIFTLINT_OPT_IN,
    SWIFTLINT_ANALYZER,
    SWIFTLINT_COMMENTS,
    SWIFTLINT_LEVEL_NOTE,
    SWIFTLINT_FUNCTION_NESTING,
} from '#cli/config/configurations/swift/linters.ts';

function buildSwiftlintOptions(planned: PlannedConfig, offSet: Set<string>) {
    const format = selectFormat(planned.scope.settings.tables.format, SWIFT_FILES, planned.scope.path);
    const fileLineLimit = getLimit(planned.scope.settings, 'max_file_lines', 'swift');
    const typeLineLimit = getLimit(planned.scope.settings, 'max_type_lines', 'swift');
    const parameterLimit = getLimit(planned.scope.settings, 'max_function_parameters', 'swift');
    const functionLineLimit = getLimit(planned.scope.settings, 'max_function_lines', 'swift');
    const complexityLimit =
        planned.level === 'all' ? getLimit(planned.scope.settings, 'max_cyclomatic_complexity', 'swift') : undefined;
    const closureLineLimit = getLimit(planned.scope.settings, 'max_closure_lines', 'swift');
    const options = {
        line_length: { warning: format.print_width, error: format.print_width, ignores_urls: true },
        file_length: { warning: fileLineLimit, error: fileLineLimit, ignore_comment_only_lines: true },
        type_body_length: { warning: typeLineLimit, error: typeLineLimit },
        function_parameter_count: {
            warning: parameterLimit,
            error: parameterLimit,
            ignores_default_parameters: false,
        },
        function_body_length: { warning: functionLineLimit, error: functionLineLimit },
        // No limit setting applies at level basic, so the rule keeps SwiftLint's default there.
        ...(planned.level === 'all' && {
            cyclomatic_complexity: { warning: complexityLimit, error: complexityLimit },
        }),
        closure_body_length: { warning: closureLineLimit, error: closureLineLimit },
        identifier_name: {
            min_length: 1,
            max_length: getTable(planned.scope.settings, 'naming').swift?.max_characters,
        },
        type_name: { min_length: 1, max_length: getTable(planned.scope.settings, 'naming').swift?.max_characters },
        nesting: {
            type_level: { warning: 1, error: 1 },
            function_level: { warning: SWIFTLINT_FUNCTION_NESTING, error: SWIFTLINT_FUNCTION_NESTING },
        },
        unused_import: { always_keep_imports: getTable(planned.scope.settings, 'swift').allowed_unused_imports },
    };
    const enabled = Object.entries(options).filter(([rule]) => !offSet.has(rule));
    return Object.fromEntries(enabled);
}

function buildSwiftlintFile(planned: PlannedConfig): string {
    const { ignored, always, levelOff } = splitDisabledRules(planned);
    const offSet = new Set([...ignored, ...always, ...levelOff]);
    const scopeOff = [...offSet].filter(
        (rule) => !always.includes(rule) && !SWIFTLINT_OPT_IN.has(rule) && !SWIFTLINT_ANALYZER.has(rule),
    );
    const document = new Document({
        ...buildSwiftlintOptions(planned, offSet),
        disabled_rules: [...always, ...scopeOff],
        opt_in_rules: [...SWIFTLINT_OPT_IN.difference(offSet)],
        analyzer_rules: [...SWIFTLINT_ANALYZER.difference(offSet)],
    });
    for (const { key } of (document.contents as YAMLMap<Scalar<string>, Node>).items) {
        const comment = SWIFTLINT_COMMENTS[key.value as keyof typeof SWIFTLINT_COMMENTS] as string | undefined;
        if (comment !== undefined) key.commentBefore = comment;
    }
    const firstScopeOff = (document.get('disabled_rules') as YAMLSeq<Node>).items[always.length];
    if (firstScopeOff !== undefined) firstScopeOff.commentBefore = SWIFTLINT_LEVEL_NOTE;
    return document.toString(YAML_FORMAT).trimEnd();
}

export const SWIFTLINT_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'swift/swiftlint.yml': buildSwiftlintFile,
};
