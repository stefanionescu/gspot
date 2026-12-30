import { createRule } from '../../rule.ts';
import type { CdkTarget } from '../../types/aws.ts';
import { type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

import {
    getCdkName,
    getCdkResult,
    isUnresolved,
    listLiteralTargets,
    getCdkPropertyTarget,
} from '../../libraries/aws.ts';
import {
    S3_BUCKET,
    BLOCK_ACLS_ONLY,
    CDK_PROPS_POSITION,
    BLOCK_PUBLIC_ACCESS,
    BLOCK_PUBLIC_ACCESS_KEYS,
} from '../../config/aws.ts';

function listUnblockedSettings(source: Readonly<TSESLint.SourceCode>, block: CdkTarget): TSESTree.Node[] {
    const { node } = getCdkResult(source, block.value);
    if (
        node.type !== AST_NODE_TYPES.NewExpression ||
        node.callee.type !== AST_NODE_TYPES.MemberExpression ||
        getCdkName(source, node.callee) !== BLOCK_PUBLIC_ACCESS
    )
        return [];
    const [settings] = node.arguments;
    if (settings === undefined) return [];
    const report = node === block.report ? settings : block.report;
    const literals = isUnresolved(source, settings) ? [] : listLiteralTargets(source, { value: settings, report });
    const unblocked = literals.flatMap((literal) =>
        [...BLOCK_PUBLIC_ACCESS_KEYS].flatMap((key) => {
            const setting = getCdkPropertyTarget(source, literal, key);
            const value = setting ? getCdkResult(source, setting.value).node : undefined;
            const isOff = value?.type === AST_NODE_TYPES.Literal && value.value === false;
            return setting && isOff ? [setting.report] : [];
        }),
    );
    return [...new Set(unblocked)];
}

function listBucketIssues(
    source: Readonly<TSESLint.SourceCode>,
    node: TSESTree.NewExpression,
): Array<TSESLint.ReportDescriptor<'aclsOnly' | 'public'>> {
    const argument = node.arguments[CDK_PROPS_POSITION];
    if (getCdkName(source, node) !== S3_BUCKET || argument === undefined) return [];
    const literals = isUnresolved(source, argument)
        ? []
        : listLiteralTargets(source, { value: argument, report: argument });
    return literals.flatMap((props): Array<TSESLint.ReportDescriptor<'aclsOnly' | 'public'>> => {
        const block = getCdkPropertyTarget(source, props, 'blockPublicAccess');
        if (block === undefined) return [];
        const { node: value } = getCdkResult(source, block.value);
        const isAclsOnly =
            value.type === AST_NODE_TYPES.MemberExpression && getCdkName(source, value) === BLOCK_ACLS_ONLY;
        const unblocked = listUnblockedSettings(source, block).map((setting) => ({
            node: setting,
            messageId: 'public' as const,
        }));
        return isAclsOnly ? [{ node: block.report, messageId: 'aclsOnly' }, ...unblocked] : unblocked;
    });
}

export const awsUnblockedPublicBuckets = createRule<[], 'aclsOnly' | 'public'>({
    name: 'aws-unblocked-public-buckets',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags `s3.Bucket` instances that use `BlockPublicAccess.BLOCK_ACLS_ONLY`. It also checks for `false` values of `blockPublicAcls`, `blockPublicPolicy`, `ignorePublicAcls`, or `restrictPublicBuckets` in a `BlockPublicAccess` object.',
            why: 'Without these blocks, an access list or a bucket policy can make the objects of the bucket public.',
            fix: 'Use `blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL`, or leave the option at its default.',
            example:
                'The construction `new s3.Bucket(this, "Data", { blockPublicAccess: s3.BlockPublicAccess.BLOCK_ACLS_ONLY })` reports `aclsOnly`. Use `s3.BlockPublicAccess.BLOCK_ALL`.',
        },
        schema: [],
        messages: {
            aclsOnly: 'BLOCK_ACLS_ONLY still lets a bucket policy make this S3 bucket public. Use BLOCK_ALL.',
            public: 'Turning off this public access block lets an access list or a policy make this S3 bucket public.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            NewExpression: (node) => {
                for (const issue of listBucketIssues(source, node)) context.report(issue);
            },
        };
    },
});
