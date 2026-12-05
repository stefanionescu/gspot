import { GspotError } from '#cli/system/errors.ts';
import type { Check } from '#cli/types/manifests.ts';
import { findToolName } from '#cli/manifests/tools.ts';
import { quoteArgument } from '#cli/system/text/quoting.ts';
import { readToolBinPaths } from '#cli/tools/programs/mise.ts';
import type { Finding, CheckCode } from '#cli/types/engine.ts';
import { OUTPUT_FORMATS } from '#cli/engine/outputs/formats.ts';
import { findUnselectedConfiguration } from '#cli/settings/scopes.ts';
import { formatUnselectedConfiguration } from '#cli/manifests/select.ts';
import type { Session, RuleExplanation, RuleExplanationOptions } from '#cli/types/tools.ts';
import { readLintRuleExplanation, canReadRuleExplanations } from '#cli/tools/rules/explanations.ts';

function rethrowForUnselectedCheck(error: unknown, check: Check, session: Session | undefined): never {
    const name = session === undefined ? undefined : findUnselectedConfiguration(session.scopes, check.id);
    if (!(error instanceof GspotError) || error.code !== 'tool' || name === undefined) throw error;
    throw new GspotError('tool', formatUnselectedConfiguration(check.id, name), { cause: error });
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
    const tool = findRuleTool(check);
    if (tool === undefined) return undefined;
    const options: RuleExplanationOptions = { help: check.help };
    if (session !== undefined) {
        options.timeoutSeconds = session.settings.tool_timeout_seconds;
        options.readMiseBinPaths = async () => {
            const { folders } = await readToolBinPaths(session);
            return folders;
        };
    }
    return await readLintRuleExplanation(root, tool, identifier, options).catch((error: unknown) =>
        rethrowForUnselectedCheck(error, check, session),
    );
}

/**
Tell whether each finding of a check names its object in a fingerprint, which the rule of an ignore can name instead of
a lint rule.
*/
export function hasFingerprints(check: Check, code: CheckCode | undefined): boolean {
    return code?.fingerprints === true || check.output.fields?.fingerprint !== undefined;
}

export function canIgnoreRule(check: Check, code: CheckCode | undefined): boolean {
    return (
        OUTPUT_FORMATS[check.output.format].canNameRules(check.output) ||
        code?.explanations !== undefined ||
        hasFingerprints(check, code)
    );
}

/**
Find the tool whose rules gspot reads: the tool of a check whose output names lint rules.
*/
export function findRuleTool(check: Check): string | undefined {
    return OUTPUT_FORMATS[check.output.format].canNameRules(check.output) ? findToolName(check) : undefined;
}

/**
Tell whether a check has a rule catalog that covers a rule: rule explanations in its code, or a tool whose rules gspot
reads. Only then can gspot explain the rule, or check it against the rules that exist.
*/
export function hasRuleExplanations(check: Check, code: CheckCode | undefined, rule: string): boolean {
    if (code?.explanations !== undefined) return true;
    const tool = findRuleTool(check);
    return tool !== undefined && canReadRuleExplanations(tool, rule);
}

/**
Build the refusal of a rule that gspot does not know. The advice, when the caller gives one, follows the refusal.
*/
export function buildUnknownRuleError(rule: string, checkId: string, advice?: string): GspotError {
    const refusal = `gspot does not know rule ${rule} of ${checkId}.`;
    return new GspotError('arguments', advice === undefined ? refusal : `${refusal} ${advice}`);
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
    return `gspot explain ${argumentsList.map((argument) => quoteArgument(argument)).join(' ')}`;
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
    if (docs === undefined) throw buildUnknownRuleError(rule, check.id);
    return docs;
}
