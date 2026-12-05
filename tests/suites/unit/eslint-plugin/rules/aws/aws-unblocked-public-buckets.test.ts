import { buildRuleTester } from '#tests/setup/eslint/rule-tester.ts';
import { awsUnblockedPublicBuckets } from '#eslint-plugin/rules/aws/aws-unblocked-public-buckets.ts';

buildRuleTester().run('aws-unblocked-public-buckets', awsUnblockedPublicBuckets, {
    valid: [
        "import * as s3 from 'aws-cdk-lib/aws-s3';\nnew s3.Bucket(this, 'Data', { blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL });",
    ],
    invalid: [
        {
            code: "import * as s3 from 'aws-cdk-lib/aws-s3';\nnew s3.Bucket(this, 'a', { blockPublicAccess: s3.BlockPublicAccess.BLOCK_ACLS_ONLY });\nnew s3.Bucket(this, 'b', { blockPublicAccess: new s3.BlockPublicAccess({ blockPublicAcls: false, blockPublicPolicy: true, restrictPublicBuckets: false }) });",
            errors: [
                { messageId: 'aclsOnly', line: 2, column: 47 },
                { messageId: 'public', line: 3, column: 91 },
                { messageId: 'public', line: 3, column: 146 },
            ],
        },
        {
            code: "import * as s3 from 'aws-cdk-lib/aws-s3';\nconst block = { blockPublicAccess: s3.BlockPublicAccess.BLOCK_ACLS_ONLY };\nnew s3.Bucket(this, 'a', { ...block });",
            errors: [{ messageId: 'aclsOnly', line: 3, column: 26 }],
        },
        {
            code: `import * as s3 from 'aws-cdk-lib/aws-s3';
const block = new s3.BlockPublicAccess({ blockPublicAcls: false, restrictPublicBuckets: false });
new s3.Bucket(this, 'a', { blockPublicAccess: block });
new s3.Bucket(this, 'b', { blockPublicAccess: block });`,
            errors: [
                { messageId: 'public', line: 3, column: 47 },
                { messageId: 'public', line: 4, column: 47 },
            ],
        },
    ],
});
