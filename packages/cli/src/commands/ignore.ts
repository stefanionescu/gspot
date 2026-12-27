import { GspotError } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import type { Check } from '#cli/types/manifests.ts';
import type { CheckCode } from '#cli/types/engine.ts';
import { GLOB_EXCLUSION } from '#cli/config/system.ts';
import { mergeIgnore } from '#cli/settings/ignores.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { ignoreSchema } from '#cli/schemas/settings/file.ts';
import { buildIgnoreMatcher } from '#cli/system/patterns.ts';
import { quoteArgument } from '#cli/system/text/messages.ts';
import { assertCheckSelected } from '#cli/settings/scopes.ts';
import { EVERY_CHECK } from '#cli/config/configurations/gspot.ts';
import { RUFF_RULE_PREFIX } from '#cli/config/settings/tables.ts';
import { buildArgumentPaths } from '#cli/settings/values/paths.ts';
import { validateReason } from '#cli/settings/validation/reasons.ts';
import { readRuffRuleCodes } from '#cli/tools/rules/explanations.ts';
import { selectCheckCode } from '#cli/configurations/check-registry.ts';
import { readEditContext, writeSettingsEdit } from '#cli/commands/edits.ts';
import { findRuleNaming, readListedRuleExplanation } from '#cli/engine/rules.ts';
import { shipped, findCheck, listChecksById, assertCheckExists } from '#cli/manifests/checks.ts';
import { RULE_OPTION, PATHS_OPTION, REASON_OPTION, CHECK_ARGUMENT } from '#cli/config/commands/help.ts';
import type { EditContext, IgnoreFlags, IgnoreOptions, CommandDefinition } from '#cli/types/commands.ts';

function formatIgnoreSummary(options: IgnoreOptions, paths: string[] | undefined): string {
    const target =
        options.rule === undefined
            ? (options.check ?? EVERY_CHECK)
            : `rule ${options.rule} of ${options.check ?? EVERY_CHECK}`;
    const suffix =
        paths === undefined ? '' : ` for ${new Intl.ListFormat('en', { type: 'conjunction' }).format(paths)}`;
    return `Ignored ${target}${suffix}.`;
}

/**
Select the code of a check whose rule an ignore names, and tell whether the rule is the fingerprint of one finding. A
check with a fingerprint pattern takes a value of that pattern. A tool gives fingerprints of its own form, so any value
that names no rule of its check is the fingerprint of one finding.
*/
function selectIgnoredRuleCode(check: Check, rule: string): { code: CheckCode | undefined; isFingerprint: boolean } {
    const code = selectCheckCode(check);
    const naming = findRuleNaming(check, code);
    if (naming === undefined)
        throw new GspotError(
            'arguments',
            `gspot cannot ignore one lint rule of ${check.id}. Leave out --rule, and give --paths to ignore the check for those files.`,
        );
    if (code?.changeTargets !== undefined) {
        if (Object.hasOwn(code.changeTargets, rule))
            throw new GspotError(
                'arguments',
                `${rule} names a category. Pass the change ID from the ${check.id} finding to --rule.`,
            );
        if (Object.values(code.changeTargets).some((pattern) => pattern.test(rule)))
            return { code, isFingerprint: true };
    }
    return {
        code,
        isFingerprint: code?.fingerprint === undefined ? naming === 'fingerprint' : code.fingerprint.test(rule),
    };
}

async function assertDocumentedRule(session: Session, { check, rule }: { check: Check; rule: string }): Promise<void> {
    const { code, isFingerprint } = selectIgnoredRuleCode(check, rule);
    if ((check.tool ?? check.command?.[0]) === 'ruff' && RUFF_RULE_PREFIX.test(rule)) {
        const codes = await readRuffRuleCodes(session.root, session.settings.tool_timeout_seconds);
        if (codes.some((each) => each.startsWith(rule))) return;
        throw new GspotError(
            'arguments',
            `gspot does not know rule ${rule} of ${check.id}. Leave out --rule to ignore every rule of ${check.id}.`,
        );
    }
    if (isFingerprint) return;
    await readListedRuleExplanation(session.root, { check, code }, rule, session);
}

function assertNoCheckPaths(context: EditContext, paths: string[]): void {
    shipped.checks ??= listChecksById(readConfigurations().values());
    const checks = new Set([...shipped.checks.keys(), ...Object.keys(context.settings.commandChecks)]);
    for (const path of paths)
        if (checks.has(path)) {
            const quotedPath = quoteArgument(path);
            throw new GspotError(
                'arguments',
                `--paths ${quotedPath} names a check. Give the check as a positional argument.`,
            );
        }
}

function assertSelectorsMatch(context: EditContext, selectors: string[]): void {
    for (const selector of selectors) {
        const path = selector.replace(GLOB_EXCLUSION, '');
        const isMatched = buildIgnoreMatcher([path]);
        if (context.listing.files.every((file) => path !== '' && !isMatched(file.path))) {
            const quotedSelector = quoteArgument(selector);
            throw new GspotError(
                'arguments',
                `--paths ${quotedSelector} matches no repository file. Name an existing file, folder, or matching glob.`,
            );
        }
    }
}

/**
Read each --paths value from the current folder, then check the ignore that the arguments describe. A path that leaves
the current folder for another part of the repository is valid.
*/
function buildIgnorePaths(options: IgnoreOptions, context: EditContext): string[] | undefined {
    const paths = buildArgumentPaths(options.root, options.cwd, options.paths, { files: context.listing.files });
    const { check, rule, reason } = options;
    const valid = ignoreSchema.safeParse({ check, rule, paths, reason });
    if (!valid.success)
        throw new GspotError(
            'arguments',
            valid.error.issues.map((issue) => `--${issue.path.join('.')}: ${issue.message}`).join('\n'),
        );
    return paths;
}

async function runIgnoreCommand(options: IgnoreOptions): Promise<CommandResult> {
    const context = await readEditContext(options.root);
    const paths = buildIgnorePaths(options, context);
    const { root, file, settings, cache, listing } = context;
    assertNoCheckPaths(context, options.paths ?? []);
    if (options.check !== undefined) {
        assertCheckExists(options.check, settings.commandChecks);
        using session = await openSession(root, { settings, cache, listing });
        assertCheckSelected(session, options.check);
        const found = findCheck(options.check, settings.commandChecks);
        if (options.rule !== undefined && found !== undefined)
            await assertDocumentedRule(session, { check: found.check, rule: options.rule });
    }
    assertSelectorsMatch(context, paths ?? []);
    mergeIgnore(file.table, {
        ...(options.check !== undefined && { check: options.check }),
        ...(options.rule !== undefined && { rule: options.rule }),
        paths,
        reason: options.reason,
    });
    return await writeSettingsEdit(context, { summary: formatIgnoreSummary(options, paths) });
}

export const IGNORE_COMMAND: CommandDefinition<[string | undefined], IgnoreFlags, Omit<IgnoreOptions, 'root'>> = {
    name: 'ignore',
    arguments: [{ term: CHECK_ARGUMENT }],
    options: [{ flags: REASON_OPTION, required: true }, { flags: RULE_OPTION }, { flags: PATHS_OPTION, repeats: true }],
    checksPin: true,
    parse: ({ arguments: commandArguments, flags: { reason, rule, paths }, cwd }) => {
        const [check] = commandArguments;
        const where = check === undefined ? 'gspot ignore --reason' : `gspot ignore ${check} --reason`;
        const message = validateReason(where, reason);
        if (message !== undefined) throw new GspotError('arguments', message);
        return { cwd, check, paths, rule, reason };
    },
    run: runIgnoreCommand,
};
