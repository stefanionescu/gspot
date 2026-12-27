import { Linter } from 'eslint';
import { test, expect } from 'bun:test';
import plugin from '#eslint-plugin/plugin.ts';
import { ruleTester, commonjsRuleTester } from '#tests/setup/eslint/rule-tester.ts';
import { noCommentsInImports } from '#eslint-plugin/rules/comments/no-comments-in-imports.ts';

test('the default JavaScript parser keeps a comment that leads a class', () => {
    const linter = new Linter({ configType: 'flat' });
    const config: object = { plugins: { gspot: plugin }, rules: { 'gspot/no-comments-in-imports': 'error' } };
    const messages = linter.verify("import './first.js';\n// Explains the class.\nclass Sample {}", config);
    expect(messages).toStrictEqual([]);
});

ruleTester.run('no-comments-in-imports', noCommentsInImports, {
    valid: [
        "import { a } from './a';\n// @ts-expect-error The declaration is incomplete.\nimport { b } from './b';",
        "import { a } from './a';\n/* global process */\nimport { b } from '../b';",
        "import { a } from './a';\n\n// Explains the complete\n// declaration below.\nexport const b = a;",
        "// The file header.\nimport { a } from './a';\n\nexport const b = a;",
        "import { a } from './a';\n\n// TYPES\n\n/** Doc for b. */\nexport const b = a;",
        "import { a } from './a';\n\n/** Documents the required callback. */\n// eslint-enable no-unused-vars\nexport function callback(value) { return a; }",
        "import { Injectable } from './a';\n\n/** Builds greetings. */\n@Injectable()\nexport class Greeter {}",
        "import { a } from './a';\n\nconst value = 1;\n// A note between two blocks is not inside either.\nimport { b } from './b';",
        "const a = require('./a');\n// the b helper\nconst b = require('./b');",
    ],
    invalid: [
        {
            code: "// @ts-expect-error No declarations.\r\nimport a from './a';\r\n// Note\r\nimport b from './b';",
            output: null,
            errors: [{ messageId: 'comment', line: 3 }],
        },
        ...(
            [
                [
                    "import { a } from './a';\n// Explains the complete\n// import below.\nimport { c } from './c';\nexport const b = a + c;",
                    "// Explains the complete\n// import below.\nimport { a } from './a';\nimport { c } from './c';\nexport const b = a + c;",
                    undefined,
                ],
                [
                    "import { a } from './a'; // trailing\nexport const b = a;",
                    "// trailing\nimport { a } from './a';\nexport const b = a;",
                    undefined,
                ],
                [
                    "import { a } from './a';\n// the b helper\nimport { b } from './b';",
                    "// the b helper\nimport { a } from './a';\nimport { b } from './b';",
                    2,
                ],
                [
                    "import { a } from './a';\nimport { b } from './b'; // last line",
                    "// last line\nimport { a } from './a';\nimport { b } from './b';",
                    2,
                ],
                [
                    "import { a } from './a';\n/* block */\nimport { b } from './b';",
                    "/* block */\nimport { a } from './a';\nimport { b } from './b';",
                    2,
                ],
                [
                    "import {\n    a, // inside the braces\n} from './a';\nimport { b } from './b';",
                    "// inside the braces\nimport {\n    a,\n} from './a';\nimport { b } from './b';",
                    2,
                ],
            ] as const
        ).map(([code, output, line]) => ({
            code,
            output,
            errors: [{ messageId: 'comment' as const, ...(line !== undefined && { line }) }],
        })),
        {
            code: "import a from './a';\n// one\nimport b from './b';\n// two\nimport c from './c';\n",
            name: 'two misplaced comments in one block report twice',
            errors: [{ messageId: 'comment' }, { messageId: 'comment' }],
            output: [
                "// one\nimport a from './a';\nimport b from './b';\n// two\nimport c from './c';\n",
                "// one\n// two\nimport a from './a';\nimport b from './b';\nimport c from './c';\n",
            ],
        },
        {
            code: "import a from './a';\n// note\nimport b = require('./b');\n",
            name: 'a comment before an import-equals require in the block reports',
            errors: [{ messageId: 'comment' }],
            output: "// note\nimport a from './a';\nimport b = require('./b');\n",
        },
        {
            code: "import a from './a';\n// eslint rules are strict here\nimport b from './b';\n",
            name: 'a prose comment that starts with the word eslint reports',
            errors: [{ messageId: 'comment' }],
            output: "// eslint rules are strict here\nimport a from './a';\nimport b from './b';\n",
        },
        {
            code: "import { a } from './a';\n\n// The complete\n// file header.\n\n\nexport const b = a;",
            name: 'a comment after the imports that leads nothing reports without a fix',
            errors: [{ messageId: 'comment', line: 3 }],
            output: null,
        },
        {
            code: "import './a';\n//# sourceMappingURL=entry.js.map\n",
            name: 'a comment after the imports of an imports-only file stays where it is',
            errors: [{ messageId: 'comment', line: 2 }],
            output: null,
        },
    ],
});

commonjsRuleTester.run('no-comments-in-imports CommonJS', noCommentsInImports, {
    valid: [],
    invalid: [
        {
            code: "const a = require('./a');\n// the b helper\nconst b = require('./b');",
            output: "// the b helper\nconst a = require('./a');\nconst b = require('./b');",
            errors: [{ messageId: 'comment', line: 2 }],
        },
        {
            code: "require('./setup');\n// the b helper\nconst b = require('./b');",
            output: "// the b helper\nrequire('./setup');\nconst b = require('./b');",
            errors: [{ messageId: 'comment', line: 2 }],
        },
    ],
});

test.each(['/* eslint-env node */', '// eslint-disable-next-line no-console'])(
    'the comment rule permits the directive %s',
    (directive) => {
        const linter = new Linter({ configType: 'flat' });
        const config: object = {
            plugins: { gspot: plugin },
            rules: { 'gspot/no-comments-in-imports': 'error' },
        };
        const messages = linter.verify(`import a from './a';\n${directive}\nimport b from './b';`, config, {
            allowInlineConfig: false,
        });
        expect(messages).toStrictEqual([]);
    },
);

test('moving a comment cannot detach a lint directive from the first import', () => {
    const linter = new Linter({ configType: 'flat' });
    const config: object = {
        plugins: { gspot: plugin },
        rules: { 'gspot/no-comments-in-imports': 'error', 'no-unused-vars': 'error' },
    };
    const source = "// eslint-disable-next-line no-unused-vars\nimport a from './a';\n// Note\nimport './b';";
    expect(linter.verifyAndFix(source, config)).toMatchObject({
        output: source,
        fixed: false,
        messages: [{ messageId: 'comment', line: 3 }],
    });
});
