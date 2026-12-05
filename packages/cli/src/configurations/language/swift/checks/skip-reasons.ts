import type { Node } from 'web-tree-sitter';
import { LINE_BREAK } from '#cli/config/system.ts';
import type { Session } from '#cli/types/tools.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { visitParsedSources } from '#cli/parsers/code/grammars.ts';
import { listSwiftCallArguments } from '#cli/parsers/code/swift.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';

import {
    XCTEST_PREFIX,
    DISABLED_TEST_RULE,
    REASON_GROUP_INDEX,
    REASON_COMMENT_LINE,
    SKIP_REASON_ARGUMENT,
    SWIFT_STRING_LITERAL,
    DISABLED_TEST_MESSAGE,
} from '#cli/config/configurations/swift.ts';

function hasReason(reason: Node | undefined): boolean {
    if (reason === undefined || reason.text === 'nil') return false;
    if (!reason.type.endsWith('string_literal')) return true;
    const literal = SWIFT_STRING_LITERAL.exec(reason.text);
    if (literal === null) return true;
    const whitespace = new RegExp(`\\\\${literal[1] ?? ''}[nrt0]`, 'gu');
    return (literal[REASON_GROUP_INDEX] ?? '').replaceAll(whitespace, ' ').trim() !== '';
}

function findSkipReason(call: Node, position: number): Node | undefined {
    const positional = listSwiftCallArguments(call).filter(
        (node) => node.type === 'value_argument' && node.childForFieldName('name') === null,
    );
    return positional[position]?.childForFieldName('value') ?? undefined;
}

function listUnexplainedSkips(syntaxRoot: Node, lines: string[]): Node[] {
    const calls = syntaxRoot.descendantsOfType('call_expression').filter((call) => {
        const name = call.firstNamedChild?.text.replace(XCTEST_PREFIX, '') ?? '';
        const position = SKIP_REASON_ARGUMENT.get(name);
        return position !== undefined && !hasReason(findSkipReason(call, position));
    });
    const attributes = syntaxRoot.descendantsOfType('attribute').filter((attribute) => {
        if (
            attribute.firstNamedChild?.text !== 'available' ||
            attribute.namedChildren.every((node) => !(node.type === 'simple_identifier' && node.text === 'unavailable'))
        )
            return false;
        const reasonArgument =
            attribute.namedChildren.find((node) => node.text === 'message')?.nextNamedSibling ?? undefined;
        return !hasReason(reasonArgument) && !REASON_COMMENT_LINE.test(lines[attribute.startPosition.row - 1] ?? '');
    });
    return [...calls, ...attributes];
}

async function checkSkipReasons(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const files = planned.files.map((file) => ({ path: file.path, grammar: 'swift' as const }));
    const findings: CheckFinding[] = [];
    await visitParsedSources({ cache: session.cache, resources: session.resources, files }, (source) => {
        const skipped = listUnexplainedSkips(source.rootNode, source.text.split(LINE_BREAK));
        for (const node of skipped)
            findings.push({
                file: source.path,
                line: node.startPosition.row + 1,
                column: node.startPosition.column + 1,
                rule: DISABLED_TEST_RULE,
                message: DISABLED_TEST_MESSAGE,
            });
    });
    return findings;
}

export const SWIFT_SKIP_REASONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'swift/skip-reasons': { check: checkSkipReasons },
};
