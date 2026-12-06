import { findEnclosingFolder } from '#cli/system/paths.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { REACT_FILES } from '#cli/config/configurations/shared.ts';
import type { EslintScope, EslintBlockBuilder, ConfigurationBlocks } from '#cli/types/configurations/javascript.ts';

import {
    NEXT_RULES,
    NEXT_PACKAGE,
    NEXT_RULE_OPTIONS,
    NEXT_SERVER_FILES,
    NEXT_PAGES_FOLDERS,
} from '#cli/config/configurations/nextjs.ts';

function buildNextjsBlocks(
    scope: Pick<EslintScope, 'path' | 'eslintFiles' | 'dependencyFiles' | 'sourceFiles'>,
): ConfigurationBlocks {
    const { path, eslintFiles, dependencyFiles, sourceFiles } = scope;
    const nextProjects = dependencyFiles
        .filter((file) => file.kind === PACKAGE_JSON && file.dependencies[NEXT_PACKAGE] !== undefined)
        .map((file) => {
            const slash = file.path.lastIndexOf('/');
            return slash === -1 ? '' : file.path.slice(0, slash);
        });
    const scopePath = findEnclosingFolder(path, new Set(nextProjects)) ?? path;
    const prefix = scopePath === '' ? '' : `${scopePath}/`;
    const hasPages = sourceFiles.some((path) => NEXT_PAGES_FOLDERS.some((folder) => path.startsWith(prefix + folder)));
    return [
        {
            fields: {
                files: REACT_FILES,
                rules: {
                    '@next/next/no-html-link-for-pages': hasPages
                        ? NEXT_RULES['@next/next/no-html-link-for-pages']
                        : 'off',
                    '@next/next/no-async-client-component': NEXT_RULES['@next/next/no-async-client-component'],
                },
            },
            presets: [
                { package: '@next/eslint-plugin-next', path: 'configs.core-web-vitals', merge: 'rules' },
                { package: 'eslint-plugin-react-refresh', path: 'configs.next', merge: 'rules' },
            ],
            calls: [
                { name: 'addPlugins', args: [{ plugins: ['@next/eslint-plugin-next'] }] },
                { name: 'setRootFolder', args: [{ value: [['settings', 'next', 'rootDir']] }, { value: scopePath }] },
                { name: 'mergeRuleOptions', args: [{ value: NEXT_RULE_OPTIONS }] },
            ],
        },
        {
            fields: {
                files: NEXT_SERVER_FILES.flatMap((place) => eslintFiles.code.map((pattern) => [place, pattern])),
                rules: { 'gspot/require-server-only': NEXT_RULES['gspot/require-server-only'] },
            },
        },
    ];
}

export const NEXTJS_BLOCK_BUILDERS: Readonly<Record<string, EslintBlockBuilder>> = {
    nextjs: buildNextjsBlocks,
};
