import type { Session } from '#cli/types/tools.ts';
import type { Scope } from '#cli/types/settings.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import type { SourceComment } from '#cli/types/parsers/code.ts';
import { listSelectedFiles } from '#cli/repository/files/selection.ts';
import { isReasonAccepted } from '#cli/settings/validation/reasons.ts';
import { TEXT_TAG, SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { MESSAGE_REFERENCES } from '#cli/config/configurations/general.ts';
import { parseComments, stripCommentEnd } from '#cli/parsers/code/comments.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import type { FindingPlace, SuppressionSyntax } from '#cli/types/configurations/general.ts';
import { readTrackedText, decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';

import {
    REASON_ABOVE,
    SETTINGS_REASON,
    SUPPRESSION_KIND_MESSAGES,
    FORBIDDEN_SUPPRESSION_HELP,
} from '#cli/config/configurations/gspot.ts';

function findReasonAbove(previous: SourceComment | undefined, comment: SourceComment): string | undefined {
    if (
        previous === undefined ||
        !previous.standalone ||
        previous.line + 1 !== comment.line ||
        previous.text.includes('\n')
    )
        return undefined;
    const text = stripCommentEnd(previous.text);
    return REASON_ABOVE.exec(text)?.groups?.['reason']?.trim();
}

function listSuppressionSyntaxes(scope: Scope, scopeFiles: TrackedFile[]): SuppressionSyntax[] {
    const checks = scope.configurations.flatMap((configuration) =>
        configuration.checks.map((check) => ({ check, files: check.files ?? configuration.files })),
    );
    const definitions = new Map(
        scope.configurations.flatMap((configuration) =>
            configuration.tools.flatMap((tool) =>
                tool.suppression === undefined ? [] : [[tool.name, tool.suppression] as const],
            ),
        ),
    );
    return [...definitions].map(([tool, definition]) => {
        const readers = checks.filter(({ check }) => (check.tool ?? check.command?.[0]) === tool);
        const reason = new RegExp(definition.reason, 'u');
        return {
            tool,
            selectedPaths: new Set(
                readers.flatMap(({ files }) => listSelectedFiles(files, scopeFiles, scope).map((file) => file.path)),
            ),
            marker: new RegExp(definition.marker, 'u'),
            inlineMarker: new RegExp(definition.inline_marker ?? definition.marker, 'u'),
            parseReason: (text: string) => reason.exec(text)?.groups?.['reason']?.trim(),
            forbidden: definition.forbidden === true,
            separator: definition.separator === undefined ? undefined : new RegExp(definition.separator, 'u'),
            allRules: definition.all_rules === undefined ? undefined : new RegExp(definition.all_rules, 'u'),
            limitRules: definition.limit_rules === undefined ? undefined : new RegExp(definition.limit_rules, 'u'),
        };
    });
}

function parseSuppressionRules(syntax: SuppressionSyntax, text: string): string | undefined {
    if (syntax.separator === undefined) return undefined;
    const suppression = syntax.marker.exec(text);
    return suppression === null ? undefined : (suppression.groups?.['rules'] ?? '').split(syntax.separator)[0];
}

function detectSuppressionKind(
    syntax: SuppressionSyntax,
    text: string,
    preceding: string | undefined,
): keyof typeof SUPPRESSION_KIND_MESSAGES | 'no-reason' | undefined {
    const rules = parseSuppressionRules(syntax, text);
    if (rules !== undefined) {
        if (syntax.allRules?.test(rules.trim()) === true) return 'all';
        if (syntax.limitRules?.test(rules) === true) return 'limit';
    }
    return isReasonAccepted(syntax.parseReason(text) ?? preceding) ? undefined : 'no-reason';
}

function listReasonReferenceFindings(reason: string | undefined, place: FindingPlace): CheckFinding[] {
    return MESSAGE_REFERENCES.filter(({ pattern }) => pattern.test(reason ?? '')).map(({ rule, message }) => ({
        ...place,
        rule,
        message: `This reason ${message}`,
    }));
}

function validateSuppressionComment(
    syntax: SuppressionSyntax,
    comment: SourceComment & FindingPlace,
    preceding: string | undefined,
): CheckFinding[] {
    const text = stripCommentEnd(comment.text);
    const marker = comment.standalone ? syntax.marker : syntax.inlineMarker;
    if (!marker.test(text)) return [];
    const at = { file: comment.file, line: comment.line };
    if (syntax.forbidden)
        return [
            {
                ...at,
                rule: syntax.tool,
                message: `${syntax.tool} suppression is not allowed; fix the finding or configure an explicit ignore.`,
                help: FORBIDDEN_SUPPRESSION_HELP,
            },
        ];
    const kind = detectSuppressionKind(syntax, text, preceding);
    if (kind === undefined) return listReasonReferenceFindings(syntax.parseReason(text) ?? preceding, at);
    const message =
        kind === 'no-reason'
            ? `This ${syntax.tool} suppression has no reason of two or more words.`
            : SUPPRESSION_KIND_MESSAGES[kind];
    return [{ ...at, rule: `${syntax.tool}-${kind}`, message }];
}

async function checkSuppressions(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const filesByScope = Map.groupBy(
        planned.files.filter((file) => file.tags.includes(TEXT_TAG)),
        (file) => selectScopePath(file.path, session.scopes),
    );
    const found: CheckFinding[] = [];
    for (const scope of session.scopes) {
        const files = filesByScope.get(scope.path) ?? [];
        const syntaxes = listSuppressionSyntaxes(scope, files);
        for (const file of files) {
            const forms = syntaxes.filter((form) => form.selectedPaths.has(file.path));
            const source = readTrackedText(session.cache, file.path);
            const comments = await parseComments(file.path, source, file.tags, session);
            found.push(
                ...comments.flatMap((comment, index) => {
                    const preceding = findReasonAbove(comments[index - 1], comment);
                    return forms.flatMap((form) =>
                        validateSuppressionComment(form, { ...comment, file: file.path }, preceding),
                    );
                }),
            );
        }
    }
    const settingsBytes = readOptionalBytes(session.cache, SETTINGS_FILE, SETTINGS_FILE);
    const settings = settingsBytes === undefined ? '' : decodeCachedText(session.cache, settingsBytes, SETTINGS_FILE);
    const settingsReasons = settings
        .matchAll(SETTINGS_REASON)
        .flatMap((match) =>
            listReasonReferenceFindings(match.groups?.['reason'], {
                file: SETTINGS_FILE,
                line: getPosition(settings, match.index).line,
            }),
        )
        .toArray();
    return [...found, ...settingsReasons];
}

export const GSPOT_SUPPRESSIONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'gspot/suppressions': { check: checkSuppressions },
};
