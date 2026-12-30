import { createRule } from '../../rule.ts';
import { S3_TRANSPORT_CHECKS } from '../../config/aws.ts';
import { buildCdkTableVisitor } from '../../libraries/aws.ts';

export const awsInsecureBucketTransport = createRule<[], 'omitted' | 'authorized'>({
    name: 'aws-insecure-bucket-transport',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'An `s3.Bucket` must set `enforceSSL`. The rule flags a missing setting or a value of `false`.',
            why: 'A bucket that accepts plain HTTP requests sends its objects and credentials in clear text over the network.',
            fix: 'Set `enforceSSL: true`, so that the bucket policy denies requests without TLS.',
            example:
                'The construction `new s3.Bucket(this, "Assets")` reports `omitted`. Use `new s3.Bucket(this, "Assets", { enforceSSL: true })`.',
        },
        schema: [],
        messages: {
            omitted: 'Leaving out enforceSSL lets this S3 bucket accept HTTP requests. Set enforceSSL to true.',
            authorized: 'This S3 bucket accepts HTTP requests. Set enforceSSL to true.',
        },
    },
    create: (context) =>
        buildCdkTableVisitor(context, S3_TRANSPORT_CHECKS, { omitted: 'omitted', invalid: 'authorized' }),
});
