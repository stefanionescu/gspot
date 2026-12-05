import type { Node } from 'web-tree-sitter';
import { parseSource } from '#cli/parsers/code/grammars.ts';
import { OCTAL_RADIX, WHITESPACE_RUN, HEXADECIMAL_RADIX } from '#cli/config/system.ts';
import { getStringLiteral, listJavascriptSources } from '#cli/parsers/code/javascript.ts';

import type {
    ParseCache,
    ReaderNames,
    ParsedLanguage,
    EnvironmentKind,
    EnvironmentNames,
    EnvironmentImports,
    EnvironmentReference,
} from '#cli/types/parsers.ts';
import {
    OS_MODULE,
    VARIABLE_NAME,
    EXPANSION_NODES,
    SWIFT_ENVIRONMENT,
    MAXIMUM_CODE_POINT,
    PYTHON_SCOPE_NODES,
    PYTHON_IMPORT_NODES,
    PYTHON_LITERAL_NODES,
    PYTHON_STRING_ESCAPE,
    PYTHON_STRING_ESCAPES,
    OS_ENVIRONMENT_MEMBERS,
    JAVASCRIPT_LITERAL_NODES,
    PYTHON_DECLARATION_NODES,
    PYTHON_RAW_STRING_PREFIX,
    JAVASCRIPT_PROPERTY_NODES,
    JAVASCRIPT_DEFAULT_OPERATORS,
    JAVASCRIPT_ENVIRONMENT_FIELDS,
    JAVASCRIPT_ENVIRONMENT_GETTERS,
} from '#cli/config/parsers/code.ts';

function getCallKey(node: Node, getters: Set<string>): string | undefined {
    const name = node.childForFieldName('function')?.text.replaceAll(WHITESPACE_RUN, '');
    if (name === undefined || !getters.has(name)) return undefined;
    return getStringLiteral(node.childForFieldName('arguments')?.namedChild(0));
}

function getMemberKey(node: Node): string | undefined {
    const receiver = node.childForFieldName('object')?.text.replaceAll(WHITESPACE_RUN, '');
    if (receiver === undefined || !JAVASCRIPT_ENVIRONMENT_FIELDS.has(receiver)) return undefined;
    return node.type === 'member_expression'
        ? node.childForFieldName('property')?.text
        : getStringLiteral(node.childForFieldName('index'));
}

function hasPythonDefault(keyNode: Node | null | undefined): boolean {
    const call = keyNode?.parent;
    const defaultValue = call?.type === 'argument_list' ? call.namedChildren[1] : undefined;
    return defaultValue !== undefined && PYTHON_LITERAL_NODES.has(defaultValue.type);
}

function hasLiteralDefault(node: Node): boolean {
    const { parent } = node;
    if (parent?.type !== 'binary_expression') return false;
    const [left, operator, right] = parent.children as [Node, Node, Node];
    return (
        left.id === node.id &&
        JAVASCRIPT_DEFAULT_OPERATORS.has(operator.type) &&
        (JAVASCRIPT_LITERAL_NODES.has(right.type) || getStringLiteral(right) !== undefined)
    );
}

function findDeclarationBlock(node: Node): Node {
    let scope = node.parent ?? node;
    while (scope.parent !== null && !PYTHON_SCOPE_NODES.has(scope.type)) scope = scope.parent;
    return scope;
}

function listBoundNames(node: Node): string[] {
    if (node.type === 'parameters')
        return node.namedChildren.flatMap((parameter) => {
            const name =
                parameter.type === 'identifier'
                    ? parameter.text
                    : (parameter.childForFieldName('name')?.text ??
                      parameter.namedChildren.find((child) => child.type === 'identifier')?.text);
            return name === undefined ? [] : [name];
        });
    const declaration = node.childForFieldName('left') ?? node.childForFieldName('name');
    if (declaration === null) return [];
    return declaration.type === 'identifier'
        ? [declaration.text]
        : declaration.descendantsOfType('identifier').map((identifier) => identifier.text);
}

function listEnvironmentImports(node: Node): EnvironmentImports {
    const imported: EnvironmentImports = new Map();
    let members: Record<string, EnvironmentKind> = {};
    if (node.type === 'import_statement') members = { [OS_MODULE]: OS_MODULE };
    else if (node.childForFieldName('module_name')?.text === OS_MODULE) members = OS_ENVIRONMENT_MEMBERS;
    const aliases = node
        .childrenForFieldName('name')
        .map((nameNode) =>
            nameNode.type === 'aliased_import'
                ? { name: nameNode.childForFieldName('alias')?.text, target: nameNode.childForFieldName('name')?.text }
                : { name: nameNode.text, target: nameNode.text },
        );
    for (const { name, target } of aliases)
        if (name !== undefined && target !== undefined) imported.set(name, members[target]);
    return imported;
}

function listPythonNames(syntaxRoot: Node): EnvironmentNames {
    const scopeNames: EnvironmentNames = new Map();
    const nodes = [
        ...syntaxRoot.descendantsOfType([...PYTHON_IMPORT_NODES]),
        ...syntaxRoot.descendantsOfType([...PYTHON_DECLARATION_NODES]),
    ];
    for (const node of nodes) {
        const scope = findDeclarationBlock(node).id;
        const names = scopeNames.get(scope) ?? new Map<string, Array<{ position: number; kind: EnvironmentKind }>>();
        const bound = PYTHON_IMPORT_NODES.has(node.type)
            ? listEnvironmentImports(node)
            : new Map<string, EnvironmentKind>(listBoundNames(node).map((name) => [name, undefined]));
        for (const [name, kind] of bound)
            names.set(name, [...(names.get(name) ?? []), { position: node.startIndex, kind }]);
        scopeNames.set(scope, names);
    }
    return scopeNames;
}

function findEnvironmentKind(node: Node, name: string, scopeNames: EnvironmentNames): EnvironmentKind {
    let scope = findDeclarationBlock(node);
    for (;;) {
        const declarations = scopeNames.get(scope.id)?.get(name);
        const declaration = declarations
            ?.filter((property) => property.position <= node.startIndex)
            .toSorted((left, right) => right.position - left.position)[0];
        if (declaration !== undefined) return declaration.kind;
        if (scope.parent === null) return undefined;
        scope = findDeclarationBlock(scope);
    }
}

function findReceiver(node: Node): Node | null {
    if (node.type === 'attribute') return node.childForFieldName('object');
    if (node.type === 'call') {
        const called = node.childForFieldName('function');
        return called?.type === 'attribute' ? called.childForFieldName('object') : (called ?? null);
    }
    return node;
}

function isPythonEnvironmentReference(node: Node, names: EnvironmentNames, accessIds: Set<number>): boolean {
    const receiver = findReceiver(node);
    if (receiver?.type !== 'identifier') return false;
    const kind = findEnvironmentKind(node, receiver.text, names);
    if (kind === OS_MODULE) return accessIds.has(node.id);
    return kind === 'getenv' ? node.type === 'call' : kind === 'environ';
}

function expandEnvironmentExpression(node: Node): Node {
    const parent = node.parent;
    const expression =
        parent?.type === 'attribute' && parent.childForFieldName('attribute')?.text === 'get' ? parent : node;
    const container = expression.parent;
    return container !== null && (container.type === 'subscript' || container.type === 'call') ? container : expression;
}

function findEnvironmentKeyNode(node: Node): Node | null | undefined {
    const expression = expandEnvironmentExpression(node);
    if (expression.type === 'subscript') return expression.childForFieldName('subscript');
    return expression.type === 'call' ? expression.childForFieldName('arguments')?.namedChildren[0] : undefined;
}

function decodePythonKey(literal: Node): string | undefined {
    const value = literal.namedChildren.find((child) => child.type === 'string_content')?.text;
    if (value === undefined || PYTHON_RAW_STRING_PREFIX.test(literal.text)) return value;
    return value.replaceAll(PYTHON_STRING_ESCAPE, (escape, ...captures: Array<string | undefined>) => {
        const [hexadecimal, unicode, longUnicode, octal, character = ''] = captures;
        const digits = [hexadecimal, unicode, longUnicode, octal].find((value) => value !== undefined);
        if (digits === undefined) return PYTHON_STRING_ESCAPES[character] ?? escape;
        const point = Number.parseInt(digits, octal === undefined ? HEXADECIMAL_RADIX : OCTAL_RADIX);
        return point <= MAXIMUM_CODE_POINT ? String.fromCodePoint(point) : escape;
    });
}

function findBoundProperty(element: Node): Node | null {
    if (element.type === 'pair_pattern') return element.childForFieldName('key');
    return element.type === 'object_assignment_pattern' ? element.childForFieldName('left') : element;
}

function getPropertyKey(property: Node | null): string | undefined {
    if (property?.type === 'string') return getStringLiteral(property);
    return property !== null && JAVASCRIPT_PROPERTY_NODES.has(property.type) ? property.text : undefined;
}

function listDeclarationReferences(node: Node): EnvironmentReference[] {
    const pattern = node.childForFieldName('name');
    const value = node.childForFieldName('value')?.text.replaceAll(WHITESPACE_RUN, '');
    if (value === undefined || pattern?.type !== 'object_pattern' || !JAVASCRIPT_ENVIRONMENT_FIELDS.has(value))
        return [];
    return pattern.namedChildren.flatMap((element) => {
        const property = findBoundProperty(element);
        const key = getPropertyKey(property);
        return property === null || key === undefined || !VARIABLE_NAME.test(key)
            ? []
            : [{ key, line: property.startPosition.row + 1, column: property.startPosition.column + 1 }];
    });
}

function listTreeReferences(syntaxRoot: Node, getters: Set<string>): EnvironmentReference[] {
    return syntaxRoot
        .descendantsOfType(['variable_declarator', 'call_expression', 'member_expression', 'subscript_expression'])
        .flatMap((node) => {
            if (node.type === 'variable_declarator') return listDeclarationReferences(node);
            const key = node.type === 'call_expression' ? getCallKey(node, getters) : getMemberKey(node);
            if (key === undefined || !VARIABLE_NAME.test(key)) return [];
            return [
                {
                    key,
                    line: node.startPosition.row + 1,
                    column: node.startPosition.column + 1,
                    ...(hasLiteralDefault(node) && { hasDefault: true }),
                },
            ];
        });
}

function listBashEnvironmentReferences(syntaxRoot: Node, readerVariables: ReadonlySet<string>): EnvironmentReference[] {
    return syntaxRoot.descendantsOfType([...EXPANSION_NODES]).flatMap((expansion) =>
        expansion.namedChildren
            .filter((node) => node.type === 'variable_name' && readerVariables.has(node.text))
            .map((node) => ({
                key: node.text,
                line: node.startPosition.row + 1,
                column: node.startPosition.column + 1,
            })),
    );
}

function listSwiftEnvironmentReferences(syntaxRoot: Node): EnvironmentReference[] {
    return syntaxRoot
        .descendantsOfType('navigation_expression')
        .filter((node) => node.text.replaceAll(WHITESPACE_RUN, '') === SWIFT_ENVIRONMENT)
        .map((node) => ({ key: undefined, line: node.startPosition.row + 1, column: node.startPosition.column + 1 }));
}

function listPythonEnvironmentReferences(
    syntaxRoot: Node,
    environmentFunctions: readonly string[],
): EnvironmentReference[] {
    const pythonNames = listPythonNames(syntaxRoot);
    const nodes = syntaxRoot.descendantsOfType(['attribute', 'call', 'identifier']);
    const accessIds = new Set(
        nodes
            .filter((node) =>
                node.type === 'attribute'
                    ? node.childForFieldName('attribute')?.text === 'environ'
                    : node.type === 'call' &&
                      node.childForFieldName('function')?.childForFieldName('attribute')?.text === 'getenv',
            )
            .map((node) => node.id),
    );
    return nodes
        .filter(
            (node) =>
                (node.type === 'call' &&
                    environmentFunctions.includes(node.childForFieldName('function')?.text ?? '')) ||
                ((node.type !== 'identifier' || node.parent?.type === 'subscript') &&
                    isPythonEnvironmentReference(node, pythonNames, accessIds)),
        )
        .map((node) => {
            const literal = findEnvironmentKeyNode(node);
            const key =
                literal?.type === 'string' && literal.descendantsOfType('interpolation').length === 0
                    ? decodePythonKey(literal)
                    : undefined;
            return {
                key,
                line: node.startPosition.row + 1,
                column: node.startPosition.column + 1,
                ...(hasPythonDefault(literal) && { hasDefault: true }),
            };
        });
}

const ENVIRONMENT_REFERENCE_LISTERS: Record<
    ParsedLanguage,
    (syntaxRoot: Node, names: ReaderNames) => EnvironmentReference[]
> = {
    python: (syntaxRoot, { environmentFunctions }) => listPythonEnvironmentReferences(syntaxRoot, environmentFunctions),
    bash: (syntaxRoot, { readerVariables }) => listBashEnvironmentReferences(syntaxRoot, readerVariables),
    swift: listSwiftEnvironmentReferences,
};

export async function listJavascriptEnvironmentReferences(
    path: string,
    text: string,
    environmentFunctions: readonly string[],
    cache?: ParseCache,
): Promise<EnvironmentReference[]> {
    const getters = new Set([...JAVASCRIPT_ENVIRONMENT_GETTERS, ...environmentFunctions]);
    const references: EnvironmentReference[] = [];
    const sources = await listJavascriptSources(path, text);
    for (const { grammar, source } of sources) {
        using tree = await parseSource(grammar, source, cache);
        references.push(...listTreeReferences(tree.rootNode, getters));
    }
    return references;
}

/**
List the environment references of one parsed Python, Bash, or Swift source.
*/
export function listEnvironmentReferences(
    language: ParsedLanguage,
    syntaxRoot: Node,
    names: ReaderNames,
): EnvironmentReference[] {
    return ENVIRONMENT_REFERENCE_LISTERS[language](syntaxRoot, names);
}
