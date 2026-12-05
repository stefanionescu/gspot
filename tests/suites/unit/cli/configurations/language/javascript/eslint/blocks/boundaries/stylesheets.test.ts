import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { prepareEslint, listLintFindings } from '#tests/setup/eslint/lint.ts';

import {
    IMPORT_RULE_FILES,
    STYLESHEET_IMPORT_CASES,
} from '#tests/config/configurations/language/javascript/boundaries.ts';

test.each(STYLESHEET_IMPORT_CASES)(
    '$name: an import rule owns a stylesheet only when its paths match it',
    async ({ glob, findings }) => {
        const tables = `[[import_rule]]\nname = "app"\npaths = ["app/${glob}"]\n\n[[import_rule]]\nname = "styles"\npaths = ["styles/${glob}"]\n`;
        await using sandbox = await testdir({
            ...IMPORT_RULE_FILES,
            'gspot.toml': buildSandboxSettings(['typescript'], { tables }),
            'app/source.ts': "import '../styles/global.css';\nimport './source.module.css';\n",
            'app/source.module.css': '.card { color: red; }\n',
            'styles/global.css': 'a { color: red; }\n',
        });
        const eslint = await prepareEslint(sandbox.path);
        expect(
            await listLintFindings(eslint, sandbox.path, ['app/source.ts'], ['boundaries/dependencies']),
        ).toStrictEqual([...findings]);
    },
);
