import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { prepareEslint, listLintFindings } from '#tests/setup/eslint/lint.ts';

import {
    IMPORT_RULE_FILES,
    IMPORT_RULE_TABLES,
    COMPONENT_IMPORT_CASES,
} from '#tests/config/configurations/language/javascript/boundaries.ts';

test.each(COMPONENT_IMPORT_CASES)(
    '$configuration component imports obey their import rule',
    async ({ configuration, file, opening, closing }) => {
        const path = `app/${file}`;
        await using sandbox = await testdir({
            ...IMPORT_RULE_FILES,
            'tsconfig.json': '{"compilerOptions":{"strict":true,"types":[]},"include":["**/*"]}',
            'gspot.toml': buildSandboxSettings(['typescript', configuration], { tables: IMPORT_RULE_TABLES.root }),
            [path]: `${opening}\nimport { value } from '../storage/value.js';\nconst result = value;\n${closing}\n`,
        });
        const eslint = await prepareEslint(sandbox.path);
        expect(await listLintFindings(eslint, sandbox.path, [path], ['boundaries/dependencies'])).toStrictEqual([
            { file: path, rule: 'boundaries/dependencies', line: 2 },
        ]);
    },
);
