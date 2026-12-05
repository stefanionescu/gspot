import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { testdir, createFileTree } from 'testdirs';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { packageJsonSchema } from '#cli/schemas/parsers.ts';
import { unlink, readFile, writeFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { prepareEslint, listLintFindings } from '#tests/setup/eslint/lint.ts';

import {
    IMPORT_RULE_CASES,
    IMPORT_RULE_FILES,
    IMPORT_RULE_TABLES,
} from '#tests/config/configurations/language/javascript/boundaries.ts';

test.each([...IMPORT_RULE_CASES])(
    '$level loads eslint-plugin-boundaries for $declarations import rules',
    async ({ level, declarations }) => {
        await using sandbox = await testdir();
        const settings = buildSandboxSettings(['typescript'], { level, tables: IMPORT_RULE_TABLES[declarations] });
        await createFileTree(sandbox.path, { ...IMPORT_RULE_FILES, 'gspot.toml': settings });
        const eslint = await prepareEslint(sandbox.path);
        const text = await readFile(join(sandbox.path, GSPOT_PATHS.npmProject), 'utf8');
        const { devDependencies = {} } = packageJsonSchema.parse(JSON.parse(text));
        const isEnabled = level === 'all' || declarations !== 'none';
        expect(Object.hasOwn(devDependencies, 'eslint-plugin-boundaries')).toBe(isEnabled);
        if (!isEnabled) await unlink(join(sandbox.path, 'node_modules/eslint-plugin-boundaries'));
        expect(
            await listLintFindings(
                eslint,
                sandbox.path,
                ['app/source.ts', 'apps/api/app/source.ts'],
                ['boundaries/dependencies'],
            ),
        ).toStrictEqual(
            declarations === 'none'
                ? []
                : [
                      {
                          file: declarations === 'root' ? 'app/source.ts' : 'apps/api/app/source.ts',
                          rule: 'boundaries/dependencies',
                          line: 1,
                      },
                  ],
        );
        await Promise.all(
            ['app/source.ts', 'apps/api/app/source.ts'].map((file) =>
                writeFile(
                    join(sandbox.path, file),
                    "import { value } from './value.js';\nexport const result = value;\n",
                ),
            ),
        );
        expect(
            await listLintFindings(
                eslint,
                sandbox.path,
                ['app/source.ts', 'apps/api/app/source.ts'],
                ['boundaries/dependencies'],
            ),
        ).toStrictEqual([]);
    },
);
