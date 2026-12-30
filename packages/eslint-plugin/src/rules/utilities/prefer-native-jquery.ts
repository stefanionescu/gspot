import { createRule } from '../../rule.ts';
import type { MemberCall } from '../../types/plugin.ts';
import { getQualifiedName } from '../../language/modules.ts';
import { ASTUtils, type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { JQUERY_GLOBALS, JQUERY_METHODS, JQUERY_ORIGINS } from '../../config/utilities.ts';

function isJquery(receiver: TSESTree.Identifier, source: TSESLint.SourceCode): boolean {
    const variable = ASTUtils.findVariable(source.getScope(receiver), receiver);
    if ((variable?.defs.length ?? 0) === 0) return JQUERY_GLOBALS.has(receiver.name);
    const origin = getQualifiedName(receiver, source) ?? '';
    return JQUERY_ORIGINS.has(origin);
}

export const preferNativeJquery = createRule<[], 'deprecated' | 'dependency'>({
    name: 'prefer-native-jquery',
    meta: {
        defaultOptions: [],
        type: 'suggestion',
        docs: {
            level: 'recommended',
            description:
                'This rule flags calls to `isArray`, `parseJSON`, `now`, `trim`, and `inArray` on jQuery. It recognizes the `$` and `jQuery` globals and bindings imported from `jquery` or loaded with `require`.',
            why: 'The language now has each of these functions, so the jQuery copies only keep the dependency alive, and jQuery has deprecated four of them.',
            fix: 'Call the native function: `Array.isArray()`, `JSON.parse()`, `Date.now()`, `String.prototype.trim()`, or `Array.prototype.indexOf()`.',
            example: '`$.isArray(rows)` reports `deprecated`. Write `Array.isArray(rows)`.',
        },
        schema: [],
        messages: {
            deprecated: 'Use {{alternative}} instead of deprecated jQuery.{{method}}().',
            dependency: 'Use {{alternative}} instead of jQuery.{{method}}() to reduce dependence on jQuery.',
        },
    },
    create(context) {
        return {
            'CallExpression[optional=false][callee.type="MemberExpression"][callee.optional=false][callee.computed=false][callee.object.type="Identifier"]':
                function (node: MemberCall) {
                    const method = ASTUtils.getPropertyName(node.callee);
                    const replacement = JQUERY_METHODS.get(method);
                    const receiver = node.callee.object;
                    if (
                        replacement === undefined ||
                        !ASTUtils.isIdentifier(receiver) ||
                        !isJquery(receiver, context.sourceCode)
                    )
                        return;
                    context.report({
                        node: node.callee.property,
                        messageId: replacement.isDeprecated ? 'deprecated' : 'dependency',
                        data: { alternative: replacement.alternative, method },
                    });
                },
        };
    },
});
