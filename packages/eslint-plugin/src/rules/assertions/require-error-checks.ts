import { createRule } from '../../rule.ts';
import { listBodyNodes } from '../../language/syntax.ts';
import { MOCHA_CONSTRUCTS } from '../../config/testing.ts';
import { getChaiChain } from '../../libraries/assertions.ts';
import { hasEnclosingTestCall } from '../../libraries/testing.ts';
import { ASTUtils, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

export const requireErrorChecks = createRule<[], 'errorType' | 'ignoredError'>({
    name: 'require-error-checks',
    meta: {
        defaultOptions: [],
        type: 'suggestion',
        docs: {
            level: 'recommended',
            description:
                'In Mocha suites, tests, and hooks, Chai `expect(...).to.throw()` and `should.throw()` assertions must identify an error more specific than `Error`. The rule also flags an unused `catch` parameter in a block that calls `done`.',
            why: 'Any error passes an assertion that expects just an error, so a test written for one failure also passes on a typo or a crash.',
            fix: 'Name the error type or its message in the assertion, and pass the caught error to `done(error)` or check it.',
            example:
                '`expect(run).to.throw();` reports `errorType`. Write `expect(run).to.throw(RangeError, "negative amount");`.',
        },
        schema: [],
        messages: {
            errorType: 'Assert a more concrete error type, or assert the message of the error.',
            ignoredError: 'Pass the error to "done(error)", or check the error further.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            'CallExpression[callee.type="MemberExpression"][callee.property.name="throw"]': function (
                call: TSESTree.CallExpression & { callee: TSESTree.MemberExpression },
            ) {
                const [first, ...rest] = call.arguments;
                const isVague =
                    first === undefined ||
                    (rest.length === 0 && ASTUtils.isIdentifier(first) && first.name === 'Error');
                const isPositive = getChaiChain(call.callee.object)?.names.includes('not') === false;
                if (
                    isVague &&
                    isPositive &&
                    hasEnclosingTestCall(call, source, ({ name }) => MOCHA_CONSTRUCTS.has(name))
                )
                    context.report({ node: call.callee.property, messageId: 'errorType' });
            },
            'CatchClause[param.type="Identifier"]': function (
                node: TSESTree.CatchClause & { param: TSESTree.Identifier },
            ) {
                const isDoneCalled = listBodyNodes(node.body, source).some(
                    (each) =>
                        each.type === AST_NODE_TYPES.CallExpression &&
                        ASTUtils.isIdentifier(each.callee) &&
                        each.callee.name === 'done',
                );
                const error = ASTUtils.findVariable(source.getScope(node.body), node.param);
                if (
                    isDoneCalled &&
                    error?.references.length === 0 &&
                    hasEnclosingTestCall(node, source, ({ name }) => MOCHA_CONSTRUCTS.has(name))
                )
                    context.report({ node: node.param, messageId: 'ignoredError' });
            },
        };
    },
});
