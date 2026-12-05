import { runTool } from '#cli/tools/run.ts';
import { isDeepStrictEqual } from 'node:util';
import { isTable } from '#cli/system/tables.ts';
import { GspotError } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import { findText } from '#cli/system/files/reads.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { configTableSchema } from '#cli/schemas/parsers.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { parseYamlFile } from '#cli/parsers/formats/yaml.ts';
import { toolsSchema } from '#cli/schemas/settings/tools.ts';
import { buildConfigs } from '#cli/generation/configs/build.ts';
import { printedRulesSchema } from '#cli/schemas/generation.ts';
import type { ConflictingConfig } from '#cli/types/repository.ts';
import { MARKDOWNLINT_RULE_ID } from '#cli/config/settings/tables.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { listRepositoryExecutablePaths } from '#cli/tools/programs/locate.ts';
import { getConfigTarget, extractConfigName } from '#cli/manifests/configs.ts';
import { buildCarriedIgnore } from '#cli/generation/setup/carryover/ignore-files.ts';
import { MARKDOWNLINT_PRETTIER_DISABLED } from '#cli/config/configurations/markdown.ts';

import type {
    RuleState,
    RuleTable,
    CarryoverRow,
    PrintedRules,
    ComparedRules,
    CarryoverInput,
    RuleComparison,
    CarryoverSection,
    MarkdownlintConfig,
    ToolCarryoverInput,
} from '#cli/types/generation.ts';
import {
    LIMIT_RULE,
    FIRST_NUMBER,
    EMPTY_CARRYOVER,
    RULE_PRINT_FLAG,
    COMMITLINT_CHECK,
    SCRIPT_CONFIG_FILE,
    MARKDOWNLINT_CHECK,
    CARRYOVER_ROW_START,
    MARKDOWNLINT_ALIASES,
    PRINT_TIMEOUT_SECONDS,
    MARKDOWNLINT_RUNNER_FILE,
    UNREADABLE_CONFIG_MESSAGE,
    MARKDOWNLINT_RETIRED_RULES,
} from '#cli/config/generation/setup.ts';

function isWeakerRule(rule: string, user: unknown[], shipped: unknown[]): boolean {
    const value = FIRST_NUMBER.exec(JSON.stringify(user))?.[0];
    const limit = FIRST_NUMBER.exec(JSON.stringify(shipped))?.[0];
    return LIMIT_RULE.test(rule) && value !== undefined && limit !== undefined && Number(value) > Number(limit);
}

function classifyRule(rule: string, state: RuleState, shipped: RuleState | undefined): keyof ComparedRules {
    if (shipped?.on !== true) return state.on ? 'added' : 'covered';
    if (!state.on || isWeakerRule(rule, state.options, shipped.options)) return 'weakened';
    return isDeepStrictEqual(state.options, shipped.options) ? 'covered' : 'options';
}

function splitMarkdownlintTable(path: string, table: Record<string, unknown>): MarkdownlintConfig {
    if (!MARKDOWNLINT_RUNNER_FILE.test(path)) return { path, rules: table, dropped: [] };
    const { config, ...others } = table;
    return { path, rules: isTable(config) ? config : {}, dropped: Object.keys(others) };
}

function readMarkdownlintFile(root: string, path: string): MarkdownlintConfig | undefined {
    // markdownlint-cli2 runs a script config, which init does not run, so the table names it unread.
    if (SCRIPT_CONFIG_FILE.test(path)) return undefined;
    const parse = path.includes('.json') ? parseJsonFile : parseYamlFile;
    const table = tryParseFile(() => parse(path, findText(root, path) ?? '', configTableSchema));
    return table === undefined
        ? { path, rules: {}, dropped: [UNREADABLE_CONFIG_MESSAGE] }
        : splitMarkdownlintTable(path, table);
}

function parseGeneratedConfig(session: Session, name: string): Record<string, unknown> {
    const target = findConfigTarget(session, '', name);
    const generated = buildConfigs(session).files.find(({ path }) => path === target);
    return parseJsonFile(target, generated?.content ?? '{}');
}

function buildToolCarryover(input: ToolCarryoverInput): CarryoverSection {
    const { setting, check, tool, path, compared, options, dropped } = input;
    const held = Map.groupBy(
        options,
        ([rule, value]) => toolsSchema.shape[setting].safeParse({ rules: { [rule]: value } }).success,
    );
    const carried = held.get(true) ?? [];
    const row: CarryoverRow = {
        ...CARRYOVER_ROW_START,
        path,
        tool,
        covered: compared.covered,
        carried: [...carried.map(([rule]) => rule), ...compared.weakened.map((rule) => `ignore ${rule}`)],
        dropped: [...dropped, ...compared.added, ...(held.get(false) ?? []).map(([rule]) => rule)],
    };
    const rules = Object.fromEntries(carried);
    return {
        tools: carried.length === 0 ? {} : { [setting]: { rules } },
        ignore: compared.weakened.map((rule) => buildCarriedIgnore(path, { check, rule })),
        rows: [row],
    };
}

/**
Find the config of a tool in the root folder that the tool reads first. The conflicting configs follow the order of the
`replace` list of the tool, which is the order in which the tool picks a file, and then its `replace_key` files.
*/
export function findRootConfig(configs: readonly ConflictingConfig[], tool: string): ConflictingConfig | undefined {
    return configs.find((config) => config.tool === tool && !config.path.includes('/'));
}

/**
Find where gspot writes the config that `{config_file:<name>}` names, for the files of a scope.

@throws Error when no selected configuration writes the config, because the caller reads it only for a selected tool.
*/
export function findConfigTarget(session: Session, scopePath: string, name: string): string {
    const config = session.scopes
        .flatMap(({ configurations }) => configurations.flatMap(({ configs }) => configs))
        .find((each) => extractConfigName(each.file) === name);
    if (config === undefined) throw new Error(`No selected configuration writes the ${name} config.`);
    return getConfigTarget(scopePath, config, buildConfigs(session));
}

export function convertRule(value: unknown, { hasSeverity }: { hasSeverity: boolean }): RuleState {
    const [first, ...rest] = [value].flat();
    if (hasSeverity) return { on: first !== 0 && first !== 'off', options: rest };
    if (first === null || first === false) return { on: false, options: [] };
    return { on: true, options: first === true ? rest : [first, ...rest] };
}

/**
Compare the names and options of the rules of a replaced config with what gspot runs. The same rule counts as covered.
A rule that gspot runs with other options carries over, unless the options give a weaker limit. A rule that the user
turned off, or weakened, carries over as an ignore. The caller decides what happens to a rule that gspot does not run.
*/
export function compareRules(input: RuleComparison): ComparedRules {
    const groups = Map.groupBy(input.user, ([rule, state]) => classifyRule(rule, state, input.lookup(rule)));
    return {
        covered: groups.get('covered')?.length ?? 0,
        options: new Map((groups.get('options') ?? []).map(([rule, { options }]) => [rule, options])),
        weakened: (groups.get('weakened') ?? []).map(([rule]) => rule),
        added: (groups.get('added') ?? []).map(([rule]) => rule),
    };
}

export async function readPrintedRules(input: PrintedRules): Promise<RuleTable | undefined> {
    const { root, tool, search, commandArguments, hasSeverity } = input;
    const [program] = listRepositoryExecutablePaths(root, tool, search);
    if (program === undefined) return undefined;
    const printed = await runTool([program, ...commandArguments], { cwd: root, timeoutSeconds: PRINT_TIMEOUT_SECONDS });
    if (printed.code !== 0) return undefined;
    try {
        const { rules } = parseToolOutput(tool, printed.stdout, printedRulesSchema);
        return new Map(Object.entries(rules).map(([rule, value]) => [rule, convertRule(value, { hasSeverity })]));
    } catch (error) {
        if (error instanceof GspotError) return undefined;
        throw error;
    }
}

export function readMarkdownlintCarryover(input: CarryoverInput): CarryoverSection {
    const { repository, session, tools, conflictingConfigs } = input;
    const config = tools.has('markdownlint-cli2') ? findRootConfig(conflictingConfigs, 'markdownlint-cli2') : undefined;
    const found = config === undefined ? undefined : readMarkdownlintFile(repository.root, config.path);
    if (found === undefined) return EMPTY_CARRYOVER;
    const document = {
        ...Object.fromEntries(MARKDOWNLINT_PRETTIER_DISABLED.map((rule) => [rule, false])),
        ...parseGeneratedConfig(session, 'markdownlint'),
    };
    const rules = Object.entries(found.rules).map(
        ([rule, value]) => [MARKDOWNLINT_ALIASES[rule] ?? rule, value] as const,
    );
    const user: RuleTable = new Map(
        rules
            .filter(([rule]) => MARKDOWNLINT_RULE_ID.test(rule))
            .map(([rule, value]) => [rule, convertRule(value, { hasSeverity: false })]),
    );
    const compared = compareRules({
        check: MARKDOWNLINT_CHECK,
        user,
        lookup: (rule) =>
            MARKDOWNLINT_RETIRED_RULES.has(rule)
                ? undefined
                : convertRule(document[rule] ?? true, { hasSeverity: false }),
    });
    return buildToolCarryover({
        setting: 'markdownlint',
        check: MARKDOWNLINT_CHECK,
        tool: 'markdownlint-cli2',
        path: found.path,
        compared,
        options: new Map([...compared.options].map(([rule, [table]]) => [rule, table])),
        dropped: [...found.dropped, ...rules.map(([rule]) => rule).filter((rule) => !MARKDOWNLINT_RULE_ID.test(rule))],
    });
}

export async function readCommitlintCarryover(input: CarryoverInput): Promise<CarryoverSection> {
    const { repository, session, tools, conflictingConfigs } = input;
    const config = findRootConfig(conflictingConfigs, 'commitlint');
    if (config === undefined || !tools.has('commitlint')) return EMPTY_CARRYOVER;
    const user = await readPrintedRules({
        root: repository.root,
        tool: 'commitlint',
        search: { folders: [repository.root] },
        commandArguments: [RULE_PRINT_FLAG, 'json'],
        hasSeverity: true,
    });
    if (user === undefined) return EMPTY_CARRYOVER;
    const shipped = parseGeneratedConfig(session, 'commitlint')['rules'] as Record<string, readonly unknown[]>;
    const compared = compareRules({
        check: COMMITLINT_CHECK,
        user,
        lookup: (rule) => (shipped[rule] === undefined ? undefined : convertRule(shipped[rule], { hasSeverity: true })),
    });
    return buildToolCarryover({
        setting: 'commitlint',
        check: COMMITLINT_CHECK,
        tool: 'commitlint',
        path: config.path,
        compared,
        options: compared.options,
        dropped: [],
    });
}
