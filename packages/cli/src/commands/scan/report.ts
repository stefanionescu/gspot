import { findRuleNaming } from '#cli/engine/rules.ts';
import { compareText } from '#cli/system/text/order.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { readConfigurations } from '#cli/manifests/read.ts';
import { listDistinctTools } from '#cli/manifests/tools.ts';
import { quoteArgument } from '#cli/system/text/messages.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import type { Finding, RunReport } from '#cli/types/engine.ts';
import { MISE_SHARED_FILES } from '#cli/config/repository/files.ts';
import { selectCheckCode } from '#cli/configurations/check-registry.ts';
import { buildInstallCommand } from '#cli/repository/projects/runner.ts';
import { MISE_NODE_PIN_COMMAND } from '#cli/config/repository/projects.ts';
import { nameSharedSections } from '#cli/generation/setup/carryover/sections.ts';
import { formatInitPlan, listCarryoverRows } from '#cli/generation/setup/report.ts';
import { findMiseFilePin, readRootMiseFiles } from '#cli/repository/projects/pin.ts';
import { listChecksById, shipped as shippedManifests } from '#cli/manifests/checks.ts';
import { RAN_STATUSES, PATH_PLACEHOLDER, INCOMPLETE_STATUSES } from '#cli/config/engine.ts';
import type { ScanInput, ScanReport, ScanSection, ScanCategory } from '#cli/types/commands.ts';

import {
    LINE_BREAK,
    GSPOT_FOLDER,
    NODE_PROGRAM,
    BYTES_PER_MEGABYTE,
    MILLISECONDS_PER_SECOND,
} from '#cli/config/system.ts';
import {
    SCAN_CATEGORIES,
    SCAN_NEXT_STEPS,
    SCAN_PLAN_TITLE,
    SCAN_RULES_SHOWN,
    SCAN_BUILT_IN_TOOL,
    SCAN_CODE_CATEGORY,
    SCAN_FORMAT_CHECKS,
    SCAN_NOT_RUN_TITLE,
    SCAN_COMMANDS_TITLE,
    SCAN_EXAMPLES_SHOWN,
    SCAN_LEFT_OUT_TITLE,
    SCAN_CARRYOVER_TITLE,
    SCAN_FORMATTING_TITLE,
    SCAN_NEXT_STEPS_TITLE,
} from '#cli/config/commands/setup.ts';

function selectCategory({ check }: Finding): string {
    const configuration = check.split('/', 1)[0] as string;
    const category = SCAN_CATEGORIES.find((each) => (each.configurations as readonly string[]).includes(configuration));
    return category?.name ?? SCAN_CODE_CATEGORY;
}

/**
List the rules with the most findings. A check that names no rule counts as one row with an empty rule, so its
findings show in the category that counts them.
*/
function listTopRules(findings: Finding[]): ScanCategory['rules'] {
    const groups = Map.groupBy(findings, ({ check, rule = '' }) => `${check} ${rule}`);
    return groups
        .values()
        .map((found) => {
            const [{ check, rule = '' }] = found as [Finding];
            return { check, rule, count: found.length };
        })
        .toArray()
        .toSorted((left, right) => right.count - left.count)
        .slice(0, SCAN_RULES_SHOWN);
}

function buildCategories(findings: Finding[]): ScanCategory[] {
    const groups = Map.groupBy(findings, (finding) => selectCategory(finding));
    return SCAN_CATEGORIES.flatMap(({ name }) => {
        const found = groups.get(name) ?? [];
        if (found.length === 0) return [];
        const rules = listTopRules(found);
        const [top] = rules as [ScanCategory['rules'][number], ...ScanCategory['rules']];
        const largest = found.filter(({ check, rule = '' }) => check === top.check && rule === top.rule);
        return [{ name, count: found.length, rules, examples: largest.slice(0, SCAN_EXAMPLES_SHOWN) }];
    });
}

function buildCost({ session, report, toolBytes }: ScanInput): ScanReport['cost'] {
    shippedManifests.checks ??= listChecksById(readConfigurations().values());
    const shipped = shippedManifests.checks;
    const ran = report.checks.filter(({ duration }) => duration > 0);
    const tools = Map.groupBy(ran, ({ check }) => {
        const found = shipped.get(check);
        return (found === undefined ? undefined : (found.check.tool ?? found.check.command?.[0])) ?? SCAN_BUILT_IN_TOOL;
    });
    const perTool = [...tools].map(([name, checks]) => {
        const milliseconds = checks.reduce((total, { duration }) => total + duration, 0);
        return { name, seconds: milliseconds / MILLISECONDS_PER_SECOND };
    });
    return {
        tools: listDistinctTools(session.toolConfigurations).filter(({ kind }) => kind === 'program').length,
        megabytes: Math.round(toolBytes / BYTES_PER_MEGABYTE),
        perTool: perTool.toSorted((left, right) => right.seconds - left.seconds || compareText(left.name, right.name)),
    };
}

function listChecksNotRun({ checks }: RunReport): string[] {
    const stopped = checks.filter(({ status }) => INCOMPLETE_STATUSES.has(status));
    return [...Map.groupBy(stopped, ({ note = '' }) => note)].map(([note, group]) => {
        const names = [...new Set(group.map(({ check }) => check))];
        const hidden = names.length - SCAN_RULES_SHOWN;
        const more = hidden > 0 ? ` and ${String(hidden)} more` : '';
        return `${names.slice(0, SCAN_RULES_SHOWN).join(', ')}${more}: ${note}`.trim();
    });
}

function listPinCommands({ pinPath, session }: ScanInput['planned']): string[] {
    if (pinPath === undefined) return [];
    const { name, installCommand } = session.startRunner;
    const add = buildInstallCommand(installCommand, cliPackage.name, cliPackage.version);
    // Without a pin, mise can start gspot with an older system version of Node.js.
    if (
        name === 'mise' &&
        findMiseFilePin(readRootMiseFiles(session.root, MISE_SHARED_FILES), [NODE_PROGRAM]) === undefined
    )
        return [MISE_NODE_PIN_COMMAND, add];
    return [add];
}

function listNextSteps(planned: ScanInput['planned'], options: ScanInput['options']): string[] {
    const init = [planned.session.startRunner.command, 'init'];
    if (options?.template !== undefined) init.push('--from', quoteArgument(options.template.file));
    if (options?.configurations !== undefined) init.push('--configurations', options.configurations.join(','));
    if (options?.level !== undefined) init.push('--level', options.level);
    return [...listPinCommands(planned), init.join(' '), ...SCAN_NEXT_STEPS];
}

function formatExample({ file, line, check, rule, message }: Finding): string {
    const place = line === undefined ? file : `${file}:${String(line)}`;
    const name = rule === undefined || rule === check ? check : `${check} ${rule}`;
    const text = message.split(LINE_BREAK).map((line) => line.trim());
    return [place, name, text.join(' ')].filter((field) => field !== '').join('  ');
}

function canIgnoreRule({ check, rule }: ScanCategory['rules'][number]): boolean {
    shippedManifests.checks ??= listChecksById(readConfigurations().values());
    const found = rule === '' ? undefined : shippedManifests.checks.get(check)?.check;
    if (found === undefined) return false;
    const code = selectCheckCode(found);
    return findRuleNaming(found, code) !== undefined;
}

function formatRuleRows(rules: ScanCategory['rules']): string[] {
    const [largest] = rules;
    if (largest === undefined) return [];
    const { check, rule } = largest;
    return [
        ...rules.map((each) => {
            const findings = `${String(each.count)} finding${each.count === 1 ? '' : 's'}`;
            return `${[each.check, each.rule].join(' ').trimEnd()}  ${findings}`;
        }),
        canIgnoreRule(largest)
            ? `To leave a rule out: ${formatIgnoreCommand('ignore', { check, rule })}`
            : `To leave files out: ${formatIgnoreCommand('ignore', { check, paths: [PATH_PLACEHOLDER] })}`,
    ];
}

function formatTotals({ totals }: ScanReport): string {
    const findings = `${String(totals.findings)} finding${totals.findings === 1 ? '' : 's'}`;
    const flaggedFiles = `${String(totals.filesFlagged)} file${totals.filesFlagged === 1 ? '' : 's'}`;
    const found = `${findings} in ${flaggedFiles}`;
    const files = `${String(totals.files)} file${totals.files === 1 ? '' : 's'}`;
    const checks = `${String(totals.checks)} check${totals.checks === 1 ? '' : 's'}`;
    const read = `${files} with ${checks}`;
    return `Checked ${read} in ${totals.seconds.toFixed(1)}s: ${found}.`;
}

function listSections(report: ScanReport): ScanSection[] {
    const { categories, filesToFormat, notRun, leftOut, cost, plan, settingsText, nextSteps } = report;
    const verb = filesToFormat === 1 ? 'differs' : 'differ';
    const files = `${String(filesToFormat)} file${filesToFormat === 1 ? '' : 's'}`;
    const carryover = listCarryoverRows(plan.carryover).map(({ path, note }) => `${path}  ${note}`);
    return [
        {
            title: `Preview at level ${plan.level}`,
            rows: [plan.configurations.map(({ configuration }) => configuration).join(', ')],
        },
        ...categories.map(({ name, count, rules, examples }) => ({
            title: `${name}: ${String(count)} finding${count === 1 ? '' : 's'}`,
            rows: [...formatRuleRows(rules), ...examples.map((finding) => formatExample(finding))],
        })),
        {
            title: SCAN_FORMATTING_TITLE,
            rows: [`${files} ${verb} from the format that gspot uses.`],
        },
        ...(notRun.length === 0 ? [] : [{ title: SCAN_NOT_RUN_TITLE, rows: notRun }]),
        ...(leftOut.length === 0 ? [] : [{ title: SCAN_LEFT_OUT_TITLE, rows: leftOut }]),
        {
            title: `Cost: ${String(cost.tools)} tool${cost.tools === 1 ? '' : 's'}, ${String(cost.megabytes)} MB in ${GSPOT_FOLDER}/. Each time adds up the scopes of a tool, which run side by side.`,
            rows: cost.perTool.map(({ name, seconds }) => `${name}  ${seconds.toFixed(1)}s`),
        },
        ...(plan.lintCommands.length === 0
            ? []
            : [
                  {
                      title: SCAN_COMMANDS_TITLE,
                      rows: plan.lintCommands.map(
                          ({ file, line, command, fix }) => `${file}:${String(line)}  ${command}  ${fix}`,
                      ),
                  },
              ]),
        ...(carryover.length === 0 ? [] : [{ title: SCAN_CARRYOVER_TITLE, rows: carryover }]),
        {
            title: SCAN_PLAN_TITLE,
            rows: formatInitPlan({ ...plan, lintCommands: [], carryover: [] }, settingsText)
                .trimEnd()
                .split('\n'),
        },
        { title: SCAN_NEXT_STEPS_TITLE, rows: nextSteps },
    ];
}

export function buildScanReport(input: ScanInput): ScanReport {
    const { planned, report } = input;
    const findings = report.checks.flatMap((check) => check.findings);
    const formatting = findings.filter(({ check }) => SCAN_FORMAT_CHECKS.has(check));
    return {
        totals: {
            files: planned.session.repository.files.length,
            checks: new Set(report.checks.filter(({ status }) => RAN_STATUSES.has(status)).map(({ check }) => check))
                .size,
            findings: findings.length,
            filesFlagged: new Set(findings.map(({ file }) => file).filter((file) => file !== '')).size,
            seconds: report.duration / MILLISECONDS_PER_SECOND,
        },
        categories: buildCategories(findings.filter(({ check }) => !SCAN_FORMAT_CHECKS.has(check))),
        filesToFormat: new Set(formatting.map(({ file }) => file)).size,
        notRun: listChecksNotRun(report),
        leftOut: input.leftOut,
        cost: buildCost(input),
        plan: {
            ...planned.plan,
            carryover: [
                // A shared file holds a config of each tool, so a rule row replaces only the row of its own tool.
                ...planned.plan.carryover.filter(({ path, tool }) =>
                    input.ruleRows.every((row) => row.path !== path || row.tool !== tool),
                ),
                ...nameSharedSections(input.ruleRows, planned.detection.repositorySetup.conflictingConfigs),
            ],
        },
        settingsText: planned.settingsText,
        nextSteps: listNextSteps(planned, input.options),
        checks: report.checks,
    };
}

export function formatScanText(report: ScanReport): string {
    const sections = listSections(report).flatMap(({ title, rows }) => [
        title,
        ...rows.map((row) => (row === '' ? '' : `  ${row}`)),
        '',
    ]);
    return `${[formatTotals(report), '', ...sections].join('\n').trimEnd()}\n`;
}
