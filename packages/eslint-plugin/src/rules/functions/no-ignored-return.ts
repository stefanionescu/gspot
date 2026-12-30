import { createRule } from '../../rule.ts';
import { getTypes } from '../../language/checker.ts';
import type { TypeReader } from '../../types/plugin.ts';
import { listBodyNodes } from '../../language/syntax.ts';
import { type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { PURE_METHODS, REPLACE_METHOD, EARLY_EXIT_METHODS, PURE_RECEIVER_SYMBOLS } from '../../config/functions.ts';

function getReceiver(node: TSESTree.Node, types: TypeReader): string | undefined {
    const type = types.get(node);
    const base = types.checker.typeToString(types.checker.getBaseTypeOfLiteralType(type));
    if (base === 'number' || base === 'string') return base;
    const name = type.getSymbol()?.getName();
    return name !== undefined && PURE_RECEIVER_SYMBOLS.has(name) ? name.toLowerCase() : undefined;
}

function getPureMethod(callee: TSESTree.MemberExpression, types: TypeReader, source: TSESLint.SourceCode) {
    const method = source.getText(callee.property);
    const receiver = getReceiver(callee.object, types);
    return receiver !== undefined && PURE_METHODS[receiver]?.has(method) === true ? method : undefined;
}

function isIntended(method: string, call: TSESTree.CallExpression, types: TypeReader, source: TSESLint.SourceCode) {
    const [first, second] = call.arguments;
    if (method === REPLACE_METHOD && second !== undefined) return types.get(second).getCallSignatures().length > 0;
    const isInline =
        first?.type === AST_NODE_TYPES.ArrowFunctionExpression || first?.type === AST_NODE_TYPES.FunctionExpression;
    return (
        EARLY_EXIT_METHODS.has(method) &&
        isInline &&
        listBodyNodes(first.body, source).some((each) => each.type === AST_NODE_TYPES.AssignmentExpression)
    );
}

export const noIgnoredReturn = createRule<[], 'ignored' | 'map'>({
    name: 'no-ignored-return',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            requiresTypeChecking: true,
            description:
                'This rule reports calls that discard the result of a method without side effects, such as `name.trim();`. It checks strings, numbers, arrays, `Date`, `Math`, and `RegExp`.',
            why: 'These methods return a new value and change nothing, so a call whose result is dropped does nothing.',
            fix: 'Use the result, such as `name = name.trim();`, or delete the call. Use `forEach` instead of `map` to run a callback for each item.',
            example: '`title.toUpperCase();` reports `ignored`. Write `title = title.toUpperCase();`.',
        },
        schema: [],
        messages: {
            ignored: 'The result of {{method}} is dropped, and the call does nothing else. Use the result.',
            map: 'The result of map is dropped. Use forEach to run the callback for each item.',
        },
    },
    create(context) {
        const types = getTypes(context);
        if (types === undefined) return {};
        return {
            'ExpressionStatement > CallExpression': function (call: TSESTree.CallExpression) {
                const { callee } = call;
                if (callee.type !== AST_NODE_TYPES.MemberExpression) return;
                const method = getPureMethod(callee, types, context.sourceCode);
                if (method === undefined || isIntended(method, call, types, context.sourceCode)) return;
                context.report({ node: call, messageId: method === 'map' ? 'map' : 'ignored', data: { method } });
            },
        };
    },
});
