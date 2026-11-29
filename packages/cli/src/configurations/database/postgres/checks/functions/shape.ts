import type { Session } from '#cli/types/tools.ts';
import { escapeRegExp } from '#cli/system/patterns.ts';
import { walkStatements } from '#cli/parsers/code/plpgsql.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { listSqlTokens, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { FunctionBody } from '#cli/types/configurations/database.ts';
import { blankText, getPosition, replaceRanges } from '#cli/system/text/positions.ts';
import { FUNCTION_SHAPE_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';
import { readFunctionBodies } from '#cli/configurations/database/postgres/checks/functions/bodies.ts';
import type { PlpgsqlCatch, PlpgsqlFunction, PlpgsqlVariable, PlpgsqlStatement } from '#cli/types/parsers.ts';

import {
    LITERAL_PATTERNS,
    OTHERS_CONDITION,
    COMPILED_LANGUAGES,
    CAUGHT_ERROR_WORDS,
    LOST_ERROR_MESSAGE,
    QUOTED_BODY_MESSAGE,
    FUNCTION_SHAPE_RULES,
    STRING_LITERAL_START,
    RAISE_EXCEPTION_LEVEL,
    UNUSED_PARAMETER_PREFIX,
} from '#cli/config/configurations/postgres/functions.ts';

type ShapeContext = { entry: FunctionBody; parsed: PlpgsqlFunction; texts: string[] };

/**
Blank the string literals and comments of an expression, so that a name inside them reads nothing.
*/
function blankLiterals(text: string): string {
    const ranges = listSqlTokens(text)
        .filter(
            ({ start, kind }) =>
                kind === 'line-comment' ||
                kind === 'block-comment' ||
                (kind === 'other' && STRING_LITERAL_START.test(text.slice(start, start + "E'".length))),
        )
        .toArray();
    return replaceRanges(text, blankText(text), ranges);
}

function countReads(texts: readonly string[], name: string): number {
    const pattern = new RegExp(String.raw`(?<![\w$])${escapeRegExp(name)}(?![\w$])`, 'giu');
    return texts.reduce((count, text) => count + text.matchAll(pattern).toArray().length, 0);
}

function* walkBlocks(statements: readonly PlpgsqlStatement[]): Generator<readonly PlpgsqlStatement[]> {
    yield statements;
    for (const { blocks, catches } of statements) {
        for (const block of blocks) yield* walkBlocks(block);
        for (const caught of catches) yield* walkBlocks(caught.statements);
    }
}

function buildFinding(context: ShapeContext, line: number, rule: string, message: string): CheckFinding {
    return { file: context.entry.migration.path, line: context.entry.firstLine + line - 1, rule, message };
}

function findImmediateReturn(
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
    return [buildFinding(context, statement.line, FUNCTION_SHAPE_RULES.immediateReturn, message)];
}

function listImmediateReturns(context: ShapeContext): CheckFinding[] {
    return walkBlocks(context.parsed.body)
        .flatMap((block) =>
            block.flatMap((statement, index) => findImmediateReturn(context, statement, block[index + 1])),
        )
        .toArray();
}

function findCopiedParameter(
    context: ShapeContext,
    variable: PlpgsqlVariable,
    writes: readonly PlpgsqlStatement[],
): CheckFinding[] {
    const start = variable.initial?.trim().toLowerCase();
    const copied = context.entry.inputs.find((input) => input !== '' && input.toLowerCase() === start);
    if (copied === undefined || writes.length > 0) return [];
    const message = `${variable.name} copies ${copied} and never changes. Use ${copied} directly.`;
    return [buildFinding(context, variable.line, FUNCTION_SHAPE_RULES.copiedParameter, message)];
}

function findLiteralVariable(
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
    return [buildFinding(context, line, FUNCTION_SHAPE_RULES.literalVariable, message)];
}

function findVariableIssue(
    context: ShapeContext,
    variable: PlpgsqlVariable,
    writes: readonly PlpgsqlStatement[],
): CheckFinding[] {
    const reads = countReads(context.texts, variable.name);
    if (reads === 0) {
        const message = `${variable.name} is never read. Use it or delete it.`;
        return [buildFinding(context, variable.line, FUNCTION_SHAPE_RULES.unusedVariable, message)];
    }
    const copied = findCopiedParameter(context, variable, writes);
    return copied.length > 0 ? copied : findLiteralVariable(context, variable, writes, reads);
}

function listVariableIssues(context: ShapeContext): CheckFinding[] {
    const statements = walkStatements(context.parsed.body).toArray();
    return context.parsed.variables.flatMap((variable) => {
        const target = variable.name.toLowerCase();
        const writes = statements.filter(({ targets }) => targets.some((written) => written.toLowerCase() === target));
        return findVariableIssue(context, variable, writes);
    });
}

function listUnusedParameters(context: ShapeContext): CheckFinding[] {
    const { entry } = context;
    return entry.inputs.flatMap((input, index) => {
        if (input === '' || input.startsWith(UNUSED_PARAMETER_PREFIX)) return [];
        const position = `$${String(index + 1)}`;
        if (countReads(context.texts, input) + countReads(context.texts, position) > 0) return [];
        const renamed = `${UNUSED_PARAMETER_PREFIX}${input}`;
        return [
            {
                file: entry.migration.path,
                ...getPosition(entry.migration.text, entry.statement.start),
                rule: FUNCTION_SHAPE_RULES.unusedParameter,
                message: `${input} is never read. Use it, delete it, or rename it ${renamed} when callers must still pass it.`,
            },
        ];
    });
}

function keepsError(caught: PlpgsqlCatch): boolean {
    return walkStatements(caught.statements).some(
        ({ raiseLevel, stacked, expressions }) =>
            raiseLevel === RAISE_EXCEPTION_LEVEL ||
            stacked ||
            expressions.some((text) => CAUGHT_ERROR_WORDS.test(blankLiterals(text))),
    );
}

function listLostErrors(context: ShapeContext): CheckFinding[] {
    return walkStatements(context.parsed.body)
        .flatMap((statement) =>
            statement.catches
                .filter(({ conditions }) =>
                    conditions.some((condition) => condition.toLowerCase() === OTHERS_CONDITION),
                )
                .filter((caught) => !keepsError(caught))
                .map((caught) =>
                    buildFinding(
                        context,
                        caught.line === 0 ? statement.line : caught.line,
                        FUNCTION_SHAPE_RULES.lostError,
                        LOST_ERROR_MESSAGE,
                    ),
                ),
        )
        .toArray();
}

/**
Report a function whose AS clause holds its body between single quotes. findFunctionBody finds a body only between
dollar quotes, so neither the function checks nor SQLFluff read any other.
*/
function findQuotedBody({ migration, statement, language = '', body }: FunctionBody): CheckFinding[] {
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

async function checkFunctionShape(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const functions = await readFunctionBodies(session, planned, { frozen: false });
    return functions.flatMap((entry) => {
        const { plpgsql: parsed } = entry;
        // Only a body between dollar quotes is parsed, so a quoted body never reaches the PL/pgSQL rules.
        if (parsed === undefined) return findQuotedBody(entry);
        const texts = [
            ...walkStatements(parsed.body).flatMap(({ expressions }) => expressions),
            ...parsed.variables.flatMap(({ initial }) => (initial === undefined ? [] : [initial])),
        ].map((text) => blankLiterals(text));
        const context = { entry, parsed, texts };
        return [
            ...listImmediateReturns(context),
            ...listVariableIssues(context),
            ...listUnusedParameters(context),
            ...listLostErrors(context),
        ];
    });
}

export const POSTGRES_FUNCTION_SHAPE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/function-shape': { check: checkFunctionShape, explanations: FUNCTION_SHAPE_EXPLANATIONS },
};
