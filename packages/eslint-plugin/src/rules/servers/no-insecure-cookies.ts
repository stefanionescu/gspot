import { createRule } from '../../rule.ts';
import { getModuleName } from '../../language/modules.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { getLiteralValue, getExpressionValue, getOptionProperties } from '../../language/expressions.ts';

import {
    CSRF_MODULE,
    SESSION_MIDDLEWARES,
    COOKIE_SECURITY_FLAGS,
    COOKIE_SESSION_MODULE,
    COOKIE_SET_OPTIONS_POSITION,
} from '../../config/servers.ts';

function getCookiesOptions(call: TSESTree.CallExpression, source: TSESLint.SourceCode): TSESTree.Node | undefined {
    if (call.callee.type !== AST_NODE_TYPES.MemberExpression || ASTUtils.getPropertyName(call.callee) !== 'set')
        return undefined;
    const instance = getExpressionValue(call.callee.object, source);
    return instance?.type === AST_NODE_TYPES.NewExpression && getModuleName(instance.callee, source) === 'cookies'
        ? call.arguments[COOKIE_SET_OPTIONS_POSITION]
        : undefined;
}

function getCookieOptions(call: TSESTree.CallExpression, source: TSESLint.SourceCode): TSESTree.Node | undefined {
    const name = getModuleName(call.callee, source);
    if (name === COOKIE_SESSION_MODULE) return call.arguments[0];
    return SESSION_MIDDLEWARES.has(name) || name === CSRF_MODULE
        ? getOptionProperties(call.arguments[0], source).get('cookie')?.value
        : getCookiesOptions(call, source);
}

export const noInsecureCookies = createRule<[], 'flag'>({
    name: 'no-insecure-cookies',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags session, CSRF, and cookie settings that explicitly disable the `Secure` or `HttpOnly` flag.',
            why: 'Secure cookies stay on encrypted connections, and HttpOnly keeps browser scripts from reading them.',
            fix: 'Set secure and httpOnly to true. For csurf, configure cookie options explicitly instead of cookie: true.',
            example: '`session({ cookie: { secure: true, httpOnly: true } })` keeps both cookie protections enabled.',
        },
        schema: [],
        messages: { flag: 'Keep the {{flag}} cookie flag enabled.' },
    },
    create(context) {
        return {
            CallExpression(node) {
                const options = getCookieOptions(node, context.sourceCode);
                const isImplicit =
                    getModuleName(node.callee, context.sourceCode) === CSRF_MODULE &&
                    getLiteralValue(options, context.sourceCode) === true;
                const properties = getOptionProperties(options, context.sourceCode);
                for (const flag of COOKIE_SECURITY_FLAGS) {
                    const property = properties.get(flag);
                    if (isImplicit || getLiteralValue(property?.value, context.sourceCode) === false)
                        context.report({ node: property ?? node.callee, messageId: 'flag', data: { flag } });
                }
            },
        };
    },
});
