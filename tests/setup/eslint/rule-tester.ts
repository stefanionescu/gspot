import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it, describe, afterAll } from 'bun:test';
import * as parser from '@typescript-eslint/parser';
import { RuleTester } from '@typescript-eslint/rule-tester';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { TEST_RUN_FOLDER } from '#tests/setup/runner/run-folder.ts';

import {
    RULE_TESTER_ROOT,
    TYPED_RULE_FILES,
    TYPED_RULE_TSCONFIG,
    TYPED_RULE_FOLDER_PREFIX,
    RULE_TESTER_PARSER_OPTIONS,
} from '#tests/config/setup/sandboxes.ts';

// A run of only rule files may load RuleTester before Bun registers the test globals.
RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

function buildTypedRuleTester(): RuleTester {
    const root = mkdtempSync(join(tmpdir(), TYPED_RULE_FOLDER_PREFIX));
    writeFileSync(join(root, 'tsconfig.json'), TYPED_RULE_TSCONFIG);
    for (const file of TYPED_RULE_FILES) writeFileSync(join(root, file), '');
    return new RuleTester({
        languageOptions: {
            parser,
            parserOptions: { ...RULE_TESTER_PARSER_OPTIONS, project: './tsconfig.json', tsconfigRootDir: root },
        },
        settings: { gspot: { root } },
    });
}

export const ruleTester = new RuleTester({
    languageOptions: { parser, parserOptions: RULE_TESTER_PARSER_OPTIONS },
    settings: { gspot: { root: RULE_TESTER_ROOT } },
});

// The parser reads its source type only from the parser options, where the RuleTester writes `module` unless they name
// one, so this tester names its source type in both.
export const commonjsRuleTester = new RuleTester({
    languageOptions: {
        sourceType: 'commonjs',
        parser,
        parserOptions: { ...RULE_TESTER_PARSER_OPTIONS, sourceType: 'commonjs' },
    },
    settings: { gspot: { root: RULE_TESTER_ROOT } },
});

// A rule reads types only from files that a tsconfig.json includes, so this tester parses in a temporary folder that
// holds one.
export const typedRuleTester = buildTypedRuleTester();

/**
Create a temporary root with a package.json in each folder that the manifests name, for the rules that read the packages
of a file. The project service tester also reads the types of each file from the tsconfig.json that a test writes into
the root.
*/
export function createPackageRoot(manifests: Record<string, Record<string, unknown>>): {
    root: string;
    ruleTester: RuleTester;
    projectServiceRuleTester: RuleTester;
} {
    const root = mkdtempSync(join(TEST_RUN_FOLDER, 'rule-tester-'));
    for (const [folder, manifest] of Object.entries(manifests)) {
        mkdirSync(join(root, folder), { recursive: true });
        writeFileSync(join(root, folder, 'package.json'), JSON.stringify(manifest));
    }
    return {
        root,
        ruleTester: new RuleTester({
            languageOptions: { parser, parserOptions: RULE_TESTER_PARSER_OPTIONS },
            settings: { gspot: { root } },
        }),
        projectServiceRuleTester: new RuleTester({
            languageOptions: {
                parser,
                parserOptions: { ...RULE_TESTER_PARSER_OPTIONS, projectService: true, tsconfigRootDir: root },
            },
            settings: { gspot: { root } },
        }),
    };
}
