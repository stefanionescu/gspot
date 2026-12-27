import { ESLint } from 'eslint';
import { sep, join, relative } from 'node:path';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { getConfigName } from '#cli/manifests/configs.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { getSandboxConfigPath } from '#tests/setup/cli/generated-files.ts';
import { linkInstalledModules } from '#tests/setup/sandboxes/node-modules.ts';
import type { LintFinding, EslintConfiguration } from '#tests/types/setup.ts';

export async function listLintFindings(
    eslint: ESLint,
    root: string,
    files: readonly string[],
    rules: readonly string[],
): Promise<LintFinding[]> {
    const results = await eslint.lintFiles([...files]);
    return results
        .flatMap(({ filePath, messages }) =>
            messages
                .filter(({ ruleId, fatal }) => fatal === true || ruleId === null || rules.includes(ruleId))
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
        .filter(({ ruleId, fatal }) => fatal === true || ruleId === null || [rule].includes(ruleId))
        .map(({ message }) => message);
}

export async function prepareEslint(root: string, options?: Pick<ESLint.Options, 'fix'>): Promise<ESLint> {
    runGitStep(root, ['init', '--quiet']);
    await linkInstalledModules(join(root, 'node_modules'));
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFileSystem(root));
    using session = await openSession(root);
    const scope = session.scopes.find((each) =>
        each.configurations.some((configuration) =>
            configuration.configs.some((file) => getConfigName(file.file) === 'eslint'),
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
