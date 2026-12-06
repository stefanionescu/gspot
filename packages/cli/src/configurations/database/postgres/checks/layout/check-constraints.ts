import type { SqlStatement } from '#cli/types/parsers.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { listSqlTokens, findClosingBracket } from '#cli/parsers/code/sql.ts';
import type { LayoutFormat, CheckConstraint } from '#cli/types/configurations/postgres.ts';
import { MASK_FILLER, COMMENT_TOKENS } from '#cli/config/configurations/postgres/layout.ts';
import { joinSqlText, maskNestedText } from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';

import {
    CHECK_OPEN,
    CASE_DEPTHS,
    CONDITION_WORD,
    CHECK_STATEMENTS,
    CHECK_LAYOUT_MESSAGES,
    STATEMENT_LAYOUT_RULES,
} from '#cli/config/configurations/postgres/statement-layout.ts';

/**
List where the conditions of a CHECK start: at its top AND and OR words, each of which starts the condition after it.
The AND of a BETWEEN joins no condition, and neither does a word inside a CASE, which may hold another CASE.
*/
function splitConditions(condition: string): number[] {
    const starts = [0];
    let isBetween = false;
    let cases = 0;
    for (const { index, 0: word } of maskNestedText(condition).matchAll(CONDITION_WORD)) {
        const upper = word.toUpperCase();
        cases += CASE_DEPTHS[upper] ?? 0;
        // The words of a CASE keep isBetween, so a CASE between BETWEEN and its AND leaves the AND to the BETWEEN.
        if (cases > 0 || upper === 'END') continue;
        if (upper !== 'BETWEEN' && !(upper === 'AND' && isBetween)) starts.push(index);
        isBetween = upper === 'BETWEEN';
    }
    return starts;
}

/**
List the edits that put a CHECK on one line when that line fits the print width. Otherwise its bracket ends the line,
each condition starts a line one step deeper, and the closing bracket returns to the indent of the line where the CHECK
opens. A condition stands on one line when that line fits, and keeps its own lines otherwise, as SQLFluff breaks a line
past the width.
*/
function listConstraintEdits(text: string, constraint: CheckConstraint, format: LayoutFormat): LayoutEdit[] {
    const { start, open, close } = constraint;
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = text.indexOf('\n', close);
    const keyword = `${text.slice(start, open).trimEnd()} (`;
    const written = text.slice(open + 1, close);
    const joined = `${keyword}${joinSqlText(written)})`;
    const rest = text.slice(close + 1, lineEnd === -1 ? text.length : lineEnd).trimEnd();
    const isJoined = start - lineStart + joined.length + rest.length <= format.width;
    const lineBeforeCheck = text.slice(lineStart, start);
    const indent = lineBeforeCheck.slice(0, lineBeforeCheck.length - lineBeforeCheck.trimStart().length);
    const deeper = `${indent}${format.unit}`;
    const starts = splitConditions(written);
    const lines = starts.map((at, index) => {
        const line = written.slice(at, starts[index + 1]).trim();
        const flat = joinSqlText(line);
        const lineStart = open + 1 + at + (written.slice(at).length - written.slice(at).trimStart().length);
        // The lines after the first move with it, so the text inside the brackets of the condition keeps its shape.
        const lineBeforeCondition = text.slice(text.lastIndexOf('\n', lineStart - 1) + 1, lineStart);
        const from = lineBeforeCondition.slice(0, lineBeforeCondition.length - lineBeforeCondition.trimStart().length);
        const kept = line
            .split('\n')
            .map((conditionLine, lineIndex) =>
                lineIndex > 0 && conditionLine.startsWith(from)
                    ? `${deeper}${conditionLine.slice(from.length)}`
                    : conditionLine,
            )
            .join('\n');
        return `${deeper}${deeper.length + flat.length <= format.width ? flat : kept}`;
    });
    const form = isJoined ? joined : `${keyword}\n${lines.join('\n')}\n${indent})`;
    if (form === text.slice(start, close + 1)) return [];
    const message = isJoined ? CHECK_LAYOUT_MESSAGES.joined : CHECK_LAYOUT_MESSAGES.broken;
    return [{ rule: STATEMENT_LAYOUT_RULES.check, message, range: { start, end: close + 1 }, form }];
}

function listCheckConstraints(text: string, statement: SqlStatement): CheckConstraint[] {
    const source = text.slice(statement.start, statement.end);
    const masked = replaceRanges(source, MASK_FILLER.repeat(source.length), listSqlTokens(source).toArray());
    return masked
        .matchAll(CHECK_OPEN)
        .flatMap(({ index, 0: matched }) => {
            const open = index + matched.length - 1;
            const close = findClosingBracket(masked, open);
            if (close === -1) return [];
            const checkText = source.slice(index, close + 1);
            if (
                listSqlTokens(checkText).some(
                    ({ kind, start, end }) => COMMENT_TOKENS.has(kind) || checkText.slice(start, end).includes('\n'),
                )
            )
                return [];
            return [{ start: statement.start + index, open: statement.start + open, close: statement.start + close }];
        })
        .toArray();
}

/**
List the edits that lay out each CHECK of a table or a domain. A CHECK that holds a comment, or a string that spans
lines, keeps its layout.
*/
export function listCheckEdits(text: string, statement: SqlStatement, format: LayoutFormat): LayoutEdit[] {
    if (!CHECK_STATEMENTS.has(statement.kind)) return [];
    return listCheckConstraints(text, statement).flatMap((constraint) => listConstraintEdits(text, constraint, format));
}
