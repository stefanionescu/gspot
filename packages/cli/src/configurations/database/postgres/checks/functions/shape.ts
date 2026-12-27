import type { Session } from '#cli/types/tools.ts';
import { walkStatements } from '#cli/parsers/code/plpgsql.ts';
import type { PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { listSqlTokens, listNodeFields } from '#cli/parsers/code/sql.ts';
import { getPosition, replaceRanges } from '#cli/system/text/positions.ts';
import { NOT_LINE_BREAK, REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import { SQL_UNUSED_INPUT, SQL_UNUSED_PREFIX } from '#cli/config/configurations/shared.ts';
import type { PlpgsqlCatch, PlpgsqlVariable, PlpgsqlStatement } from '#cli/types/parsers.ts';
import { readFunctionBodies } from '#cli/configurations/database/postgres/checks/functions/bodies.ts';
import type { FunctionBody, ShapeContext, MigrationCheck } from '#cli/types/configurations/postgres.ts';

import {
    LITERAL_PATTERNS,
    OTHERS_CONDITION,
    COMPILED_LANGUAGES,
    CAUGHT_ERROR_WORDS,
    LOST_ERROR_MESSAGE,
    QUOTED_BODY_MESSAGE,
    FUNCTION_FINGERPRINT,
    FUNCTION_SHAPE_RULES,
    STRING_LITERAL_START,
    RAISE_EXCEPTION_LEVEL,
    FUNCTION_SHAPE_EXPLANATIONS,
} from '#cli/config/configurations/postgres/functions.ts';

/**
Blank the string literals and comments of an expression, so that a name inside them reads nothing.
*/
function maskLiterals(text: string): string {
    const ranges = listSqlTokens(text)
        .filter(
            ({ start, kind }) =>
                kind === 'line-comment' ||
                kind === 'block-comment' ||
                (kind === 'other' && STRING_LITERAL_START.test(text.slice(start, start + "E'".length))),
        )
        .toArray();
    const blank = text.replaceAll(NOT_LINE_BREAK, (character) => ' '.repeat(character.length));
    return replaceRanges(text, blank, ranges);
}

function countReads(texts: readonly string[], name: string): number {
    const escaped = name.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
    const pattern = new RegExp(String.raw`(?<![\w$])${escaped}(?![\w$])`, 'giu');
    return texts.reduce((count, text) => count + text.matchAll(pattern).toArray().length, 0);
}

function* walkBlocks(statements: readonly PlpgsqlStatement[]): Generator<readonly PlpgsqlStatement[]> {
    yield statements;
    for (const { blocks, catches } of statements) {
        for (const block of blocks) yield* walkBlocks(block);
        for (const caught of catches) yield* walkBlocks(caught.statements);
    }
}

function listAssignmentFindings(
    context: ShapeContext,
    statement: PlpgsqlStatement,
    next: PlpgsqlStatement | undefined,
): CheckFinding[] {
    const [target] = statement.targets;
    if (statement.kind !== 'assign' || target === undefined || next?.kind !== 'return') return [];
    const returned = next.expressions.join('').trim().toLowerCase();
    const isLocal = context.parsed.variables.some(({ name }) => name.toLowerCase() === returned);
    if (returned !== target.toLowerCase() || !isLocal || countReads(context.texts, target) !== 1) return [];
    const message = `Return the expression directly instead of assigning it to ${target} first.`;
    return [
        {
            file: context.entry.migration.path,
            line: context.entry.firstLine + statement.line - 1,
            rule: FUNCTION_SHAPE_RULES.immediateReturn,
            message,
        },
    ];
}

function listImmediateReturnFindings(context: ShapeContext): CheckFinding[] {
    return walkBlocks(context.parsed.body)
        .flatMap((block) =>
            block.flatMap((statement, index) => listAssignmentFindings(context, statement, block[index + 1])),
        )
        .toArray();
}

function listCopiedParameterFindings(
    context: ShapeContext,
    variable: PlpgsqlVariable,
    writes: readonly PlpgsqlStatement[],
): CheckFinding[] {
    const start = variable.initial?.trim().toLowerCase();
    const copied = context.entry.inputs.find((input) => input !== '' && input.toLowerCase() === start);
    if (copied === undefined || writes.length > 0) return [];
    const message = `${variable.name} copies ${copied} and never changes. Use ${copied} directly.`;
    return [
        {
            file: context.entry.migration.path,
            line: context.entry.firstLine + variable.line - 1,
            rule: FUNCTION_SHAPE_RULES.copiedParameter,
            message,
        },
    ];
}

function listLiteralVariableFindings(
    context: ShapeContext,
    variable: PlpgsqlVariable,
    writes: readonly PlpgsqlStatement[],
    reads: number,
): CheckFinding[] {
    const { name, line, initial, constant } = variable;
    const values = [initial, ...writes.map(({ expressions }) => expressions.join(''))].filter(
        (value): value is string => value !== undefined,
    );
    // A cast such as `'pending'::text` keeps the value a literal.
    const literal = values[0]?.split('::', 1)[0]?.trim() ?? '';
    const isLiteral = LITERAL_PATTERNS.some((pattern) => pattern.test(literal));
    if (constant || reads !== 1 || values.length !== 1 || !isLiteral) return [];
    const message = `${name} holds one literal that one place reads. Inline the literal, or declare ${name} CONSTANT.`;
    return [
        {
            file: context.entry.migration.path,
            line: context.entry.firstLine + line - 1,
            rule: FUNCTION_SHAPE_RULES.literalVariable,
            message,
        },
    ];
}

function listVariableUseFindings(
    context: ShapeContext,
    variable: PlpgsqlVariable,
    writes: readonly PlpgsqlStatement[],
): CheckFinding[] {
    const reads = countReads(context.texts, variable.name);
    if (reads === 0) {
        const message = `${variable.name} is never read. Use it or delete it.`;
        return [
            {
                file: context.entry.migration.path,
                line: context.entry.firstLine + variable.line - 1,
                rule: FUNCTION_SHAPE_RULES.unusedVariable,
                message,
            },
        ];
    }
    const copied = listCopiedParameterFindings(context, variable, writes);
    return copied.length > 0 ? copied : listLiteralVariableFindings(context, variable, writes, reads);
}

function listVariableFindings(context: ShapeContext): CheckFinding[] {
    const statements = walkStatements(context.parsed.body).toArray();
    return context.parsed.variables.flatMap((variable) => {
        const target = variable.name.toLowerCase();
        const writes = statements.filter(({ targets }) => targets.some((written) => written.toLowerCase() === target));
        return listVariableUseFindings(context, variable, writes);
    });
}

function listUnusedParameterFindings(context: ShapeContext): CheckFinding[] {
    const { entry } = context;
    return entry.inputs.flatMap((input, index) => {
        if (input === '' || SQL_UNUSED_INPUT.test(input)) return [];
        const position = `$${String(index + 1)}`;
        if (countReads(context.texts, input) + countReads(context.texts, position) > 0) return [];
        const renamed = `${SQL_UNUSED_PREFIX}${input}`;
        const message = `${input} is never read. Use it, delete it, or rename it ${renamed} when callers must still pass it.`;
        return [
            {
                file: entry.migration.path,
                ...getPosition(entry.migration.text, entry.statement.start),
                rule: FUNCTION_SHAPE_RULES.unusedParameter,
                message,
            },
        ];
    });
}

function isErrorKept(caught: PlpgsqlCatch): boolean {
    return walkStatements(caught.statements).some(
        ({ raiseLevel, stacked, expressions }) =>
            raiseLevel === RAISE_EXCEPTION_LEVEL ||
            stacked ||
            expressions.some((text) => CAUGHT_ERROR_WORDS.test(maskLiterals(text))),
    );
}

function listLostErrorFindings(context: ShapeContext): CheckFinding[] {
    return walkStatements(context.parsed.body)
        .flatMap((statement) =>
            statement.catches
                .filter(({ conditions }) =>
                    conditions.some((condition) => condition.toLowerCase() === OTHERS_CONDITION),
                )
                .filter((caught) => !isErrorKept(caught))
                .map((caught) => ({
                    file: context.entry.migration.path,
                    line: context.entry.firstLine + (caught.line === 0 ? statement.line : caught.line) - 1,
                    rule: FUNCTION_SHAPE_RULES.lostError,
                    message: LOST_ERROR_MESSAGE,
                })),
        )
        .toArray();
}

/**
Report a function whose AS clause holds its body between single quotes. The function checks and SQLFluff skip
the code in a single-quoted string.
*/
function listQuotedBodyFindings({ migration, statement, language = '', body }: FunctionBody): CheckFinding[] {
    const hasSource = listNodeFields(statement.fields.options, 'DefElem').some(({ defname }) => defname === 'as');
    if (body !== undefined || !hasSource || COMPILED_LANGUAGES.has(language)) return [];
    return [
        {
            file: migration.path,
            ...getPosition(migration.text, statement.start),
            rule: FUNCTION_SHAPE_RULES.quotedBody,
            message: QUOTED_BODY_MESSAGE,
        },
    ];
}

function listShapeFindings(entry: FunctionBody): CheckFinding[] {
    const { plpgsql: parsed } = entry;
    // Only a body between dollar quotes is parsed, so a quoted body never reaches the PL/pgSQL rules.
    if (parsed === undefined) return listQuotedBodyFindings(entry);
    const texts = [
        ...walkStatements(parsed.body).flatMap(({ expressions }) => expressions),
        ...parsed.variables.flatMap(({ initial }) => (initial === undefined ? [] : [initial])),
    ].map((text) => maskLiterals(text));
    const context = { entry, parsed, texts };
    return [
        ...listImmediateReturnFindings(context),
        ...listVariableFindings(context),
        ...listUnusedParameterFindings(context),
        ...listLostErrorFindings(context),
    ];
}

async function checkFunctionShape(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const functions = await readFunctionBodies(session, planned, { includeFrozen: false });
    return functions.flatMap((entry) =>
        listShapeFindings(entry).map((finding) => ({
            ...finding,
            fingerprint: entry.key,
            message: `${entry.key}: ${finding.message}`,
        })),
    );
}

export const POSTGRES_FUNCTION_SHAPE_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/function-shape': {
        check: checkFunctionShape,
        explanations: FUNCTION_SHAPE_EXPLANATIONS,
        fingerprint: FUNCTION_FINGERPRINT,
    },
};
