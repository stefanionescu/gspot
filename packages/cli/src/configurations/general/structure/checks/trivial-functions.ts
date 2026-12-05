import { basename } from 'node:path';
import type { Node } from 'web-tree-sitter';
import { getLimit } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { readText } from '#cli/system/files/reads.ts';
import { isDocstring } from '#cli/parsers/code/python.ts';
import { listCheckFiles } from '#cli/engine/plan/files.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { formatCount } from '#cli/system/text/messages.ts';
import type { ParsedLanguage } from '#cli/types/parsers.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import type { ParsedSource, TrivialFunction } from '#cli/types/configurations/structure.ts';
import { PYTHON_PACKAGE_FILE, BASH_SOURCE_COMMANDS } from '#cli/config/configurations/shared.ts';
import { visitQueriedSources } from '#cli/configurations/general/structure/checks/parsed-sources.ts';
import { TRIVIAL_FUNCTION_EXPLANATIONS } from '#cli/configurations/general/structure/explanations.ts';
import { listSingleCallExports } from '#cli/configurations/general/structure/checks/exported-functions.ts';

import {
    FUNCTION_LABEL,
    BARE_NAME_NODES,
    FORWARDING_NODES,
    TYPE_ALIAS_NODES,
    BASH_COMMAND_NODES,
    PYTHON_EXPORT_LIST,
    LANGUAGE_NAME_NODES,
    SWIFT_ACCESSOR_NODES,
    TRIVIAL_FILE_MESSAGE,
    TYPE_REFERENCE_NODES,
    DECORATED_PYTHON_NODE,
    SWIFT_ACCESSOR_OWNERS,
    SWIFT_FUNCTION_LABELS,
    COUNTED_FUNCTION_NODES,
    TRIVIAL_FUNCTION_RULES,
} from '#cli/config/configurations/structure.ts';

function extractFunctionBody(node: Node, language: ParsedLanguage): Node[] {
    const body = node.childForFieldName('body') ?? node;
    const siblings =
        language === 'swift'
            ? (body.namedChildren.find((child) => child.type === 'statements')?.namedChildren ?? [])
            : body.namedChildren;
    return siblings.filter(
        (child) => !child.type.includes('comment') && !(language === 'python' && isDocstring(child, siblings)),
    );
}

function isBashStatement(node: Node): boolean {
    if (BASH_COMMAND_NODES.has(node.type)) return true;
    return node.type === 'variable_assignment'
        ? !BASH_COMMAND_NODES.has(node.parent?.type ?? '')
        : node.type.endsWith('_statement') && node.type !== 'compound_statement';
}

const STATEMENT_COUNTS: Record<ParsedLanguage, (node: Node) => number> = {
    swift: (node) => (node.parent?.type === 'statements' ? 1 : 0),
    python: (node) => {
        const isClass = node.type === 'class_definition';
        const isStatement = node.type.endsWith('_statement') && node.type !== 'decorated_definition';
        return Number(isClass) + Number(isStatement);
    },
    bash: (node) => (isBashStatement(node) ? 1 : 0),
};

function isPythonAlias(node: Node): boolean {
    const assignment = node.namedChildren[0];
    if (
        node.type !== 'expression_statement' ||
        assignment?.type !== 'assignment' ||
        assignment.childForFieldName('type') !== null
    )
        return false;
    const value = assignment.childForFieldName('right');
    return (
        assignment.childForFieldName('left')?.text === PYTHON_EXPORT_LIST ||
        (value !== null && BARE_NAME_NODES.has(value.type))
    );
}

const LANGUAGE_FORWARDING: Record<ParsedLanguage, (node: Node) => boolean> = {
    python: isPythonAlias,
    swift: () => false,
    bash: (node) => node.type === 'command' && BASH_SOURCE_COMMANDS.has(node.childForFieldName('name')?.text ?? ''),
};

function isForwarding(node: Node, language: ParsedLanguage): boolean {
    if (FORWARDING_NODES.has(node.type) || node.type.startsWith('import')) return true;
    return TYPE_ALIAS_NODES.has(node.type)
        ? TYPE_REFERENCE_NODES.has((node.childForFieldName('value') ?? node.namedChildren.at(-1))?.type ?? '')
        : LANGUAGE_FORWARDING[language](node);
}

function countNodeStatements(node: Node, language: ParsedLanguage): number {
    if (!COUNTED_FUNCTION_NODES.has(node.type))
        return STATEMENT_COUNTS[language](node) + countExecutableStatements(node.namedChildren, language);
    return node.type === 'lambda'
        ? 1 + countExecutableStatements(node.namedChildren, language)
        : countExecutableStatements(extractFunctionBody(node, language), language);
}

function countExecutableStatements(nodes: Node[], language: ParsedLanguage): number {
    let count = 0;
    for (const node of nodes)
        if (!node.type.includes('comment') && !TYPE_ALIAS_NODES.has(node.type))
            count += countNodeStatements(node, language);
    return count;
}

function isTrivialFile(syntaxRoot: Node, language: ParsedLanguage): boolean {
    const siblings = syntaxRoot.namedChildren;
    const statements = siblings.filter(
        (node) => !node.type.includes('comment') && !(language === 'python' && isDocstring(node, siblings)),
    );
    return statements.length > 0 && statements.every((node) => isForwarding(node, language));
}

function formatAccessorName(node: Node, label: string): string {
    let declaration = node.parent;
    while (declaration !== null) {
        if (SWIFT_ACCESSOR_OWNERS.has(declaration.type)) break;
        declaration = declaration.parent;
    }
    if (declaration === null) return label;
    const name =
        declaration.type === 'subscript_declaration' ? 'subscript' : declaration.childForFieldName('name')?.text;
    return name === undefined ? label : `${label} of ${name}`;
}

/**
Describe a function at the statement limit. A named function counts its callers, and an accessor, which code reaches
without its name, does not.
*/
function formatTrivialFunction(node: Node, count: number, limit: number): string {
    const named = node.childForFieldName('name')?.text;
    const label = named ?? SWIFT_FUNCTION_LABELS[node.type] ?? FUNCTION_LABEL;
    const name = SWIFT_ACCESSOR_NODES.has(node.type) ? formatAccessorName(node, label) : label;
    const statements = formatCount(count, 'statement');
    return named === undefined
        ? `${name} has ${statements}. Functions with ${String(limit)} or fewer are reported. Inline it into its callers, or record the API it serves with gspot ignore.`
        : `${name} has ${statements}, and one place calls it at most. Functions with ${String(limit)} or fewer statements and one caller are reported. Inline it into its caller, or record the API it serves with gspot ignore.`;
}

function listTrivialFunctions(planned: PlannedCheck, source: ParsedSource): TrivialFunction[] {
    const limit = getLimit(planned.scope.settings, 'trivial_function_statements', source.language);
    const functions = (source.captures.get(FUNCTION_LABEL) ?? []).filter(
        (node) => node.parent?.type !== DECORATED_PYTHON_NODE,
    );
    return functions.flatMap((node) => {
        const count = countExecutableStatements(extractFunctionBody(node, source.language), source.language);
        if (count > limit) return [];
        const named = node.childForFieldName('name')?.text;
        const finding = {
            file: source.path,
            line: node.startPosition.row + 1,
            column: node.startPosition.column + 1,
            rule: TRIVIAL_FUNCTION_RULES.trivialFunction,
            message: formatTrivialFunction(node, count, limit),
        };
        return [{ finding, language: source.language, ...(named !== undefined && { name: named }) }];
    });
}

function isImportedName(node: Node): boolean {
    for (let parent = node.parent; parent !== null; parent = parent.parent)
        if (parent.type.startsWith('import')) return true;
    return false;
}

/**
Count the places that name each function in the files of the check in the scope, apart from the definitions and the
imports. Only a file whose text holds one of the names gets parsed.
*/
async function countNameUses(
    session: Session,
    planned: PlannedCheck,
    functions: ReadonlyArray<Required<Pick<TrivialFunction, 'language' | 'name'>>>,
): Promise<Map<string, number>> {
    const keys = new Set(functions.map(({ language, name }) => JSON.stringify([language, name])));
    const files = listCheckFiles({ scope: planned.scope, files: session.repository.files }, planned.check.id).filter(
        (file) => {
            const text = readText(session.cache, file.path);
            return functions.some(({ name }) => text.includes(name));
        },
    );
    const uses = new Map<string, number>();
    await visitQueriedSources(session, { ...planned, files }, (source) => {
        const definitions = new Set(
            (source.captures.get(FUNCTION_LABEL) ?? []).map((node) => node.childForFieldName('name')?.id),
        );
        const nameNodes = source.rootNode.descendantsOfType(LANGUAGE_NAME_NODES[source.language]);
        for (const node of nameNodes) {
            const key = JSON.stringify([source.language, node.text]);
            if (keys.has(key) && !definitions.has(node.id) && !isImportedName(node))
                uses.set(key, (uses.get(key) ?? 0) + 1);
        }
    });
    return uses;
}

/**
Report named functions at the statement limit that one place calls at most, accessors at the limit, and files that
only forward code. A function counts the places in the scope that name it, so a helper that two places share passes.
*/
async function checkTrivialFunctions(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const isTest = buildPathMatcher(planned.scope.settings.test_files);
    const hasPackageExports = session.settings.structure.reexports === 'index-only';
    const trivialFunctions: TrivialFunction[] = [];
    const trivialFiles: Array<{ path: string; line: number }> = [];
    await visitQueriedSources(session, planned, (source) => {
        if (source.language === 'python' && isTest(source.path)) return;
        trivialFunctions.push(...listTrivialFunctions(planned, source));
        if (!isTrivialFile(source.rootNode, source.language)) return;
        const statement = source.rootNode.namedChildren.find((node) => !node.type.includes('comment'));
        trivialFiles.push({
            path: source.path,
            line: source.language === 'bash' ? 1 : (statement?.startPosition.row ?? 0) + 1,
        });
    });
    const files = trivialFiles
        .filter(({ path }) => !hasPackageExports || basename(path) !== PYTHON_PACKAGE_FILE)
        .map(({ path, line }) => ({
            file: path,
            line,
            rule: TRIVIAL_FUNCTION_RULES.trivialFile,
            message: TRIVIAL_FILE_MESSAGE,
        }));
    const named = trivialFunctions.flatMap(({ language, name }) => (name === undefined ? [] : [{ language, name }]));
    const uses = named.length === 0 ? new Map<string, number>() : await countNameUses(session, planned, named);
    const functions = trivialFunctions
        .filter(({ language, name }) => name === undefined || (uses.get(JSON.stringify([language, name])) ?? 0) <= 1)
        .map(({ finding }) => finding);
    return [...functions, ...files, ...(await listSingleCallExports(session, planned))];
}

export const STRUCTURE_TRIVIAL_FUNCTIONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'structure/trivial-functions': { check: checkTrivialFunctions, explanations: TRIVIAL_FUNCTION_EXPLANATIONS },
};
