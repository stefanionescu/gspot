import { basename } from 'node:path';
import type { Node } from 'web-tree-sitter';
import { getLimit } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { isDocstring } from '#cli/parsers/code/python.ts';
import type { ParsedLanguage } from '#cli/types/parsers.ts';
import { BASH_COMMAND_NODES } from '#cli/config/parsers/code.ts';
import type { ParsedSource } from '#cli/types/configurations/structure.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { visitQueriedSources } from '#cli/configurations/general/structure/checks/parsed-sources.ts';
import { MAIN_FUNCTION, PYTHON_PACKAGE_FILE, BASH_SOURCE_COMMANDS } from '#cli/config/configurations/shared.ts';

import {
    FUNCTION_LABEL,
    BARE_NAME_NODES,
    FORWARDING_NODES,
    TYPE_ALIAS_NODES,
    PYTHON_EXPORT_LIST,
    SWIFT_ACCESSOR_NODES,
    TRIVIAL_FILE_MESSAGE,
    TYPE_REFERENCE_NODES,
    SWIFT_ACCESSOR_OWNERS,
    SWIFT_FUNCTION_LABELS,
    COUNTED_FUNCTION_NODES,
    TRIVIAL_FUNCTION_RULES,
    TRIVIAL_FUNCTION_EXPLANATIONS,
} from '#cli/config/configurations/structure.ts';

function listBodyStatements(node: Node, language: ParsedLanguage): Node[] {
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
        : countExecutableStatements(listBodyStatements(node, language), language);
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
List the functions of a source at the statement limit. A Bash script that defines other functions keeps its main, as
bash/script-layout asks such a script to end with `main "$@"`.
*/
function listTrivialFunctions(planned: PlannedCheck, source: ParsedSource): CheckFinding[] {
    const limit = getLimit(planned.scope.settings, 'trivial_function_statements', source.language);
    const functions = source.captures.get(FUNCTION_LABEL) ?? [];
    const isMainKept =
        source.language === 'bash' && functions.some((node) => node.childForFieldName('name')?.text !== MAIN_FUNCTION);
    return functions
        .filter((node) => !isMainKept || node.childForFieldName('name')?.text !== MAIN_FUNCTION)
        .flatMap((node) => {
            const count = countExecutableStatements(listBodyStatements(node, source.language), source.language);
            if (count > limit) return [];
            const label = node.childForFieldName('name')?.text ?? SWIFT_FUNCTION_LABELS[node.type] ?? FUNCTION_LABEL;
            const name = SWIFT_ACCESSOR_NODES.has(node.type) ? formatAccessorName(node, label) : label;
            return [
                {
                    file: source.path,
                    line: node.startPosition.row + 1,
                    column: node.startPosition.column + 1,
                    rule: TRIVIAL_FUNCTION_RULES.trivialFunction,
                    message: `${name} has ${String(count)} statement${count === 1 ? '' : 's'}. Functions with ${String(limit)} or fewer statements are reported. Inline it into its callers and delete it.`,
                },
            ];
        });
}

/**
Report each function at the statement limit, and each file that holds only imports, re-exports, and aliases.
*/
async function checkTrivialFunctions(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const hasPackageExports = session.settings.structure.reexports === 'index-only';
    const functions: CheckFinding[] = [];
    const trivialFiles: Array<{ path: string; line: number }> = [];
    await visitQueriedSources(session, planned, (source) => {
        functions.push(...listTrivialFunctions(planned, source));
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
    return [...functions, ...files];
}

export const STRUCTURE_TRIVIAL_FUNCTIONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'structure/trivial-functions': { check: checkTrivialFunctions, explanations: TRIVIAL_FUNCTION_EXPLANATIONS },
};
