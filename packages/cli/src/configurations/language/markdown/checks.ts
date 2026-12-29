import { parseAllDocuments } from 'yaml';
import type { Session } from '#cli/types/tools.ts';
import { parseSource } from '#cli/parsers/code/grammars.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { parse as parseToml } from '@decimalturn/toml-patch';
import { FENCE_GRAMMARS } from '#cli/config/parsers/code.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import type { ParseCache } from '#cli/types/parsers/code.ts';
import { JSONC_OPTIONS } from '#cli/config/parsers/formats.ts';
import type { CodeFence } from '#cli/types/parsers/formats.ts';
import { listCodeFences } from '#cli/parsers/formats/markdown.ts';
import { SYNTAX_RULE } from '#cli/config/configurations/shared.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { parse, type ParseError, type ParseOptions, printParseErrorCode } from 'jsonc-parser/lib/esm/main.js';

import type {
    FenceParser,
    FenceSyntaxError,
    FormatFenceParser,
    GrammarFenceParser,
} from '#cli/types/configurations/language.ts';
import {
    ELLIPSIS_LINE,
    EXCERPT_FORMS,
    FENCE_PARSERS,
    EMPTY_ARGUMENTS,
    ANGLE_PLACEHOLDER,
    PLACEHOLDER_VALUE,
    ELLIPSIS_ARGUMENTS,
    JSON_FENCE_OPTIONS,
    CAMEL_CASE_BOUNDARY,
    SYNTAX_ERROR_MESSAGE,
} from '#cli/config/configurations/markdown.ts';

function findJsonSyntaxError(body: string, options: ParseOptions): FenceSyntaxError | undefined {
    const errors: ParseError[] = [];
    parse(body, errors, options);
    const error = errors[0];
    if (error === undefined) return undefined;
    const message = printParseErrorCode(error.error)
        .replaceAll(CAMEL_CASE_BOUNDARY, (_pair, first: string, next: string) => `${first} ${next}`)
        .toLowerCase();
    return { line: getPosition(body, error.offset).line, message: `JSON syntax error: ${message}.` };
}

function findTomlSyntaxError(body: string): FenceSyntaxError | undefined {
    try {
        parseToml(body);
        return undefined;
    } catch (error) {
        if (!(error instanceof Error) || !('line' in error) || typeof error.line !== 'number') throw error;
        return { line: error.line, message: error.message.split('\n', 1).join('') };
    }
}

function findYamlSyntaxError(body: string): FenceSyntaxError | undefined {
    const error = parseAllDocuments(body).flatMap((document) => document.errors)[0];
    return error === undefined
        ? undefined
        : { line: getPosition(body, error.pos[0]).line, message: error.message.split('\n', 1).join('') };
}

async function findTreeSyntaxError(
    grammar: GrammarFenceParser,
    body: string,
    cache: ParseCache,
): Promise<FenceSyntaxError | undefined> {
    using tree = await parseSource(grammar, body, cache);
    if (!tree.rootNode.hasError) return undefined;
    const forms = EXCERPT_FORMS[grammar];
    for (const [prefix, suffix] of forms) {
        using excerpt = await parseSource(grammar, `${prefix}${body}${suffix}`, cache);
        if (!excerpt.rootNode.hasError) return undefined;
    }
    const error = tree.rootNode.descendantsOfType('ERROR')[0] ?? tree.rootNode;
    return { line: error.startPosition.row + 1, message: SYNTAX_ERROR_MESSAGE };
}

const FORMAT_FENCE_VALIDATORS: Record<FormatFenceParser, (body: string) => FenceSyntaxError | undefined> = {
    json: (body) => findJsonSyntaxError(body, JSON_FENCE_OPTIONS),
    jsonc: (body) => findJsonSyntaxError(body, JSONC_OPTIONS),
    toml: findTomlSyntaxError,
    yaml: findYamlSyntaxError,
};

async function findFenceSyntaxError(
    fence: CodeFence,
    parser: FenceParser,
    cache: ParseCache,
): Promise<FenceSyntaxError | undefined> {
    let body = fence.body.replaceAll(ELLIPSIS_ARGUMENTS, () => EMPTY_ARGUMENTS);
    if (parser === 'bash') body = body.replaceAll(ANGLE_PLACEHOLDER, () => PLACEHOLDER_VALUE);
    const error = (FENCE_GRAMMARS as readonly string[]).includes(parser)
        ? await findTreeSyntaxError(parser as GrammarFenceParser, body, cache)
        : FORMAT_FENCE_VALIDATORS[parser as keyof typeof FORMAT_FENCE_VALIDATORS](body);
    return error === undefined ? undefined : { ...error, line: fence.startLine + error.line };
}

async function validateCodeFences(text: string, cache: ParseCache): Promise<FenceSyntaxError[]> {
    const errors: FenceSyntaxError[] = [];
    for (const fence of listCodeFences(text)) {
        const parser = FENCE_PARSERS.get(fence.language.toLowerCase());
        const isElided = fence.body.split('\n').some((line) => ELLIPSIS_LINE.test(line));
        if (isElided || parser === undefined || fence.body.trim() === '') continue;
        const error = await findFenceSyntaxError(fence, parser, cache);
        if (error !== undefined) errors.push(error);
    }
    return errors;
}

async function checkFences(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const findings: CheckFinding[] = [];
    for (const file of planned.files) {
        const text = readTrackedText(session.cache, file.path);
        const errors = await validateCodeFences(text, session);
        findings.push(
            ...errors.map((error) => ({
                file: file.path,
                line: error.line,
                rule: SYNTAX_RULE,
                message: `Fix this code example: ${error.message}`,
            })),
        );
    }
    return findings;
}

export const MARKDOWN_CHECKS: Readonly<Record<string, CheckCode>> = {
    'markdown/fences': { check: checkFences },
};
