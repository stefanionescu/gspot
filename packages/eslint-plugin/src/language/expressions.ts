import { unwrapExpression } from './syntax.ts';
import { getQualifiedName } from './modules.ts';
import { getAssignedValue } from './variables.ts';
import type { CallNode } from '../types/plugin.ts';
import { COLLECTION_TYPE_NAMES } from '../config/collections.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

export function getExpressionValue(
    node: TSESTree.Node | undefined,
    source: TSESLint.SourceCode,
    seen = new Set<TSESTree.Node>(),
): TSESTree.Node | undefined {
    if (node === undefined || seen.has(node)) return undefined;
    seen.add(node);
    const value = unwrapExpression(node);
    if (value.type !== AST_NODE_TYPES.Identifier) return value;
    const variable = ASTUtils.findVariable(source.getScope(value), value);
    return variable === null ? undefined : getExpressionValue(getAssignedValue(variable), source, seen);
}

/**
Get statically known object properties. Later properties and known spreads replace earlier values.
*/
export function getOptionProperties(
    node: TSESTree.Node | undefined,
    source: TSESLint.SourceCode,
    seen = new Set<TSESTree.Node>(),
): Map<string, TSESTree.Property> {
    let properties = new Map<string, TSESTree.Property>();
    const value = getExpressionValue(node, source);
    if (value?.type !== AST_NODE_TYPES.ObjectExpression || seen.has(value)) return properties;
    seen.add(value);
    for (const property of value.properties) {
        if (property.type === AST_NODE_TYPES.SpreadElement) {
            properties = new Map([...properties, ...getOptionProperties(property.argument, source, new Set(seen))]);
            continue;
        }
        const name = ASTUtils.getPropertyName(property, source.getScope(property));
        if (name !== null) properties.set(name, property);
    }
    return properties;
}

/**
Read one option of an options object. The value is evaluated in the scope that writes it, which a call in another
scope does not share. A value that is not constant, such as a variable that one later assignment or a parameter
default writes, takes the value of that one write.
*/
export function getOptionValue(
    options: TSESTree.Node | undefined,
    key: string,
    source: TSESLint.SourceCode,
): { property: TSESTree.Property; value: unknown; isKnown: boolean } | undefined {
    const property = getOptionProperties(options, source).get(key);
    if (property === undefined) return undefined;
    const written = getExpressionValue(property.value, source) ?? property.value;
    const found =
        ASTUtils.getStaticValue(property.value, source.getScope(property.value)) ??
        ASTUtils.getStaticValue(written, source.getScope(written));
    return { property, value: found?.value, isKnown: found !== null };
}

export function getStaticString(node: TSESTree.Node | undefined, source: TSESLint.SourceCode): string | undefined {
    const evaluated = node && ASTUtils.getStaticValue(node, source.getScope(node));
    if (typeof evaluated?.value !== 'string') return undefined;
    return evaluated.value;
}

export function getLiteralValue(
    node: TSESTree.Node | undefined,
    source: TSESLint.SourceCode,
): TSESTree.Literal['value'] | undefined {
    const value = getExpressionValue(node, source);
    if (value?.type !== AST_NODE_TYPES.Literal) return undefined;
    return value.value;
}

export function listArgumentValues(
    values: readonly TSESTree.Node[],
    source: TSESLint.SourceCode,
    seen: ReadonlySet<TSESTree.Node> = new Set(),
): TSESTree.Node[] {
    return values.flatMap((value) => {
        const written = getExpressionValue(value, source) ?? value;
        if (written.type !== AST_NODE_TYPES.ArrayExpression) return [written];
        if (seen.has(written)) return [];
        return listArgumentValues(
            written.elements.filter((element) => element !== null),
            source,
            new Set([...seen, written]),
        );
    });
}

export function listOptionLiterals(
    call: CallNode,
    source: TSESLint.SourceCode,
    positions: Readonly<Record<string, readonly number[]>>,
): TSESTree.ObjectExpression[] {
    const name = getQualifiedName(call, source);
    const indexes = name !== undefined && Object.hasOwn(positions, name) ? positions[name] : undefined;
    return (indexes ?? []).flatMap((index) => {
        const value = getExpressionValue(call.arguments[index], source);
        return value?.type === AST_NODE_TYPES.ObjectExpression ? [value] : [];
    });
}

export function isDynamicString(node: TSESTree.Node): boolean {
    if (node.type === AST_NODE_TYPES.TemplateLiteral) return node.expressions.length > 0;
    if (node.type !== AST_NODE_TYPES.BinaryExpression || node.operator !== '+') return false;
    const [isLeftLiteral, isRightLiteral] = [node.left, node.right].map(
        (operand) =>
            operand.type === AST_NODE_TYPES.Literal ||
            (operand.type === AST_NODE_TYPES.TemplateLiteral && operand.expressions.length === 0),
    );
    if (isRightLiteral !== true) return true;
    return node.left.type === AST_NODE_TYPES.BinaryExpression ? isDynamicString(node.left) : isLeftLiteral !== true;
}

export function listInitialElements(node: TSESTree.Node | undefined): readonly unknown[] | undefined {
    if (node === undefined) return undefined;
    if (node.type === AST_NODE_TYPES.ArrayExpression) return node.elements;
    const isCall = node.type === AST_NODE_TYPES.CallExpression || node.type === AST_NODE_TYPES.NewExpression;
    if (!isCall || !ASTUtils.isIdentifier(node.callee)) return undefined;
    return COLLECTION_TYPE_NAMES.has(node.callee.name) ? node.arguments : undefined;
}
