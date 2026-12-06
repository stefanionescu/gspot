import { isUtf8 } from 'node:buffer';
import { listToolNames } from '#cli/manifests/tools.ts';
import { CONFIG_PLACEHOLDER } from '#cli/config/engine.ts';
import { findEnclosingFolder } from '#cli/system/paths.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import type { RuleRead, CarryoverRow, InitPlanning } from '#cli/types/generation.ts';
import { compareRules, readPrintedRules, findConfigTarget } from '#cli/generation/setup/carryover/rules.ts';

import {
    RULE_PRINT_FLAG,
    IGNORE_FILE_NAME,
    PRINTED_RULE_TOOLS,
    CARRYOVER_ROW_START,
    IGNORE_REASON_START,
    NOT_COMPARED_MESSAGE,
    OTHER_CONFIG_MESSAGE,
} from '#cli/config/generation/setup.ts';

/**
Read the rules that the ESLint and Stylelint of the repository resolve. Call this before init replaces their configs.
For the sample, each tool reads the nearest config above it, and there the first in the order of its manifest, keys
included, which is the order in which the tool looks for one. The read names the other configs of that folder, whose
rules it does not hold. A config of another folder gets no row, because the tool reads it for other files. The gspot
arguments of the read name the config that gspot writes for the scope of the sample.
*/
export async function readUserRules(planning: InitPlanning): Promise<RuleRead[]> {
    const { detection, session } = planning;
    const { root, repository, toolConfigurations } = session;
    const tools = listToolNames(toolConfigurations);
    const reads = PRINTED_RULE_TOOLS.flatMap((definition) => {
        const sample = repository.files.find(({ path }) => definition.sample.test(path))?.path;
        if (sample === undefined || !tools.has(definition.tool)) return [];
        const configs = detection.repositorySetup.conflictingConfigs
            .filter(({ tool, path }) => tool === definition.tool && !IGNORE_FILE_NAME.test(path))
            .map(({ path }) => {
                const slash = path.lastIndexOf('/');
                return { path, folder: slash === -1 ? '' : path.slice(0, slash) };
            });
        const folder = findEnclosingFolder(sample, new Set(configs.map((each) => each.folder)));
        const [config, ...others] = configs.filter((each) => each.folder === folder);
        if (config === undefined) return [];
        const { path } = config;
        const scopePath = selectScopePath(sample, session.scopes);
        const gspotArguments = definition.gspotArguments.map((argument) =>
            argument.replaceAll(CONFIG_PLACEHOLDER, (_placeholder, name: string) =>
                findConfigTarget(session, scopePath, name),
            ),
        );
        const bytes = readOptionalBytes(root, path, path);
        return [
            {
                definition: { ...definition, gspotArguments },
                path,
                others: others.map((other) => other.path),
                text: bytes !== undefined && isUtf8(bytes) ? bytes.toString('utf8') : '',
                sample,
            },
        ];
    });
    return await Promise.all(
        reads.map(async (read) => ({
            ...read,
            user: await readPrintedRules({
                root,
                tool: read.definition.tool,
                search: { folders: [root] },
                commandArguments: [RULE_PRINT_FLAG, read.sample],
                hasSeverity: read.definition.hasSeverity,
            }),
        })),
    );
}

/**
Compare the rules of each replaced config with the rules that the installed tools of gspot resolve. The printed rules
hold the shared configs that the file extends, so only a rule that the file itself names counts: a rule that a shared
config turns off is not the user's choice, and needs no reason. Each other config of a tool gets a row that names the
config the tool read.
*/
export async function compareInstalledRules(root: string, reads: RuleRead[]): Promise<CarryoverRow[]> {
    const unread = reads.flatMap(({ definition: { tool }, path: read, others }) =>
        others.map((path): CarryoverRow => ({
            ...CARRYOVER_ROW_START,
            path,
            tool,
            dropped: [OTHER_CONFIG_MESSAGE.replace('<tool>', () => tool).replace('<path>', () => read)],
        })),
    );
    const compared = await Promise.all(
        reads.map(async ({ definition, path, text, sample, user: printed }): Promise<CarryoverRow> => {
            const user =
                printed &&
                new Map(
                    [...printed].filter(([rule]) => {
                        const escapedRule = rule.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
                        return new RegExp(String.raw`(?:^|[^\w@/-])${escapedRule}(?:[^\w/-]|$)`, 'mu').test(text);
                    }),
                );
            const { tool, check, hasSeverity, gspotArguments } = definition;
            const shipped = await readPrintedRules({
                root,
                tool,
                search: { folders: [], toolFolderKind: 'npm' },
                commandArguments: [...gspotArguments, RULE_PRINT_FLAG, sample],
                hasSeverity,
            });
            if (user === undefined || shipped === undefined)
                return { ...CARRYOVER_ROW_START, path, tool, dropped: [NOT_COMPARED_MESSAGE] };
            const compared = compareRules({ check, user, lookup: (rule) => shipped.get(rule) });
            const prefixes = new Set(shipped.keys().map((rule) => rule.slice(0, rule.lastIndexOf('/') + 1)));
            const added = Map.groupBy(
                compared.added,
                (rule) => rule.includes('/') && !prefixes.has(rule.slice(0, rule.lastIndexOf('/') + 1)),
            );
            return {
                ...CARRYOVER_ROW_START,
                path,
                tool,
                covered: compared.covered,
                differing: [...compared.options].map(([rule, options]) => `${rule} ${JSON.stringify(options)}`),
                // The command writes the same [[ignore]] record that init carries from the replaced config.
                reasons: compared.weakened.map((rule) =>
                    formatIgnoreCommand('ignore', { check, rule, reason: `${IGNORE_REASON_START} ${path}.` }),
                ),
                plugins: (added.get(true) ?? []).map((rule) => `${rule} ${JSON.stringify(user.get(rule)?.options)}`),
                commandChecks: added.get(false) ?? [],
            };
        }),
    );
    return [...compared, ...unread];
}
