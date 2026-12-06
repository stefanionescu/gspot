import { GspotError } from '#cli/system/errors.ts';
import { findCheck } from '#cli/manifests/checks.ts';
import type { Check } from '#cli/types/manifests.ts';
import type { CheckCode } from '#cli/types/engine.ts';
import { PATH_PLACEHOLDER } from '#cli/config/engine.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { listRuleSettings } from '#cli/settings/rules.ts';
import { RULE_TABLES } from '#cli/config/settings/tables.ts';
import { CHECK_CODE } from '#cli/configurations/registry.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { WEAKENINGS_CHECK } from '#cli/config/settings/file.ts';
import { OUTPUT_FORMATS } from '#cli/engine/outputs/formats.ts';
import type { Session, RuleExplanation } from '#cli/types/tools.ts';
import type { Explanation, LintRuleExplanation } from '#cli/types/commands.ts';
import { checkGeneratorOutputs } from '#cli/configurations/generator-outputs.ts';
import { GENERATOR_OUTPUT_EXPLANATIONS } from '#cli/config/configurations/shared.ts';
import { findRuleNaming, hasRuleExplanations, readListedRuleExplanation } from '#cli/engine/rules.ts';
import { LINT_RULE_LABELS, IGNORE_PATHS_LABEL, IGNORE_REASON_LINE } from '#cli/config/commands/lookup.ts';

function formatRuleOptions(check: Check, code: CheckCode | undefined, identifier: string): string | undefined {
    if (!hasRuleExplanations(check, code, identifier)) return undefined;
    const owners = listRuleSettings(check.id, identifier);
    if (owners.length > 0)
        return new Intl.ListFormat('en', { type: 'disjunction' }).format(
            owners.map((setting) => `gspot set ${setting} <value>`),
        );
    const ruleTable = Object.entries(RULE_TABLES).find(([, table]) => table.check === check.id);
    if (ruleTable === undefined) return undefined;
    const [tool, { placeholder }] = ruleTable;
    const key = `tools.${tool}.rules`;
    const ruleValue = `{ ${JSON.stringify(identifier)} = ${placeholder} }`;
    const ruleExample = UNQUOTED_ARGUMENT.test(ruleValue) ? ruleValue : `'${ruleValue.replaceAll("'", "'\"'\"'")}'`;
    const quotedKey = UNQUOTED_ARGUMENT.test(key) ? key : `'${key.replaceAll("'", "'\"'\"'")}'`;
    return `gspot set ${quotedKey} ${ruleExample}`;
}

function formatLintRuleLines(facts: LintRuleExplanation): string[] {
    const { tool, rule, page } = facts;
    const pageLines = page === null ? [] : [`The tool's page: ${page}`];
    if (page === null && tool !== null) pageLines.push(`Read the ${tool} documentation for ${rule}.`);
    return [
        `${facts.check} ${rule}`,
        '',
        ...LINT_RULE_LABELS.flatMap(([key, label]) => (facts[key] === null ? [] : [`${label}: ${facts[key]}`])),
        ...(facts.explanation === null ? [] : ['', facts.explanation]),
        ...pageLines,
        '',
        IGNORE_REASON_LINE,
        `Ignore it everywhere: ${facts.turnOff.everywhere}`,
        ...(facts.turnOff.paths === null ? [] : [`${IGNORE_PATHS_LABEL}: ${facts.turnOff.paths}`]),
        ...(facts.changeOptions === null ? [] : [`Change its options: ${facts.changeOptions}`]),
    ];
}

function buildRuleDocFacts(
    docs: RuleExplanation,
    { verbose }: { verbose: boolean | undefined },
): Pick<LintRuleExplanation, 'page' | 'description' | 'why' | 'fix' | 'example' | 'explanation'> {
    const { url, description, why, fix, example } = docs;
    const explanation = verbose === true ? (docs.explanation ?? null) : null;
    return {
        page: url ?? null,
        description: description ?? null,
        why: why ?? null,
        fix: fix ?? null,
        example: example ?? null,
        explanation,
    };
}

async function readLintRuleFacts(
    root: string,
    { check, code }: { check: Check; code: CheckCode | undefined },
    identifier: string,
    { verbose, session }: { verbose?: boolean; session?: Session },
): Promise<LintRuleExplanation> {
    const tool = OUTPUT_FORMATS[check.output.format].canNameRules(check.output)
        ? (check.tool ?? check.command?.[0])
        : undefined;
    const docs = (await readListedRuleExplanation(root, { check, code }, identifier, session)) ?? { fix: check.help };
    return {
        tool: tool ?? null,
        rule: identifier,
        check: check.id,
        ...buildRuleDocFacts(docs, { verbose }),
        turnOff: {
            everywhere: formatIgnoreCommand('ignore', { check: check.id, rule: identifier }),
            paths:
                check.id === WEAKENINGS_CHECK
                    ? null
                    : formatIgnoreCommand('ignore', { check: check.id, rule: identifier, paths: [PATH_PLACEHOLDER] }),
        },
        changeOptions: formatRuleOptions(check, code, identifier) ?? null,
    };
}

/**
Read the explanation of one lint rule: its page, its description from the installed tool, and how to ignore it or
change its options. A rule of a command check gets the help of its check and the command that ignores it.

@param options.session the repository settings and tool project, when available.
@returns the explanation. A name outside the rules that gspot reads gets the help of its check.
@throws GspotError when gspot cannot name one lint rule of the check, when no shipped check and no command check has
this name, or when the check lists its rules and this is not one.
*/
export async function readRuleExplanation(
    root: string,
    checkId: string,
    identifier: string,
    options: { verbose?: boolean; session?: Session },
): Promise<Explanation> {
    const found = findCheck(checkId, options.session?.settings.commandChecks);
    if (found === undefined) throw new GspotError('arguments', `gspot does not know rule ${identifier} of ${checkId}.`);
    const code: CheckCode | undefined =
        CHECK_CODE[found.check.id] ??
        (found.check.generator_outputs === undefined
            ? undefined
            : { check: checkGeneratorOutputs, explanations: GENERATOR_OUTPUT_EXPLANATIONS });
    if (findRuleNaming(found.check, code) === undefined)
        throw new GspotError(
            'arguments',
            `gspot cannot explain one lint rule of ${checkId}. Leave out the rule to explain the whole check.`,
        );
    const facts = await readLintRuleFacts(root, { check: found.check, code }, identifier, options);
    return {
        kind: 'lint-rule',
        subject: `${checkId} ${identifier}`,
        text: `${formatLintRuleLines(facts).join('\n')}\n`,
        facts,
    };
}
