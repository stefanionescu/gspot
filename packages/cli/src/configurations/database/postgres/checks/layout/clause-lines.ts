import type { TextRange } from '#cli/types/system.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { readLineIndent } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import type { LayoutEdit, LayoutFormat, StatementClauses } from '#cli/types/configurations/database.ts';

import {
    joinSqlText,
    coverNestedText,
    collapseOutsideBrackets,
} from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';
import {
    GRANT_ON,
    TOP_COMMA,
    CLAUSE_WORD,
    GRANTEE_START,
    STATEMENT_CLAUSES,
    GRANT_TARGET_MESSAGE,
    GRANT_LAYOUT_MESSAGES,
    STATEMENT_LAYOUT_RULES,
} from '#cli/config/configurations/postgres/layout.ts';

// A grant on several objects, split at its object list: the text through ON and the kind, the targets, and the rest.
type SplitGrant = { head: string; targets: string[]; tail: string };

/**
List the offsets where the clauses of a statement start after its first line: each top word that starts a clause,
unless its group is the group of the clause before it.
*/
function listClauseStarts(top: string, starters: StatementClauses['starters']): number[] {
    const starts: number[] = [];
    let group: string | undefined;
    for (const { index, 0: word } of top.matchAll(CLAUSE_WORD)) {
        const next = starters[word.toUpperCase()];
        if (next !== undefined && next !== group) starts.push(index);
        group = next ?? group;
    }
    return starts;
}

/**
Write a statement with a line at each start, at the indent of the statement. Each line keeps one space between its
words, and the lines inside its brackets move by the change in the indent of the line where they open.
*/
function writeClauseLines(text: string, statement: SqlStatement, starts: readonly number[]): string {
    const source = text.slice(statement.start, statement.end);
    const indent = readLineIndent(text, statement.start);
    const bounds = [0, ...starts, source.length];
    return bounds
        .slice(0, -1)
        .map((start, index) => {
            const from = readLineIndent(text, statement.start + start);
            return collapseOutsideBrackets(source.slice(start, bounds[index + 1]).trim())
                .split('\n')
                .map((line, lineIndex) =>
                    lineIndex > 0 && line.startsWith(from) ? `${indent}${line.slice(from.length)}` : line,
                )
                .join('\n');
        })
        .join(`\n${indent}`);
}

/**
List where the lines of a long grant start: at each privilege after the first, and at ON.
*/
function listGrantStarts(top: string): number[] {
    const on = top.search(GRANT_ON);
    if (on === -1) return [];
    const privileges = top.slice(0, on).matchAll(TOP_COMMA);
    return [...privileges.map(({ index, 0: comma }) => index + comma.length), on];
}

/**
Lay out a grant on one line when it fits the print width, and otherwise with each privilege on its own line and ON with
the roles on the last line. The width counts the text before the grant on its first line, and the semicolon and the text
after the grant, such as a comment, on its last line.
*/
function layOutGrant(text: string, statement: SqlStatement, format: LayoutFormat): LayoutEdit[] {
    const source = text.slice(statement.start, statement.end);
    const lineStart = text.lastIndexOf('\n', statement.start - 1) + 1;
    const lineEnd = text.indexOf('\n', statement.end);
    const rest = text.slice(statement.end, lineEnd === -1 ? text.length : lineEnd).trimEnd();
    const isJoined = statement.start - lineStart + joinSqlText(source).length + rest.length <= format.width;
    const form = writeClauseLines(text, statement, isJoined ? [] : listGrantStarts(coverNestedText(source)));
    if (form === source) return [];
    const message = isJoined ? GRANT_LAYOUT_MESSAGES.joined : GRANT_LAYOUT_MESSAGES.broken;
    return [
        {
            rule: STATEMENT_LAYOUT_RULES.grantLayout,
            message,
            range: { start: statement.start, end: statement.end },
            form,
        },
    ];
}

/**
Find the objects of a grant: the top text between ON and TO, or FROM for a revoke.
*/
function findTargetList(top: string): TextRange | undefined {
    const on = top.search(GRANT_ON);
    const grantees = on === -1 ? -1 : top.slice(on).search(GRANTEE_START);
    return grantees === -1 ? undefined : { start: on + 'ON'.length, end: on + grantees };
}

function listTargetRanges(top: string, list: TextRange): TextRange[] {
    const ranges: TextRange[] = [];
    let start = list.start;
    for (const { index, 0: comma } of top.slice(list.start, list.end).matchAll(TOP_COMMA)) {
        ranges.push({ start, end: list.start + index });
        start = list.start + index + comma.length;
    }
    return [...ranges, { start, end: list.end }];
}

/**
Read the targets of a grant from its object list, and the kind of object, such as TABLE or FUNCTION, that the first
target writes before its name. The covered text finds the last space of the first target outside its brackets.
*/
function readGrantTargets(source: string, top: string, list: TextRange): { kind: string; targets: string[] } {
    const [first = list, ...others] = listTargetRanges(top, list);
    const head = top.slice(first.start, first.end).trimEnd();
    const nameStart = first.start + Math.max(head.lastIndexOf(' '), head.lastIndexOf('\n'), head.lastIndexOf('\t')) + 1;
    return {
        kind: source.slice(first.start, nameStart).trim(),
        targets: [first, ...others].map(({ start, end }, index) =>
            source.slice(index === 0 ? Math.max(start, nameStart) : start, end).trim(),
        ),
    };
}

/**
Read the grant of a statement on several objects: the text through its ON, the targets with the kind that the first one
names, and the text from TO or FROM on.
*/
function readSplitGrant(source: string, statement: SqlStatement): SplitGrant | undefined {
    const count = statement.kind === 'GrantStmt' ? (statement.fields.objects?.length ?? 0) : 0;
    const top = coverNestedText(source);
    const list = count > 1 ? findTargetList(top) : undefined;
    if (list === undefined) return undefined;
    const { kind, targets } = readGrantTargets(source, top, list);
    const on = source.slice(0, list.start);
    const head = kind === '' ? `${on} ` : `${on} ${kind} `;
    return targets.length === count ? { head, targets, tail: source.slice(list.end) } : undefined;
}

/**
Split a grant on several objects into one grant for each object, with the same privileges and roles. The kind of the
objects, such as TABLE or FUNCTION, goes into each grant.
*/
export function splitGrantTargets(text: string, statement: SqlStatement): LayoutEdit[] {
    const grant = readSplitGrant(text.slice(statement.start, statement.end), statement);
    if (grant === undefined) return [];
    const indent = readLineIndent(text, statement.start);
    const form = grant.targets.map((target) => `${grant.head}${target} ${grant.tail}`).join(`;\n${indent}`);
    return [
        {
            rule: STATEMENT_LAYOUT_RULES.grantTarget,
            message: GRANT_TARGET_MESSAGE,
            range: { start: statement.start, end: statement.end },
            form,
        },
    ];
}

/**
List the edits that put the clauses of a trigger, a policy, or a grant on their lines.
*/
export function listClauseEdits(text: string, statement: SqlStatement, format: LayoutFormat): LayoutEdit[] {
    if (statement.kind === 'GrantStmt') return layOutGrant(text, statement, format);
    const clauses = STATEMENT_CLAUSES[statement.kind];
    if (clauses === undefined) return [];
    const source = text.slice(statement.start, statement.end);
    const form = writeClauseLines(text, statement, listClauseStarts(coverNestedText(source), clauses.starters));
    return form === source
        ? []
        : [
              {
                  rule: clauses.rule,
                  message: clauses.message,
                  range: { start: statement.start, end: statement.end },
                  form,
              },
          ];
}
