import { ESLint } from 'eslint';
import { sep, join, relative } from 'node:path';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { getConfigName } from '#cli/manifests/configs.ts';
import { linkInstalledModules } from '#tests/setup/sandboxes/node-modules.ts';
import type { LintRule, LintFinding, EslintConfiguration } from '#tests/types/setup.ts';
import { writeSandboxFiles, getSandboxConfigPath } from '#tests/setup/cli/generated-files.ts';

export async function listLintFindings(
    eslint: ESLint,
    root: string,
    files: readonly string[],
    rules: readonly LintRule[],
): Promise<LintFinding[]> {
    const results = await eslint.lintFiles([...files]);
    return results
        .flatMap(({ filePath, messages }) =>
            messages
                .filter(
                    ({ ruleId, message, fatal }) =>
                        fatal === true ||
                        ruleId === null ||
                        rules.some((target) =>
                            typeof target === 'string'
                                ? target === ruleId
                                : target.rule === ruleId && message.startsWith(target.messagePrefix),
                        ),
                )
                .map(({ ruleId, line }) => {
                    const relativePath = relative(root, filePath);
                    return { file: sep === '/' ? relativePath : relativePath.split(sep).join('/'), rule: ruleId, line };
                }),
        )
        .toSorted(
            (left, right) =>
                compareText(left.file, right.file) ||
                left.line - right.line ||
                compareText(left.rule ?? '', right.rule ?? ''),
        );
}

export async function listLintMessages(eslint: ESLint, file: string, rule: string): Promise<string[]> {
    const [result] = await eslint.lintFiles([file]);
    return result!.messages
        .filter(({ ruleId, fatal }) => fatal === true || ruleId === null || ruleId === rule)
        .map(({ message }) => message);
}

export async function prepareEslint(root: string, options?: Pick<ESLint.Options, 'fix'>): Promise<ESLint> {
    runGitStep(root, ['init', '--quiet']);
    await linkInstalledModules(join(root, 'node_modules'));
    await writeSandboxFiles(root);
    using session = await openSession(root);
    const scope = session.scopes.find((scope) =>
        scope.configurations.some((configuration) =>
            configuration.configs.some((config) => getConfigName(config.file) === 'eslint'),
        ),
    )?.path;
    if (scope === undefined) throw new Error('The sandbox selects no ESLint config file.');
    return new ESLint({
        ...options,
        cwd: root,
        overrideConfigFile: join(root, getSandboxConfigPath(session, 'eslint', scope)),
    });
}

export async function readEslintRules(
    eslint: ESLint,
    files: readonly string[],
): Promise<Record<string, EslintConfiguration['rules']>> {
    return Object.fromEntries(
        await Promise.all(
            files.map(async (file) => {
                const configuration = (await eslint.calculateConfigForFile(file)) as EslintConfiguration;
                return [file, configuration.rules] as const;
            }),
        ),
    );
}
