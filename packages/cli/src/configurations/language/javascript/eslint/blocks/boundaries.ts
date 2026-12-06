import { GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import { includeFolderContents } from '#cli/system/patterns.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { IMPORT_RULE_CATEGORY } from '#cli/config/configurations/shared.ts';
import { listCodePatterns } from '#cli/configurations/language/javascript/sources.ts';
import { TRPC_CONFIGURATION, JAVASCRIPT_CONFIGURATION } from '#cli/config/settings/detected.ts';

import {
    formatRefusedImport,
    listAllowedImportRules,
} from '#cli/configurations/general/structure/checks/allowed-imports.ts';
import type {
    EslintBlock,
    ScopeBoundaries,
    PlannedEslintFile,
    EslintBoundaryPolicy,
} from '#cli/types/configurations/javascript.ts';
import {
    TEMPLATE_OPEN,
    TEST_IMPORT_POLICY,
    OTHER_BOUNDARY_FILE,
    TRPC_SERVER_CATEGORY,
    TEMPLATE_OPEN_ESCAPED,
    TEST_BOUNDARY_CATEGORY,
    BOUNDARY_OWNER_TEMPLATE,
    OTHER_BOUNDARY_ELEMENTS,
    UNKNOWN_IMPORT_POLICIES,
    BOUNDARY_SOURCE_TEMPLATE,
    TRPC_SERVER_VALUE_POLICY,
    BOUNDARY_DEPENDENCY_NODES,
    BOUNDARY_DEPENDENCY_SELECTORS,
} from '#cli/config/configurations/javascript/blocks.ts';

function buildDependencyPolicies({
    importRules,
    enforceTests,
    hasFixedPolicies,
    trpcPaths,
    externals,
}: ScopeBoundaries): EslintBoundaryPolicy[] {
    const policies: EslintBoundaryPolicy[] = importRules.flatMap((rule, index) => {
        const from = { file: { categories: `${IMPORT_RULE_CATEGORY}${rule.name}` } };
        const allowed = listAllowedImportRules(importRules, index);
        const message = formatRefusedImport(
            allowed.map((name) => name.replaceAll(TEMPLATE_OPEN, () => TEMPLATE_OPEN_ESCAPED)),
            BOUNDARY_SOURCE_TEMPLATE,
            BOUNDARY_OWNER_TEMPLATE,
        );
        return [
            { from, disallow: { to: { file: { path: '**/*' } } }, message },
            {
                from,
                allow: {
                    to: { file: { categories: { anyOf: allowed.map((name) => `${IMPORT_RULE_CATEGORY}${name}`) } } },
                },
            },
        ];
    });
    // The last policy that matches an import decides. A specifier of javascript.externals passes the import rules
    // above, and the test file and tRPC policies below still apply to it.
    if (externals.length > 0) policies.push({ allow: { dependency: { source: externals } } });
    if (hasFixedPolicies) {
        const outsideModules = {
            categories: { noneOf: importRules.map(({ name }) => `${IMPORT_RULE_CATEGORY}${name}`) },
        };
        policies.push(
            ...UNKNOWN_IMPORT_POLICIES,
            { from: { file: outsideModules }, allow: { to: { file: { path: '**/*' } } } },
            { allow: { to: { file: outsideModules } } },
        );
    }
    if (trpcPaths.length > 0)
        policies.push({
            ...TRPC_SERVER_VALUE_POLICY,
            disallow: {
                ...TRPC_SERVER_VALUE_POLICY.disallow,
                to: { file: { ...TRPC_SERVER_VALUE_POLICY.disallow.to.file, path: trpcPaths } },
            },
        });
    if (enforceTests) policies.push(TEST_IMPORT_POLICY);
    return policies;
}

function buildBoundarySettings({
    importRules,
    enforceTests,
    hasFixedPolicies,
    tests,
    serverFiles,
}: ScopeBoundaries): NonNullable<EslintBlock['settings']> {
    const files: Array<{ category: string; pattern: readonly string[]; stopMatching?: boolean }> = importRules.map(
        (rule) => ({
            category: `${IMPORT_RULE_CATEGORY}${rule.name}`,
            pattern: includeFolderContents(rule.paths),
            stopMatching: true,
        }),
    );
    if (serverFiles.length > 0) files.unshift({ category: TRPC_SERVER_CATEGORY, pattern: serverFiles });
    // A test file keeps matching after the tests category, so it also belongs to the first rule whose paths match it.
    if (enforceTests) {
        files.unshift({ category: TEST_BOUNDARY_CATEGORY, pattern: tests });
        files.push(OTHER_BOUNDARY_FILE);
    }
    const settings: NonNullable<EslintBlock['settings']> = { 'boundaries/files': files };
    if (hasFixedPolicies)
        Object.assign(settings, {
            'boundaries/elements': OTHER_BOUNDARY_ELEMENTS,
            'boundaries/dependency-nodes': BOUNDARY_DEPENDENCY_NODES,
            'boundaries/additional-dependency-nodes': BOUNDARY_DEPENDENCY_SELECTORS,
        });
    return settings;
}

export function buildBoundaryBlocks(planned: Pick<PlannedEslintFile, 'session' | 'eslintFiles'>): EslintBlock[] {
    const { session, eslintFiles } = planned;
    const { settings, scopes } = session;
    const importRules = settings.import_rule;
    const javascriptScopes = scopes.filter(({ settings: scopeSettings }) =>
        scopeSettings.configurations.includes(JAVASCRIPT_CONFIGURATION),
    );
    const isEnforceTests = settings.level === 'all' && javascriptScopes.length > 0;
    const trpcScopes = scopes.filter((scope) => isConfigurationSelected([scope], TRPC_CONFIGURATION));
    const serverFiles = includeFolderContents([
        ...new Set(trpcScopes.flatMap(({ settings: scopeSettings }) => scopeSettings.tables.trpc?.server_files ?? [])),
    ]);
    const trpcPaths =
        serverFiles.length === 0
            ? []
            : trpcScopes.map(({ path }) => {
                  const folder = path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
                  return path === '' ? '**/*' : `${folder}/**/*`;
              });
    const hasFixedPolicies = trpcPaths.length > 0 || isEnforceTests;
    if (!hasFixedPolicies && importRules.length === 0) return [];
    const testFiles = [...new Set(javascriptScopes.flatMap(({ settings: scopeSettings }) => scopeSettings.test_files))];
    const tests = isEnforceTests ? includeFolderContents(listCodePatterns(testFiles)) : [];
    const externals = [
        ...new Set(
            javascriptScopes.flatMap(({ settings: scopeSettings }) => scopeSettings.tables.javascript?.externals ?? []),
        ),
    ];
    const boundaries = {
        importRules,
        tests,
        enforceTests: isEnforceTests,
        hasFixedPolicies,
        trpcPaths,
        serverFiles,
        externals,
    };
    return [
        {
            files: eslintFiles.code,
            settings: buildBoundarySettings(boundaries),
            rules: {
                'boundaries/dependencies': [
                    'error',
                    {
                        default: importRules.length > 0 ? 'disallow' : 'allow',
                        policies: buildDependencyPolicies(boundaries),
                        checkInternals: hasFixedPolicies,
                    },
                ],
            },
        },
    ];
}
