import { ruleTester } from '#tests/setup/eslint/rule-tester.ts';
import { maxRequestSize } from '#eslint-plugin/rules/servers/max-request-size.ts';

const cases = [
    {
        name: 'Formidable with no size',
        valid: "const formidable = require('formidable');\nconst form = formidable();\nform.maxFileSize = 1000;",
        code: "const formidable = require('formidable');\nconst form = formidable();",
        errors: [{ messageId: 'unlimited' as const, line: 2 }],
    },
    {
        name: 'an oversized Formidable expression',
        valid: "const formidable = require('formidable');\nformidable({ maxFileSize: 1000 });",
        code: "const formidable = require('formidable');\nformidable({ maxFileSize: 10 * 1024 * 1024 });",
        errors: [{ messageId: 'unlimited' as const, line: 2 }],
    },
    {
        name: 'empty Formidable options',
        valid: "const formidable = require('formidable');\nformidable({ maxFileSize: 1000 });",
        code: "const formidable = require('formidable');\nformidable({});",
        errors: [{ messageId: 'unlimited' as const, line: 2 }],
    },
    {
        name: 'Multer without options',
        valid: "const multer = require('multer');\nmulter({ limits: { fileSize: 1000 } });",
        code: "const multer = require('multer');\nmulter();",
        errors: [{ messageId: 'unlimited' as const, line: 2 }],
    },
    {
        name: 'Multer with only a destination',
        valid: "const multer = require('multer');\nmulter({ limits: { fileSize: 1000 } });",
        code: "const multer = require('multer');\nmulter({ dest: 'x' });",
        errors: [{ messageId: 'unlimited' as const, line: 2 }],
    },
    {
        name: 'an oversized Multer file',
        valid: "const multer = require('multer');\nmulter({ limits: { fileSize: 1000 } });",
        code: "const multer = require('multer');\nmulter({ limits: { fileSize: 9000000 } });",
        errors: [{ messageId: 'unlimited' as const, line: 2 }],
    },
    {
        name: 'empty Multer limits',
        valid: "const multer = require('multer');\nmulter({ limits: { fileSize: 1000 } });",
        code: "const multer = require('multer');\nmulter({ limits: {} });",
        errors: [{ messageId: 'unlimited' as const, line: 2 }],
    },
    {
        name: 'the wrong body parser option',
        valid: "const bodyParser = require('body-parser');\nbodyParser.json({ limit: '1mb' });",
        code: "const bodyParser = require('body-parser');\nbodyParser.json({ limits: '5mb' });",
        errors: [{ messageId: 'unlimited' as const, line: 2 }],
    },
];

ruleTester.run('max-request-size', maxRequestSize, {
    valid: [
        ...cases.map(({ name, valid }) => ({ name: `safe ${name}`, code: valid })),
        "import multer from 'multer';\nmulter({ limits: { fileSize: 4000000 } });",
        "import formidable from 'formidable';\nformidable({ maxFileSize: 1000000 });",
        "import bodyParser from 'body-parser';\nbodyParser.json({ limit: '1mb' });",
        "import bodyParser from 'body-parser';\nbodyParser.json({ limit: config.limit });",
        "import bodyParser from 'body-parser';\nbodyParser.json({ limit: '1000' });",
        "import multer from 'multer';\nmulter({ limits: uploadLimits });",
        "import multer from 'multer';\nmulter(options);",
        "import multer from 'multer';\nmulter.memoryStorage();",
        "import formidable from 'formidable';\nconst form = formidable();\nform.maxFileSize = readLimit();",
    ],
    invalid: [
        ...cases.map(({ name, code, errors }) => ({ name, code, errors })),
        {
            code: "import formidable from 'formidable';\nlet form;\nform = formidable();",
            errors: [{ messageId: 'unlimited' }],
        },
        {
            code: "import formidable from 'formidable';\nconst form = formidable();\nform.multiples = true;",
            errors: [{ messageId: 'unlimited', line: 2 }],
        },
        {
            code: "const formidable = require('formidable');\nconst form = formidable();\nconst form2 = formidable();\nform2.maxFileSize = 1000;\nformidable({ maxFileSize: 10 * 1024 * 1024 });\nformidable({});\nconst multer = require('multer');\nmulter();\nmulter({ dest: 'x' });\nmulter({ limits: { fileSize: 9000000 } });\nmulter({ limits: {} });\nconst bodyParser = require('body-parser');\nbodyParser.json();\nbodyParser.json({ limits: '5mb' });",
            errors: [
                { messageId: 'unlimited', line: 2 },
                { messageId: 'unlimited', line: 5 },
                { messageId: 'unlimited', line: 6 },
                { messageId: 'unlimited', line: 8 },
                { messageId: 'unlimited', line: 9 },
                { messageId: 'unlimited', line: 10 },
                { messageId: 'unlimited', line: 11 },
                { messageId: 'unlimited', line: 14 },
            ],
        },
    ],
});
