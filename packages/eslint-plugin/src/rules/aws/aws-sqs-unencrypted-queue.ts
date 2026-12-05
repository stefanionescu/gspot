import { createRule } from '../../rule.ts';
import { SQS_QUEUE_CHECKS } from '../../config/aws.ts';
import { buildCdkTableVisitor } from '../../libraries/aws.ts';

export const awsSqsUnencryptedQueue = createRule<[], 'omitted' | 'invalid'>({
    name: 'aws-sqs-unencrypted-queue',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'Finds `new sqs.Queue` constructions that leave out `encryption` or set it to `QueueEncryption.UNENCRYPTED`, and `new sqs.CfnQueue` constructions without a `kmsMasterKeyId`.',
            why: 'An unencrypted queue stores its messages in clear text at rest.',
            fix: 'Set `encryption` to an encrypted mode, such as `QueueEncryption.KMS_MANAGED`, or set `kmsMasterKeyId`.',
            example:
                'The construction `new sqs.Queue(this, "Jobs")` reports `omitted`. Use `new sqs.Queue(this, "Jobs", { encryption: sqs.QueueEncryption.KMS_MANAGED })`.',
        },
        schema: [],
        messages: {
            omitted: 'Leaving out {{property}} stores the messages of this SQS queue unencrypted. Set {{property}}.',
            invalid: 'This SQS queue stores its messages unencrypted. Choose an encrypted {{property}}.',
        },
    },
    create: (context) => buildCdkTableVisitor(context, SQS_QUEUE_CHECKS, { omitted: 'omitted', invalid: 'invalid' }),
});
