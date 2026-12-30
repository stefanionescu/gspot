import { createRule } from '../../rule.ts';
import { VITEST_MOCK_RECEIVERS } from '../../config/testing.ts';
import { type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { getCalleeName, selectFramework, isFrameworkModule } from '../../libraries/testing.ts';

export const noNestedVitestMock = createRule<[], 'scope'>({
    name: 'no-nested-vitest-mock',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'Each `vi.mock()` or `vitest.mock()` call must be a separate statement at the top level of the module. The rule flags calls inside functions, blocks, or expressions.',
            why: 'Vitest moves every `vi.mock()` call to the top of the file before the imports run. A call inside a test or a condition still runs first and for every test, so it cannot mock for one test or at run time.',
            fix: 'Move the call to the top level of the module, or use `vi.doMock()` to mock at run time.',
            example:
                '`it("reads", () => { vi.mock("./store"); })` reports `scope`. Move `vi.mock("./store");` to the top of the file, or write `vi.doMock("./store")`.',
        },
        schema: [],
        messages: {
            scope: 'Move this call to module scope or replace it with vi.doMock(); vi.mock is hoisted and cannot provide runtime or per-test mocking.',
        },
    },
    create(context) {
        if (selectFramework(context, ['vitest']) === undefined) return {};
        return {
            'CallExpression[optional=false][callee.type="MemberExpression"][callee.optional=false][callee.object.type="Identifier"][callee.property.name="mock"]':
                function (call: TSESTree.CallExpression & { callee: TSESTree.MemberExpression }) {
                    const callee = getCalleeName(call.callee, context.sourceCode);
                    const isVitest =
                        callee !== undefined &&
                        VITEST_MOCK_RECEIVERS.has(callee.name) &&
                        (callee.module === undefined || isFrameworkModule(callee.module, ['vitest']));
                    const isTopLevel =
                        call.parent.type === AST_NODE_TYPES.ExpressionStatement &&
                        call.parent.parent.type === AST_NODE_TYPES.Program;
                    if (isVitest && !isTopLevel) context.report({ node: call.callee, messageId: 'scope' });
                },
        };
    },
});
