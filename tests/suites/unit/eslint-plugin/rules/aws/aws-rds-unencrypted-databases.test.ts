import { buildRuleTester } from '#tests/setup/eslint/rule-tester.ts';
import { awsRdsUnencryptedDatabases } from '#eslint-plugin/rules/aws/aws-rds-unencrypted-databases.ts';

buildRuleTester().run('aws-rds-unencrypted-databases', awsRdsUnencryptedDatabases, {
    valid: [
        "import * as rds from 'aws-cdk-lib/aws-rds';\nnew rds.DatabaseInstance(this, 'Db', { engine, storageEncrypted: true });",
        "import * as rds from 'aws-cdk-lib/aws-rds';\nnew rds.DatabaseInstance(this, 'Db', ...options);",
    ],
    invalid: [
        {
            code: "import * as rds from 'aws-cdk-lib/aws-rds';\nimport * as kms from 'aws-cdk-lib/aws-kms';\nnew rds.DatabaseInstance(this, 'a', { engine });\nnew rds.DatabaseInstance(this, 'b', { storageEncrypted: false });\nnew rds.DatabaseInstance(this, 'c', { storageEncryptionKey: new kms.Key(this, 'k') });\nnew rds.CfnDBCluster(this, 'd');\nnew rds.DatabaseCluster(this, 'e', props);",
            errors: [
                { messageId: 'omitted', line: 3, column: 37 },
                { messageId: 'unencrypted', line: 4, column: 57 },
                { messageId: 'omitted', line: 6, column: 5 },
            ],
        },
        {
            code: "import * as rds from 'aws-cdk-lib/aws-rds';\nnew rds.DatabaseInstance(this, 'Db', { storageEncrypted: undefined });",
            errors: [{ messageId: 'omitted', line: 2, column: 58 }],
        },
        {
            code: `import * as rds from 'aws-cdk-lib/aws-rds';
const config = { db: { engine, storageEncrypted: false } };
new rds.DatabaseInstance(this, 'Db', config.db);`,
            errors: [{ messageId: 'unencrypted', line: 3, column: 38 }],
        },
        {
            code: "import * as rds from 'aws-cdk-lib/aws-rds';\nnew rds.DatabaseInstance(this, 'Db', ready ? { engine, storageEncrypted: false } : { engine });",
            errors: [
                { messageId: 'unencrypted', line: 2, column: 74 },
                { messageId: 'omitted', line: 2, column: 84 },
            ],
        },
        {
            code: "import * as rds from 'aws-cdk-lib/aws-rds';\nnew rds.DatabaseInstance(this, 'Db', ready ? { engine, storageEncrypted: true } : props());",
            errors: [{ messageId: 'omitted', line: 2, column: 5 }],
        },
        {
            code: "import * as rds from 'aws-cdk-lib/aws-rds';\nnew rds.DatabaseInstance(this, 'Db', props());",
            errors: [{ messageId: 'omitted', line: 2, column: 5 }],
        },
        {
            code: `import * as rds from 'aws-cdk-lib/aws-rds';
const props = buildProps();
new rds.DatabaseInstance(this, 'Db', props);`,
            errors: [{ messageId: 'omitted', line: 3, column: 5 }],
        },
    ],
});
