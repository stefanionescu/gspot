import type { Node } from 'web-tree-sitter';
import { addIdentifier } from '#cli/configurations/general/naming/checks/languages/identifier.ts';
import type { Identifier, NamedCategory, FileIdentifiers } from '#cli/types/configurations/naming.ts';

import {
    TYPE_NAME,
    TYPE_FORMS,
    SPLAT_NODES,
    CONSTANT_NAME,
    EXCEPTION_BASE,
    IMPLICIT_PARAMETERS,
    TYPE_ALIAS_ANNOTATION,
    PYTHON_PARAMETER_NODES,
} from '#cli/config/configurations/naming.ts';

function addClasses(found: FileIdentifiers, syntaxRoot: Node): void {
    for (const node of syntaxRoot.descendantsOfType('class_definition')) {
        const name = node.childForFieldName('name');
        const bases = node.childForFieldName('superclasses')?.text ?? '';
        if (name !== null) addIdentifier(found, name, EXCEPTION_BASE.test(bases) ? 'exceptions' : 'classes');
    }
}

function findParameterName(parameter: Node): Node | null {
    if (parameter.type === 'identifier') return parameter;
    const inner = SPLAT_NODES.has(parameter.type) ? parameter : parameter.childForFieldName('name');
    const node = inner ?? parameter.namedChildren[0] ?? null;
    return node === null || !SPLAT_NODES.has(node.type) ? node : (node.namedChildren[0] ?? null);
}

function addParameters(found: FileIdentifiers, definition: Node): void {
    const parameters = definition.childForFieldName('parameters')?.namedChildren ?? [];
    const names = parameters
        .filter((parameter) => PYTHON_PARAMETER_NODES.has(parameter.type) || SPLAT_NODES.has(parameter.type))
        .map((parameter) => findParameterName(parameter));
    for (const name of names)
        if (name?.type === 'identifier' && !IMPLICIT_PARAMETERS.has(name.text))
            addIdentifier(found, name, 'parameters');
}

/**
Find the type of the definition whose block holds the parent of a node, such as the function definition of a name or
the statement of an assignment: a class definition, a function definition, or the module. A decorated definition stands
in its block inside its decorators.
*/
function findHolderType(node: Node): string {
    const statement = node.parent ?? node;
    const block = statement.parent?.type === 'decorated_definition' ? statement.parent.parent : statement.parent;
    return block?.type === 'block' ? (block.parent?.type ?? 'module') : 'module';
}

function addFunctions(found: FileIdentifiers, syntaxRoot: Node): void {
    for (const node of syntaxRoot.descendantsOfType('function_definition')) {
        addParameters(found, node);
        const name = node.childForFieldName('name');
        if (name !== null)
            addIdentifier(found, name, findHolderType(name) === 'class_definition' ? 'methods' : 'functions');
    }
}

function detectNameCategory(node: Node, name: string): NamedCategory {
    const holder = findHolderType(node);
    if (holder === 'class_definition') return 'attributes';
    return holder === 'module' && CONSTANT_NAME.test(name) ? 'constants' : 'variables';
}

function isTypeOperand(operand: Node | null): boolean {
    if (operand === null) return false;
    if (operand.type === 'none') return true;
    return operand.type === 'identifier' || operand.type === 'attribute'
        ? TYPE_NAME.test(operand.text.slice(operand.text.lastIndexOf('.') + 1))
        : isTypeForm(operand);
}

function isTypeForm(node: Node | null): boolean {
    if (node === null) return false;
    if (node.type === 'subscript') {
        const value = node.childForFieldName('value');
        return value !== null && TYPE_FORMS.has(value.text.slice(value.text.lastIndexOf('.') + 1));
    }
    return (
        node.type === 'binary_operator' &&
        node.childForFieldName('operator')?.text === '|' &&
        isTypeOperand(node.childForFieldName('left')) &&
        isTypeOperand(node.childForFieldName('right'))
    );
}

function isTypeAlias(node: Node): boolean {
    if (findHolderType(node) !== 'module') return false;
    const annotation = node.childForFieldName('type');
    return annotation === null
        ? isTypeForm(node.childForFieldName('right'))
        : TYPE_ALIAS_ANNOTATION.test(annotation.text);
}

function addAssignment(found: FileIdentifiers, node: Node): void {
    const left = node.childForFieldName('left');
    if (left?.type !== 'identifier') return;
    addIdentifier(found, left, isTypeAlias(node) ? 'type_aliases' : detectNameCategory(node, left.text));
}

function addAssignments(found: FileIdentifiers, syntaxRoot: Node): void {
    for (const node of syntaxRoot.descendantsOfType('assignment')) addAssignment(found, node);
    for (const node of syntaxRoot.descendantsOfType('type_alias_statement')) {
        const left = node.childForFieldName('left') ?? node.namedChildren[0] ?? null;
        if (left !== null) addIdentifier(found, left, 'type_aliases');
    }
}

export function listPythonIdentifiers(syntaxRoot: Node, file: string): Identifier[] {
    const found: FileIdentifiers = { file, language: 'python', identifiers: [] };
    addClasses(found, syntaxRoot);
    addFunctions(found, syntaxRoot);
    addAssignments(found, syntaxRoot);
    return found.identifiers;
}
