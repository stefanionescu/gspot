import { createRule } from '../../rule.ts';
import { SNS_TOPIC_CHECKS } from '../../config/aws.ts';
import { buildCdkTableVisitor } from '../../libraries/aws.ts';

export const awsSnsUnencryptedTopics = createRule<[], 'omitted'>({
    name: 'aws-sns-unencrypted-topics',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags an `sns.Topic` without a `masterKey` or an `sns.CfnTopic` without a `kmsMasterKeyId`.',
            why: 'Without a key, the messages of the topic are not encrypted at rest with a key that you control.',
            fix: 'Set `masterKey` or `kmsMasterKeyId` to a KMS key.',
            example:
                'The construction `new sns.Topic(this, "Alerts")` reports `omitted`. Use `new sns.Topic(this, "Alerts", { masterKey: key })`.',
        },
        schema: [],
        messages: {
            omitted: 'Leaving out {{property}} stores the messages of this SNS topic unencrypted. Set {{property}}.',
        },
    },
    create: (context) => buildCdkTableVisitor(context, SNS_TOPIC_CHECKS, { omitted: 'omitted', invalid: 'omitted' }),
});
