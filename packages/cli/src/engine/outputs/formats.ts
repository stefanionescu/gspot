import { stripVTControlCharacters } from 'node:util';
import type { ToolFolders } from '#cli/types/tools.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import type { CheckOutput } from '#cli/types/manifests.ts';
import { parseJsonFindings } from '#cli/engine/outputs/json.ts';
import { parseKnipFindings } from '#cli/engine/outputs/knip.ts';
import { parseValeFindings } from '#cli/engine/outputs/vale.ts';
import { parseTyposFindings } from '#cli/engine/outputs/typos.ts';
import { parseSemgrepFindings } from '#cli/engine/outputs/semgrep.ts';
import { parseOsvScannerFindings } from '#cli/engine/outputs/osv-scanner.ts';
import { parseRegexFindings, parseGroupedFindings } from '#cli/engine/outputs/text.ts';
import type { Finding, ToolOutput, OutputParser, ParsingCheck } from '#cli/types/engine.ts';
import { listRootPrefixes, stripRootPrefixes, buildRootRelativePath } from '#cli/engine/outputs/paths.ts';
import { FILE_GROUP, RULE_GROUP, TAPLO_OUTPUTS, MISSING_RULE_HELP, MISSING_RULE_MESSAGE } from '#cli/config/engine.ts';

export const OUTPUT_FORMATS = {
    none: { parse: () => [], canNameFiles: () => false, canNameRules: () => false },
    json: {
        parse: parseJsonFindings,
        canNameFiles: (output) => output.fields?.file !== undefined,
        canNameRules: (output) => output.fields?.rule !== undefined,
    },
    typos: { parse: parseTyposFindings, canNameFiles: () => true, canNameRules: () => false },
    taplo: {
        parse: (output) => TAPLO_OUTPUTS.flatMap((format) => parseRegexFindings({ ...output, output: format })),
        canNameFiles: () => true,
        canNameRules: () => false,
    },
    knip: { parse: parseKnipFindings, canNameFiles: () => true, canNameRules: () => true },
    'osv-scanner': { parse: parseOsvScannerFindings, canNameFiles: () => true, canNameRules: () => true },
    semgrep: { parse: parseSemgrepFindings, canNameFiles: () => true, canNameRules: () => true },
    vale: { parse: parseValeFindings, canNameFiles: () => true, canNameRules: () => true },
    regex: {
        parse: parseRegexFindings,
        canNameFiles: (output) => (output.pattern ?? '').includes(FILE_GROUP),
        canNameRules: (output) => (output.pattern ?? '').includes(RULE_GROUP),
    },
    grouped: {
        parse: (output) => parseGroupedFindings(output).kept,
        canNameFiles: (output) => (output.file_pattern ?? '').includes(FILE_GROUP),
        canNameRules: (output) => (output.pattern ?? '').includes(RULE_GROUP),
    },
} satisfies Record<CheckOutput['format'], OutputParser>;

function buildToolOutput(check: ParsingCheck, stdout: string, stderr: string, paths: ToolFolders): ToolOutput {
    const { root, cwd } = paths;
    const text = stripVTControlCharacters(`${stdout}\n${stderr}`);
    return { check: check.id, output: check.output, stdout, text, root, cwd };
}

function formatFindings(check: ParsingCheck, findings: Finding[], paths: ToolFolders): Finding[] {
    const { root, cwd } = paths;
    const posixRoot = convertToPosixPath(root);
    const prefixes = listRootPrefixes(posixRoot);
    return findings.map((finding) => {
        const message = stripRootPrefixes(finding.message, prefixes);
        const formatted = {
            ...finding,
            message,
            fixable: check.fix !== undefined && finding.fixable,
            ...(MISSING_RULE_MESSAGE.test(message) && { help: MISSING_RULE_HELP }),
        };
        if (check.runs === 'history' || finding.file === '') return formatted;
        formatted.file = buildRootRelativePath(finding.file, cwd, posixRoot);
        return formatted;
    });
}

export function parseOutput(check: ParsingCheck, stdout: string, stderr: string, paths: ToolFolders): Finding[] {
    const output = buildToolOutput(check, stdout, stderr, paths);
    return formatFindings(check, OUTPUT_FORMATS[check.output.format].parse(output), paths);
}

/**
Parse the output of a grouped run once, for its findings and its exit. A run whose findings each hold a file link that
leaves the repository root found nothing, so its nonzero exit clears.
*/
export function parseGroupedRun(
    check: ParsingCheck,
    result: SpawnResult,
    paths: ToolFolders,
): { result: SpawnResult; findings: Finding[] } {
    const { kept, dropped } = parseGroupedFindings(buildToolOutput(check, result.stdout, result.stderr, paths));
    const isCleared = result.code !== 0 && kept.length === 0 && dropped.length > 0;
    return { result: isCleared ? { ...result, code: 0 } : result, findings: formatFindings(check, kept, paths) };
}
