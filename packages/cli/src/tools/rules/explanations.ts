import { join } from 'node:path';
import { runTool } from '#cli/tools/run.ts';
import { findTool } from '#cli/manifests/tools.ts';
import { GspotError } from '#cli/system/errors.ts';
import { realpathSync, writeFileSync } from 'node:fs';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { parseYamlFile } from '#cli/parsers/formats/yaml.ts';
import { formatOutputTail } from '#cli/system/processes/run.ts';
import { hasValePackages } from '#cli/tools/installers/vale.ts';
import { rootSettingSchemas } from '#cli/schemas/settings/file.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { findRulePage, isUnlistedRule } from '#cli/tools/rules/pages.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { readPackageRule, readMarkdownlintRule } from '#cli/tools/rules/packages.ts';
import { ruffRuleSchema, valeRuleSchema, ruffRuleListSchema } from '#cli/schemas/tools.ts';
import { listExecutablePaths, listRepositoryExecutablePaths } from '#cli/tools/programs/locate.ts';
import type { RuleToolSearch, RuleExplanation, RuleExplanationOptions } from '#cli/types/tools.ts';
import { VALE_TOOL, VALE_STYLES_PATH, VALE_RULE_IDENTIFIER, VALE_PACKAGES_MESSAGE } from '#cli/config/tools/vale.ts';

import {
    BIOME_RULE_PREFIX,
    RUFF_SUMMARY_FIELD,
    BIOME_MANIFEST_TOOL,
    ESLINT_MANIFEST_TOOL,
    SWIFTLINT_UNKNOWN_RULE,
    STYLELINT_MANIFEST_TOOL,
    SWIFTLINT_RULE_ARGUMENTS,
    SWIFTLINT_RULE_IDENTIFIER,
    SHELLCHECK_RULE_IDENTIFIER,
} from '#cli/config/tools/rules.ts';

async function readSwiftlintRule(
    root: string,
    identifier: string,
    options: RuleToolSearch,
): Promise<RuleExplanation | undefined> {
    if (!SWIFTLINT_RULE_IDENTIFIER.test(identifier)) return undefined;
    const { timeoutSeconds, help } = options;
    const { paths } = await listExecutablePaths(root, 'swiftlint', {
        folders: [],
        timeoutSeconds,
        toolCache: { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() },
        miseBinPaths: await options.readMiseBinPaths?.(),
    });
    const [path] = paths;
    if (path === undefined) throw new GspotError('tool', 'SwiftLint is not installed. Run gspot install.');
    // SwiftLint stops with a permission error on a device file, so it reads an empty regular file.
    using folder = createTemporaryFolder();
    const emptyConfig = join(folder.path, 'swiftlint.yml');
    writeFileSync(emptyConfig, '');
    const result = await runTool([path, ...SWIFTLINT_RULE_ARGUMENTS, emptyConfig, identifier], {
        cwd: root,
        timeoutSeconds,
    });
    if (result.stderr.includes(SWIFTLINT_UNKNOWN_RULE)) return undefined;
    if (result.end !== 'exited' || result.code !== 0) return { fix: help };
    const url = findRulePage('swiftlint', identifier);
    return { description: result.stdout.trim(), ...(url !== undefined && { url }) };
}

function readManifestRuleExplanation(tool: string, identifier: string): RuleExplanation | undefined {
    if (tool === 'shellcheck' && !SHELLCHECK_RULE_IDENTIFIER.test(identifier)) return undefined;
    if (
        tool === BIOME_MANIFEST_TOOL &&
        (isUnlistedRule(tool, identifier) ||
            !readConfigurations()
                .values()
                .some((configuration) =>
                    configuration.checks.some(
                        (check) =>
                            check.command?.includes(`--only=${identifier.slice(BIOME_RULE_PREFIX.length)}`) === true,
                    ),
                ))
    )
        return undefined;
    const url = findRulePage(tool, identifier);
    return url === undefined ? undefined : { url };
}

function readValeRule(root: string, identifier: string): RuleExplanation | undefined {
    if (!VALE_RULE_IDENTIFIER.test(identifier)) return undefined;
    if (!hasValePackages(root)) throw new GspotError('tool', VALE_PACKAGES_MESSAGE);
    for (const folder of [VALE_STYLES_PATH, GSPOT_PATHS.valePackages]) {
        const path = `${folder}/${identifier.replace('.', '/')}.yml`;
        const bytes = readOptionalBytes(root, path, path);
        const text = bytes === undefined ? undefined : decodeCachedText(root, bytes, path);
        if (text !== undefined) {
            const { message, link } = parseYamlFile(path, text, valeRuleSchema);
            return { description: message.replaceAll('%s', '<text>'), ...(link !== undefined && { url: link }) };
        }
    }
    return undefined;
}

async function runRuffRule(root: string, selection: string, timeoutSeconds: number): Promise<SpawnResult> {
    const [path] = listRepositoryExecutablePaths(root, 'ruff', { folders: [], toolFolderKind: 'python' });
    if (path === undefined) throw new GspotError('tool', 'Ruff is not installed in .gspot/.venv. Run gspot install.');
    return await runTool([path, 'rule', selection, '--output-format', 'json'], { cwd: root, timeoutSeconds });
}

async function readRuffRule(
    root: string,
    identifier: string,
    { timeoutSeconds, help }: RuleToolSearch,
): Promise<RuleExplanation | undefined> {
    const result = await runRuffRule(root, identifier, timeoutSeconds);
    if (result.end !== 'exited') return { fix: help };
    if (result.code !== 0) return undefined;
    const rule = parseToolOutput('Ruff', result.stdout, ruffRuleSchema);
    const url = findRulePage('ruff', rule.name);
    return {
        description: rule.summary.replaceAll(
            RUFF_SUMMARY_FIELD,
            (_, name: string | undefined = 'value') => `<${name}>`,
        ),
        explanation: rule.explanation,
        ...(url !== undefined && { url }),
    };
}

/**
Read the codes of every rule that the installed Ruff knows. A rule prefix selects Ruff rules only when one of these codes
starts with it.

@throws GspotError when Ruff is not installed, or when `ruff rule --all` does not exit 0.
*/
export async function readRuffRuleCodes(root: string, timeoutSeconds: number): Promise<string[]> {
    const result = await runRuffRule(root, '--all', timeoutSeconds);
    if (result.end !== 'exited' || result.code !== 0) {
        const exitStatus = result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
        const failure = `ruff rule --all failed (${exitStatus})`;
        const detail = formatOutputTail({ stdout: '', stderr: result.stderr }, '');
        throw new GspotError('tool', detail === '' ? `${failure}.` : `${failure}: ${detail}`);
    }
    return parseToolOutput('Ruff', result.stdout, ruffRuleListSchema).map(({ code }) => code);
}

const RULE_READERS = new Map<
    string,
    (
        root: string,
        identifier: string,
        search: RuleToolSearch,
    ) => RuleExplanation | undefined | Promise<RuleExplanation | undefined>
>([
    ['ruff', readRuffRule],
    ['markdownlint-cli2', readMarkdownlintRule],
    [VALE_TOOL, readValeRule],
    ['swiftlint', readSwiftlintRule],
    [ESLINT_MANIFEST_TOOL, (root, identifier) => readPackageRule(root, ESLINT_MANIFEST_TOOL, identifier)],
    [STYLELINT_MANIFEST_TOOL, (root, identifier) => readPackageRule(root, STYLELINT_MANIFEST_TOOL, identifier)],
]);

/**
Tell whether gspot reads this rule of this tool: through a reader of its own, or through the rule page address in its
manifest. Without either, gspot has no list of the rules to explain or to check an ignore against.
*/
export function canReadRuleExplanations(tool: string, rule: string): boolean {
    if (isUnlistedRule(tool, rule)) return false;
    if (RULE_READERS.has(tool)) return true;
    return findTool(readConfigurations().values(), tool)?.rule_url !== undefined;
}

export async function readLintRuleExplanation(
    root: string,
    tool: string,
    identifier: string,
    {
        timeoutSeconds = rootSettingSchemas.tool_timeout_seconds.parse(undefined),
        readMiseBinPaths,
        help,
    }: RuleExplanationOptions,
): Promise<RuleExplanation | undefined> {
    const readRule = RULE_READERS.get(tool);
    if (readRule === undefined) return readManifestRuleExplanation(tool, identifier);
    return await readRule(root, identifier, { timeoutSeconds, readMiseBinPaths, help });
}
