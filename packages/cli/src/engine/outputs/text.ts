import { fileURLToPath } from 'node:url';
import { LINE_BREAK } from '#cli/config/system.ts';
import type { Finding, ToolOutput } from '#cli/types/engine.ts';
import { FILE_LINK, LEADING_DOT_SLASH } from '#cli/config/engine.ts';
import { findLocalPath, findCanonicalPath } from '#cli/system/paths.ts';

function setMatchedFields(finding: Finding, groups: Record<string, string | undefined>): Finding {
    const line = groups['line'];
    const column = groups['column'];
    const rule = groups['rule'];
    if (line !== undefined && line !== '') finding.line = Number(line);
    if (column !== undefined && column !== '') finding.column = Number(column);
    if (rule !== undefined && rule !== '') finding.rule = rule;
    return finding;
}

function isLinkInRoot(message: string, root: string): boolean {
    const link = FILE_LINK.exec(message)?.[0];
    if (link === undefined) return true;
    const target = fileURLToPath(link);
    // The canonical path of the root is read from the file system only when the root as given does not hold the target.
    return [() => root, () => findCanonicalPath(root) ?? root].some(
        (readRoot) => findLocalPath(readRoot(), target) !== undefined,
    );
}

function splitOutsideLinks(findings: Finding[], root: string): { kept: Finding[]; dropped: Finding[] } {
    const groups = Map.groupBy(findings, ({ message }) => isLinkInRoot(message, root));
    return { kept: groups.get(true) ?? [], dropped: groups.get(false) ?? [] };
}

export function parseRegexFindings(output: ToolOutput): Finding[] {
    const { check, output: format, text } = output;
    if (format.format !== 'regex') throw new Error(`${check} has ${format.format} output, not regex output.`);
    const pattern = new RegExp(format.pattern, 'u');
    const fixable = format.fixable === undefined ? undefined : new RegExp(format.fixable, 'u');
    const findings = text.split(LINE_BREAK).flatMap((line) => {
        const groups = pattern.exec(line)?.groups;
        if (groups === undefined) return [];
        const finding = {
            check,
            file: (groups['file'] ?? '').replace(LEADING_DOT_SLASH, ''),
            message: (groups['message'] ?? format.message ?? line).trim(),
            fixable: fixable?.test(line) === true,
        };
        return [setMatchedFields(finding, groups)];
    });
    return new Map(findings.map((finding) => [JSON.stringify(finding), finding])).values().toArray();
}

/**
Read findings grouped under output file headings. A file link that leaves the repository root works on a Git host and
not in a clone, so a finding that holds one reports nothing: the parse drops it, and returns it apart for the exit code
of the run.
*/
export function parseGroupedFindings(output: ToolOutput): { kept: Finding[]; dropped: Finding[] } {
    const { check, output: format, text } = output;
    const filePattern = new RegExp(format.file_pattern as string, 'u');
    const pattern = new RegExp(format.pattern as string, 'u');
    const findings: Finding[] = [];
    let file = '';
    for (const line of text.split(LINE_BREAK)) {
        const header = filePattern.exec(line)?.groups?.['file'];
        if (header !== undefined) {
            file = header.replace(LEADING_DOT_SLASH, '');
            continue;
        }
        const groups = pattern.exec(line)?.groups;
        if (groups === undefined) continue;
        const message = (groups['message'] ?? line).trim();
        findings.push(setMatchedFields({ check, file, message, fixable: false }, groups));
    }
    return splitOutsideLinks(findings, output.root);
}
