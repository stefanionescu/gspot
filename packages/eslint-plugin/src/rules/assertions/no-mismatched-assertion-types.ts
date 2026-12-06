import { createRule } from '../../rule.ts';
import { getTypes } from '../../language/checker.ts';
import { getMemberRoot } from '../../language/syntax.ts';
import { readAssertion } from '../../libraries/assertions.ts';
import type { TypeReader, CheckedType } from '../../types/plugin.ts';
import { OPEN_CATEGORIES, TYPE_CATEGORIES } from '../../config/assertions/matchers.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

function getCategories(types: TypeReader, type: CheckedType): string[] {
    const base = types.checker.getBaseTypeOfLiteralType(type);
    const members = base.isUnion() ? base.types : [base];
    return members.map((member) =>
        member.isTypeParameter() ? 'unknown' : (TYPE_CATEGORIES.get(types.checker.typeToString(member)) ?? 'object'),
    );
}

function isStable(
    node: TSESTree.Node,
    types: TypeReader,
    patched: ReadonlySet<TSESLint.Scope.Variable>,
    source: TSESLint.SourceCode,
): boolean {
    const isCall = node.type === AST_NODE_TYPES.CallExpression;
    const root = getMemberRoot(isCall ? node.callee : node);
    const variable =
        root.type === AST_NODE_TYPES.Identifier ? ASTUtils.findVariable(source.getScope(root), root) : null;
    if (isCall) return variable === null || !patched.has(variable);
    const writes = variable?.references.filter((reference) => reference.isWrite()) ?? [];
    return writes.every(({ writeExpr }) => {
        const categories = writeExpr ? getCategories(types, types.get(writeExpr)) : ['unknown'];
        return !categories.includes('unknown');
    });
}

function getIncompatibility(
    types: TypeReader,
    received: TSESTree.Node,
    expected: TSESTree.Node,
): Record<'received' | 'expected', string> | undefined {
    const left = types.checker.getBaseTypeOfLiteralType(types.get(received));
    const right = types.checker.getBaseTypeOfLiteralType(types.get(expected));
    const rightCategories = getCategories(types, right);
    const isComparable = getCategories(types, left).some((category) =>
        rightCategories.some(
            (other) => category === other || OPEN_CATEGORIES.has(category) || OPEN_CATEGORIES.has(other),
        ),
    );
    return isComparable
        ? undefined
        : { received: types.checker.typeToString(left), expected: types.checker.typeToString(right) };
}

export const noMismatchedAssertionTypes = createRule<[], 'incompatible'>({
    name: 'no-mismatched-assertion-types',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            requiresTypeChecking: true,
            description:
                'Reports a strict or deep equality assertion whose two values have primitive types that never match, such as a string and a number.',
            why: 'Values of different primitive types never compare equal, so the assertion always fails, or always passes when negated, whatever the code under test does.',
            fix: 'Compare values of the same type: convert one side, such as `String(count)`, or assert the value that the code returns.',
            example:
                '`expect(count).toBe("3")` with a number `count` reports `incompatible`. Write `expect(count).toBe(3)`.',
        },
        schema: [],
        messages: {
            incompatible:
                'Review this assertion; it compares values of types that never match ("{{received}}" and "{{expected}}").',
        },
    },
    create(context) {
        const types = getTypes(context);
        if (types === undefined) return {};
        const source = context.sourceCode;
        const patched = new Set<TSESLint.Scope.Variable>();
        return {
            'AssignmentExpression[operator="="][left.type="MemberExpression"][right.type=/^(?:Arrow)?FunctionExpression$/]':
                function (node: TSESTree.AssignmentExpression & { left: TSESTree.MemberExpression }) {
                    const root = getMemberRoot(node.left.object);
                    const variable =
                        root.type === AST_NODE_TYPES.Identifier
                            ? ASTUtils.findVariable(source.getScope(root), root)
                            : null;
                    if (variable !== null) patched.add(variable);
                },
            CallExpression(node) {
                const assertion = readAssertion(node, context);
                if (assertion?.kind !== 'comparison' || assertion.comparison === 'loose') return;
                const { received, expected } = assertion;
                const isChecked = [received, expected].every((side) => isStable(side, types, patched, source));
                const incompatibility = isChecked ? getIncompatibility(types, received, expected) : undefined;
                if (incompatibility !== undefined)
                    context.report({ node: assertion.report, messageId: 'incompatible', data: incompatibility });
            },
        };
    },
});
