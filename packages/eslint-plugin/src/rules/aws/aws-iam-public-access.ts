import { createRule } from '../../rule.ts';
import type { CallNode } from '../../types/plugin.ts';
import type { PolicyStatement } from '../../types/aws.ts';
import { listArgumentValues } from '../../language/expressions.ts';
import { type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { ANY_PRINCIPAL, ARN_PRINCIPAL, ANY_PRINCIPALS, JSON_PRINCIPAL_KEY } from '../../config/aws.ts';
import { getCdkName, getCdkProperty, listCdkStrings, listAllowStatements } from '../../libraries/aws.ts';

function findPublicPrincipal(
    source: Readonly<TSESLint.SourceCode>,
    policy: PolicyStatement,
): TSESTree.Node | undefined {
    const principals = getCdkProperty(source, policy.statement, policy.keys.principals);
    if (policy.keys.isJson)
        return listCdkStrings(
            source,
            principals.node.type === AST_NODE_TYPES.Literal
                ? principals
                : getCdkProperty(source, principals, JSON_PRINCIPAL_KEY),
        ).find(({ value }) => value === ANY_PRINCIPAL);
    return listArgumentValues([principals.node], source).find((element) => {
        if (element.type !== AST_NODE_TYPES.NewExpression) return false;
        const name = getCdkName(source, element.callee);
        const [arn] = element.arguments;
        return (
            ANY_PRINCIPALS.has(name) ||
            (name === ARN_PRINCIPAL && arn?.type === AST_NODE_TYPES.Literal && arn.value === ANY_PRINCIPAL)
        );
    });
}

export const awsIamPublicAccess = createRule<[], 'publicPrincipal'>({
    name: 'aws-iam-public-access',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags IAM statements that allow any principal. It recognizes `iam.StarPrincipal()`, `iam.AnyPrincipal()`, `iam.ArnPrincipal("*")`, and JSON `Principal` values of `*` or `{ AWS: "*" }`.',
            why: 'A policy that allows any principal lets every AWS account, and often anyone on the internet, use the resource.',
            fix: 'Name the accounts, roles, or services that need access as principals.',
            example:
                'The statement `new iam.PolicyStatement({ principals: [new iam.AnyPrincipal()], actions, resources })` reports `publicPrincipal`. Use `principals: [new iam.AccountPrincipal(accountId)]`.',
        },
        schema: [],
        messages: {
            publicPrincipal: 'Make sure that granting public access is safe here. Name the trusted principals.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            'NewExpression, CallExpression': function (call: CallNode) {
                const principals = listAllowStatements(source, call).map((policy) =>
                    findPublicPrincipal(source, policy),
                );
                for (const principal of principals)
                    if (principal) context.report({ node: principal, messageId: 'publicPrincipal' });
            },
        };
    },
});
