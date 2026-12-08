import { GspotError } from '#cli/system/errors.ts';
import type { Check } from '#cli/types/manifests.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { readToolBinPaths } from '#cli/tools/programs/mise.ts';
import type { Finding, CheckCode } from '#cli/types/engine.ts';
import { OUTPUT_FORMATS } from '#cli/engine/outputs/formats.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { shipped, listChecksById } from '#cli/manifests/checks.ts';
import type { Session, RuleExplanation, RuleExplanationOptions } from '#cli/types/tools.ts';
import { readLintRuleExplanation, canReadRuleExplanations } from '#cli/tools/rules/explanations.ts';

function findUnselectedOwner(check: Check, session: Session | undefined): string | undefined {
    if (session === undefined) return undefined;
    shipped.checks ??= listChecksById(readConfigurations().values());
    const owner = shipped.checks.get(check.id)?.configuration.name;
    return owner === undefined || isConfigurationSelected(session.scopes, owner) ? undefined : owner;
}

function rethrowForUnselectedCheck(error: unknown, check: Check, session: Session | undefined): never {
    const name = findUnselectedOwner(check, session);
    if (!(error instanceof GspotError) || error.code !== 'tool' || name === undefined) throw error;
    throw new GspotError('tool', `${check.id} belongs to ${name}, which no scope selects. Run gspot add ${name}.`, {
        cause: error,
    });
}

function buildRuleExplanationOptions(check: Check, session: Session | undefined): RuleExplanationOptions {
    const options: RuleExplanationOptions = { help: check.help };
    if (session !== undefined) {
        options.timeoutSeconds = session.settings.tool_timeout_seconds;
        options.readMiseBinPaths = async () => {
            const { paths } = await readToolBinPaths(session);
            return paths;
        };
    }
    return options;
}

async function readCheckRuleExplanation(
    root: string,
    { check, code }: { check: Check; code: CheckCode | undefined },
    identifier: string,
    session?: Session,
): Promise<RuleExplanation | undefined> {
    const explanations = code?.explanations;
    if (explanations !== undefined)
        return Object.hasOwn(explanations, identifier) ? explanations[identifier] : undefined;
    const tool = OUTPUT_FORMATS[check.output.format].canNameRules(check.output)
        ? (check.tool ?? check.command?.[0])
        : undefined;
    if (tool === undefined) return undefined;
    return await readLintRuleExplanation(root, tool, identifier, buildRuleExplanationOptions(check, session)).catch(
        (error: unknown) => rethrowForUnselectedCheck(error, check, session),
    );
}

/**
Find what a finding of a check names that the rule of an ignore can name. Each finding of a check with fingerprints names
its object in one, which an ignore names instead of a lint rule. The findings of a check whose tool output names rules,
or whose code explains its rules, name a rule.

@returns `undefined` when no finding of the check can name a rule.
*/
export function findRuleNaming(check: Check, code: CheckCode | undefined): 'fingerprint' | 'rule' | undefined {
    if (code?.fingerprint !== undefined || check.output.fields?.fingerprint !== undefined) return 'fingerprint';
    if (OUTPUT_FORMATS[check.output.format].canNameRules(check.output) || code?.explanations !== undefined)
        return 'rule';
    return undefined;
}

/**
Tell whether a check has a rule catalog that covers a rule: rule explanations in its code, or a tool whose rules gspot
reads. Only then can gspot explain the rule, or check it against the rules that exist.
*/
export function hasRuleExplanations(check: Check, code: CheckCode | undefined, rule: string): boolean {
    if (code?.explanations !== undefined) return true;
    const tool = OUTPUT_FORMATS[check.output.format].canNameRules(check.output)
        ? (check.tool ?? check.command?.[0])
        : undefined;
    return tool !== undefined && canReadRuleExplanations(tool, rule);
}

export function formatExplainCommand(
    finding: Pick<Finding, 'rule'>,
    check: Check,
    code: CheckCode | undefined,
): string {
    const argumentsList = [check.id];
    if (
        finding.rule !== undefined &&
        hasRuleExplanations(check, code, finding.rule) &&
        (code?.explanations === undefined || Object.hasOwn(code.explanations, finding.rule))
    )
        argumentsList.push(finding.rule);
    const quotedArguments = argumentsList
        .map((argument) => (UNQUOTED_ARGUMENT.test(argument) ? argument : `'${argument.replaceAll("'", "'\"'\"'")}'`))
        .join(' ');
    return `gspot explain ${quotedArguments}`;
}

/**
Read the explanation of a rule from the rule catalog of its check.

@returns `undefined` when the check has no rule catalog that covers the rule.
@throws GspotError when the catalog does not hold the rule.
*/
export async function readListedRuleExplanation(
    root: string,
    { check, code }: { check: Check; code: CheckCode | undefined },
    rule: string,
    session?: Session,
): Promise<RuleExplanation | undefined> {
    if (!hasRuleExplanations(check, code, rule)) return undefined;
    const docs = await readCheckRuleExplanation(root, { check, code }, rule, session);
    if (docs === undefined) throw new GspotError('arguments', `gspot does not know rule ${rule} of ${check.id}.`);
    return docs;
}
