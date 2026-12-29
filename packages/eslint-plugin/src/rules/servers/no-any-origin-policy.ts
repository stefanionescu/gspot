import { createRule } from '../../rule.ts';
import type { FunctionNode } from '../../types/plugin.ts';
import { EQUALITY_OPERATORS } from '../../config/logic.ts';
import { findFunction } from '../../language/functions.ts';
import { getQualifiedName } from '../../language/modules.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

import {
    getOptionValue,
    getStaticString,
    getExpressionValue,
    listArgumentValues,
    getOptionProperties,
} from '../../language/expressions.ts';
import {
    EXPRESS_MODULE,
    SERVER_FUNCTION,
    MIDDLEWARE_METHOD,
    ALLOW_ORIGIN_HEADER,
    CROSS_ORIGIN_MODULE,
    EXPRESS_ROUTE_METHODS,
    RESPONSE_CALL_ARGUMENT_COUNT,
} from '../../config/servers.ts';

function listResponseCalls(
    source: Readonly<TSESLint.SourceCode>,
    callback: FunctionNode,
    method: string,
): TSESTree.CallExpression[] {
    const [, response] = callback.params;
    const variable = source
        .getDeclaredVariables(callback)
        .find(({ name }) => ASTUtils.isIdentifier(response) && name === response.name);
    return (variable?.references ?? []).flatMap(({ identifier }) => {
        const call = identifier.parent.parent;
        const isMethod =
            call?.type === AST_NODE_TYPES.CallExpression &&
            call.callee.type === AST_NODE_TYPES.MemberExpression &&
            call.arguments.length === RESPONSE_CALL_ARGUMENT_COUNT &&
            !call.callee.computed &&
            ASTUtils.getPropertyName(call.callee) === method;
        return isMethod ? [call] : [];
    });
}

function isOriginCompared(identifier: TSESTree.Node): boolean {
    for (let node = identifier.parent; node !== undefined && !ASTUtils.isFunction(node); node = node.parent)
        if (node.type === AST_NODE_TYPES.BinaryExpression && EQUALITY_OPERATORS.has(node.operator)) return true;
    return false;
}

function isTestedArgument(identifier: TSESTree.Node): boolean {
    let child = identifier;
    let isArgument = false;
    for (let node = identifier.parent; node !== undefined && !ASTUtils.isFunction(node); node = node.parent) {
        isArgument ||= node.type === AST_NODE_TYPES.CallExpression && node.callee !== child;
        if ('test' in node && Object.is(node.test, child)) return isArgument;
        child = node;
    }
    return false;
}

function isValidated(source: Readonly<TSESLint.SourceCode>, header: TSESTree.Node | undefined): boolean {
    if (header?.type !== AST_NODE_TYPES.Identifier) return false;
    const variable = ASTUtils.findVariable(source.getScope(header), header);
    return (
        variable?.references.some(({ identifier }) => isOriginCompared(identifier) || isTestedArgument(identifier)) ===
        true
    );
}

function isCopiedOrigin(
    source: Readonly<TSESLint.SourceCode>,
    call: TSESTree.CallExpression,
    request: string,
): boolean {
    const [name, header] = call.arguments;
    const value = getExpressionValue(header, source);
    if (value === undefined || getStaticString(name, source)?.toLowerCase() !== ALLOW_ORIGIN_HEADER) return false;
    if (value.type === AST_NODE_TYPES.CallExpression)
        return (
            source.getText(value.callee) === `${request}.header` &&
            getStaticString(value.arguments[0], source)?.toLowerCase() === 'origin'
        );
    return value.type === AST_NODE_TYPES.MemberExpression && source.getText(value) === `${request}.headers.origin`;
}

function listPermissiveServers(
    source: Readonly<TSESLint.SourceCode>,
    serverCall: TSESTree.CallExpression,
): TSESTree.Node[] {
    const callback = findFunction(serverCall.arguments[0], source);
    const calls = callback ? listResponseCalls(source, callback, 'writeHead') : [];
    return calls
        .filter((call) => {
            const origin = [...getOptionProperties(call.arguments[1], source)].find(
                ([key]) => key.toLowerCase() === ALLOW_ORIGIN_HEADER,
            )?.[1];
            return getStaticString(origin?.value, source) === '*';
        })
        .map(({ callee }) => callee);
}

function hasOpenOrigin(source: Readonly<TSESLint.SourceCode>, options: TSESTree.Node): boolean {
    const origin = getOptionValue(options, 'origin', source);
    if (origin === undefined) return true;
    return origin.value === '*' || origin.value === true;
}

function listPermissiveMiddlewares(
    source: Readonly<TSESLint.SourceCode>,
    call: TSESTree.CallExpression,
): TSESTree.Node[] {
    const middleware = listArgumentValues(call.arguments, source).find(
        (value): value is TSESTree.CallExpression =>
            value.type === AST_NODE_TYPES.CallExpression && getQualifiedName(value, source) === CROSS_ORIGIN_MODULE,
    );
    if (middleware?.arguments.length === 0) return [call];
    const options = getExpressionValue(middleware?.arguments[0], source);
    if (options?.type !== AST_NODE_TYPES.ObjectExpression) return [];
    return hasOpenOrigin(source, options) ? [call.callee] : [];
}

function listCopiedOrigins(source: Readonly<TSESLint.SourceCode>, routeCall: TSESTree.CallExpression): TSESTree.Node[] {
    const callback = findFunction(routeCall.arguments[1], source);
    const request = callback?.params[0];
    if (callback === undefined || !ASTUtils.isIdentifier(request)) return [];
    return listResponseCalls(source, callback, 'setHeader')
        .filter((call) => isCopiedOrigin(source, call, request.name) && !isValidated(source, call.arguments[1]))
        .map(({ callee }) => callee);
}

function listPermissiveNodes(source: Readonly<TSESLint.SourceCode>, call: TSESTree.CallExpression): TSESTree.Node[] {
    const name = (getQualifiedName(call.callee, source) ?? '').replace('.Router.', '.');
    const [module, method, ...members] = name.split('.');
    if (name === SERVER_FUNCTION) return listPermissiveServers(source, call);
    if (module !== EXPRESS_MODULE || members.length > 0) return [];
    if (method === MIDDLEWARE_METHOD) return listPermissiveMiddlewares(source, call);
    return EXPRESS_ROUTE_METHODS.has(method) ? listCopiedOrigins(source, call) : [];
}

export const noAnyOriginPolicy = createRule<[], 'permissive'>({
    name: 'no-any-origin-policy',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'Finds CORS policies that let any site read the responses: an `Access-Control-Allow-Origin` of `*`, the `cors` middleware with no origin or an origin of `*` or `true`, and a handler that copies the request `Origin` unchecked.',
            why: 'A permissive CORS policy lets any site read the responses that a signed-in user receives.',
            fix: 'Allow only the origins that need access: set `origin` to a list of trusted sites, and compare a request origin with that list before you send it back.',
            example:
                'The call `app.use(cors())` reports `permissive`. Use `app.use(cors({ origin: ["https://app.example.com"] }))`.',
        },
        schema: [],
        messages: { permissive: 'Allow only trusted origins in this CORS policy.' },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            CallExpression(node) {
                const found = listPermissiveNodes(source, node);
                for (const permissive of found) context.report({ node: permissive, messageId: 'permissive' });
            },
        };
    },
});
