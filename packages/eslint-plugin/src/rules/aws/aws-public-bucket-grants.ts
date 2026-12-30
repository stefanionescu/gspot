import { createRule } from '../../rule.ts';
import { getExpressionValue } from '../../language/expressions.ts';
import type { CdkTarget, PublicGrant, CdkLiteralTarget } from '../../types/aws.ts';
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
    S3_DEPLOYMENT,
    CDK_PROPS_POSITION,
    GRANT_PUBLIC_ACCESS,
    ACCESS_CONTROL_PREFIX,
    PUBLIC_ACCESS_CONTROLS,
} from '../../config/aws.ts';

function getAccessLevel(source: Readonly<TSESLint.SourceCode>, control: CdkTarget): string {
    const { node } = getCdkResult(source, control.value);
    const access = node.type === AST_NODE_TYPES.MemberExpression ? getCdkName(source, node) : undefined;
    return access?.startsWith(ACCESS_CONTROL_PREFIX) === true ? access.slice(ACCESS_CONTROL_PREFIX.length) : '';
}

function listAccessGrants(
    source: Readonly<TSESLint.SourceCode>,
    props: CdkLiteralTarget,
    name: string | undefined,
): PublicGrant[] {
    const isControlled = name === S3_BUCKET || name === S3_DEPLOYMENT;
    const control = isControlled ? getCdkPropertyTarget(source, props, 'accessControl') : undefined;
    const level = control ? getAccessLevel(source, control) : '';
    return control && PUBLIC_ACCESS_CONTROLS.has(level)
        ? [{ node: control.report, messageId: 'accessLevel', data: { level } }]
        : [];
}

function listReadGrants(
    source: Readonly<TSESLint.SourceCode>,
    props: CdkLiteralTarget,
    name: string | undefined,
): PublicGrant[] {
    const read = name === S3_BUCKET ? getCdkPropertyTarget(source, props, 'publicReadAccess') : undefined;
    const value = read ? getCdkResult(source, read.value).node : undefined;
    const isPublic = value?.type === AST_NODE_TYPES.Literal && value.value === true;
    return read && isPublic ? [{ node: read.report, messageId: 'unrestricted' }] : [];
}

export const awsPublicBucketGrants = createRule<[], 'accessLevel' | 'unrestricted'>({
    name: 'aws-public-bucket-grants',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags S3 buckets and deployments with `PUBLIC_READ`, `PUBLIC_READ_WRITE`, or `AUTHENTICATED_READ` as their `accessControl` value. It also checks `publicReadAccess: true` and calls to `grantPublicAccess` on buckets.',
            why: 'Public access lets anyone on the internet, or any AWS user, read or change the objects of the bucket.',
            fix: 'Keep the default private access, and grant access to the roles that need it.',
            example:
                'The construction `new s3.Bucket(this, "Site", { publicReadAccess: true })` reports `unrestricted`. Serve the files through CloudFront with an origin access control instead.',
        },
        schema: [],
        messages: {
            accessLevel: 'Make sure that granting {{level}} access is safe here.',
            unrestricted: 'Make sure that allowing unrestricted access to the objects of this bucket is safe here.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            NewExpression(node) {
                const name = getCdkName(source, node);
                const argument = node.arguments[CDK_PROPS_POSITION];
                const literals =
                    argument && !isUnresolved(source, argument)
                        ? listLiteralTargets(source, { value: argument, report: argument })
                        : [];
                const findings = literals.flatMap((props) => [
                    ...listAccessGrants(source, props, name),
                    ...listReadGrants(source, props, name),
                ]);
                for (const finding of findings) context.report(finding);
            },
            [`CallExpression > MemberExpression.callee[computed=false][property.name="${GRANT_PUBLIC_ACCESS}"]`](
                member: TSESTree.MemberExpression,
            ) {
                const owner = getExpressionValue(member.object, source);
                const isBucket =
                    owner?.type === AST_NODE_TYPES.NewExpression && getCdkName(source, owner) === S3_BUCKET;
                if (isBucket) context.report({ node: member.property, messageId: 'unrestricted' });
            },
        };
    },
});
