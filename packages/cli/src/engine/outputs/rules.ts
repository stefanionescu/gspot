import { GspotError } from '#cli/system/errors.ts';
import type { Check } from '#cli/types/manifests.ts';
import { findToolName } from '#cli/manifests/tools.ts';
import { quoteArgument } from '#cli/system/text/quoting.ts';
import type { Finding, CheckCode } from '#cli/types/engine.ts';
import { OUTPUT_FORMATS } from '#cli/engine/outputs/formats.ts';
import { canReadRuleExplanations } from '#cli/tools/rules/explanations.ts';

/**
Tell whether each finding of a check names its object in a fingerprint, which the rule of an ignore can name instead of
a lint rule.
*/
export function hasFingerprints(check: Check, code: CheckCode | undefined): boolean {
    return code?.fingerprints === true || check.output.fields?.fingerprint !== undefined;
}

export function canIgnoreRule(check: Check, code: CheckCode | undefined): boolean {
    return (
        OUTPUT_FORMATS[check.output.format].namesRules(check.output) ||
        code?.explanations !== undefined ||
        hasFingerprints(check, code)
    );
}

/**
Find the tool whose rules gspot reads: the tool of a check whose output names lint rules.
*/
export function findRuleTool(check: Check): string | undefined {
    return OUTPUT_FORMATS[check.output.format].namesRules(check.output) ? findToolName(check) : undefined;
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

export function buildUnknownRuleError(rule: string, checkId: string): GspotError {
    return new GspotError('arguments', `gspot does not know rule ${rule} of ${checkId}.`);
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
