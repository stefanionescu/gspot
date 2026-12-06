import { createRule } from '../../rule.ts';
import type { StorageIssue, CdkLiteralTarget } from '../../types/aws.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { KMS_KEYS, RDS_STORAGES, CDK_PROPS_POSITION, RDS_KEYED_STORAGES } from '../../config/aws.ts';

import {
    getCdkName,
    getCdkResult,
    isUnresolved,
    listLiteralTargets,
    getCdkPropertyTarget,
} from '../../libraries/aws.ts';

function hasKmsKey(source: Readonly<TSESLint.SourceCode>, props: CdkLiteralTarget): boolean {
    const key = getCdkPropertyTarget(source, props, 'storageEncryptionKey');
    const node = key && getCdkResult(source, key.value).node;
    return node?.type === AST_NODE_TYPES.NewExpression && KMS_KEYS.has(getCdkName(source, node.callee));
}

function findUnencryptedStorage(
    source: Readonly<TSESLint.SourceCode>,
    props: CdkLiteralTarget,
): StorageIssue | undefined {
    const encrypted = getCdkPropertyTarget(source, props, 'storageEncrypted');
    if (encrypted === undefined) return { node: props.report, messageId: 'omitted' };
    const { node, status } = getCdkResult(source, encrypted.value);
    if (status === 'missing') return { node: encrypted.report, messageId: 'omitted' };
    const isOff = node.type === AST_NODE_TYPES.Literal && node.value === false;
    return isOff ? { node: encrypted.report, messageId: 'unencrypted' } : undefined;
}

function isUnreadable(source: Readonly<TSESLint.SourceCode>, value: TSESTree.Node): boolean {
    const props = getCdkResult(source, value);
    const isBareName = props.status === 'found' && ASTUtils.isIdentifier(props.node);
    return (
        !isBareName &&
        (isUnresolved(source, value) || listLiteralTargets(source, { value, report: value }).length === 0)
    );
}

/**
List the storage issues of an RDS construction. Props that are left out, set to `undefined`, or give no object literal
in the file, such as `props()`, report as omitted at the construction, and so does a conditional with such a branch. A
bare name that leads to no value in the file, such as a parameter, reports nothing.
*/
function listStorageIssues(source: Readonly<TSESLint.SourceCode>, node: TSESTree.NewExpression): StorageIssue[] {
    const name = getCdkName(source, node.callee);
    if (!RDS_STORAGES.has(name)) return [];
    const argument = node.arguments[CDK_PROPS_POSITION];
    if (argument === undefined) return [{ node: node.callee, messageId: 'omitted' }];
    const { node: value } = getCdkResult(source, argument);
    const branches =
        value.type === AST_NODE_TYPES.ConditionalExpression ? [value.consequent, value.alternate] : [argument];
    const omitted: StorageIssue[] = branches.some((branch) => isUnreadable(source, branch))
        ? [{ node: node.callee, messageId: 'omitted' }]
        : [];
    const literals = isUnresolved(source, argument)
        ? []
        : listLiteralTargets(source, { value: argument, report: argument });
    const issues = literals.flatMap((literal) => {
        const isKeyEncrypted = RDS_KEYED_STORAGES.has(name) && hasKmsKey(source, literal);
        const issue = isKeyEncrypted ? undefined : findUnencryptedStorage(source, literal);
        return issue === undefined ? [] : [issue];
    });
    return [...omitted, ...issues];
}

export const awsRdsUnencryptedDatabases = createRule<[], 'omitted' | 'unencrypted'>({
    name: 'aws-rds-unencrypted-databases',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'Finds RDS database and cluster constructions that leave out `storageEncrypted` or set it to `false`, unless a KMS key or alias passed as `storageEncryptionKey` turns the encryption on.',
            why: 'An unencrypted database exposes its data to anyone who gets a copy of its storage, snapshots, or backups.',
            fix: 'Set `storageEncrypted: true`, or pass a KMS key as `storageEncryptionKey`.',
            example:
                'The construction `new rds.DatabaseInstance(this, "Db", { engine, vpc })` reports `omitted`. Add `storageEncrypted: true`.',
        },
        schema: [],
        messages: {
            omitted: 'Leaving out storageEncrypted stores this database unencrypted. Set storageEncrypted to true.',
            unencrypted: 'This database is stored unencrypted. Set storageEncrypted to true.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            NewExpression(node) {
                const isSpread = node.arguments.some(({ type }) => type === AST_NODE_TYPES.SpreadElement);
                const issues = isSpread ? [] : listStorageIssues(source, node);
                for (const issue of issues) context.report(issue);
            },
        };
    },
});
