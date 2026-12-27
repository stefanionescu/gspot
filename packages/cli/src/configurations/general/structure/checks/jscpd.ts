import { writeFileSync } from 'node:fs';
import { CheckStop } from '#cli/system/errors.ts';
import { LINE_BREAK } from '#cli/config/system.ts';
import { getTable } from '#cli/settings/tables.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { CONFIG_FLAG } from '#cli/config/tools/programs.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { jscpdOutputSchema } from '#cli/schemas/configurations.ts';
import { listSourceConfigurations } from '#cli/manifests/select.ts';
import { getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { MISSING_GENERATED_FILE_MESSAGE } from '#cli/config/engine.ts';
import { listSelectedFiles } from '#cli/repository/files/selection.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { formatToolOutput } from '#cli/engine/run/tool-runs/failures.ts';
import { join, relative, isAbsolute, toNamespacedPath } from 'node:path';
import type { CheckCode, PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';
import { readTrackedText, decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';

import {
    CLONE_RULE,
    JSCPD_TOOL,
    OUTPUT_FLAG,
    JSCPD_ARGUMENTS,
    JSCPD_CONFIG_FILE,
    JSCPD_REPORT_FILE,
    JSCPD_IMPORT_PATTERNS,
} from '#cli/config/configurations/structure.ts';

/**
Count the lines of a clone that the import patterns cover. jscpd drops the tokens of an import and still counts
its lines, so a few shared lines on both sides of two import blocks look like one long clone. A blank line between two
imports belongs to the imports.
*/
function countImportLines(source: string, clone: { start: number; lines: number }): number {
    const matches = JSCPD_IMPORT_PATTERNS.flatMap((pattern) => source.matchAll(new RegExp(pattern, 'gu')).toArray());
    const imported = new Set(
        matches.flatMap(({ 0: text, index }) => {
            const opening = index + text.length - text.trimStart().length;
            const first = getPosition(source, opening).line - 1;
            return text
                .trim()
                .split(LINE_BREAK)
                .map((_line, offset) => first + offset);
        }),
    );
    const lines = source.split(LINE_BREAK);
    const written = lines.flatMap((text, index) => (text.trim() === '' ? [] : [index]));
    return lines.slice(clone.start - 1, clone.start - 1 + clone.lines).filter((text, offset) => {
        const index = clone.start - 1 + offset;
        if (text.trim() !== '') return imported.has(index);
        const before = written.findLast((other) => other < index);
        const after = written.find((other) => other > index);
        return before !== undefined && after !== undefined && imported.has(before) && imported.has(after);
    }).length;
}

async function checkJscpd(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    using workFolder = createTemporaryFolder();
    const owned = new Set(
        listSourceConfigurations(planned.scope.configurations).flatMap((configuration) =>
            listSelectedFiles(configuration.files, planned.files, planned.scope)
                .filter((file) => file.kind === 'source')
                .map((file) => file.path),
        ),
    );
    const fileSystem = openFileSystem(session.root);
    const generatedPath = getConfigPath(session, planned, JSCPD_TOOL);
    const generated = fileSystem.read(generatedPath);
    if (generated === undefined)
        throw new CheckStop(
            'error',
            MISSING_GENERATED_FILE_MESSAGE.replace('<path>', () => generatedPath),
        );
    const shipped = parseJsonFile(generatedPath, generated.bytes.toString('utf8'));
    const config = join(workFolder.path, JSCPD_CONFIG_FILE);
    writeFileSync(config, JSON.stringify({ ...shipped, path: [...owned].map((path) => join(session.root, path)) }));
    const command = [JSCPD_TOOL, CONFIG_FLAG, config, ...JSCPD_ARGUMENTS, OUTPUT_FLAG, workFolder.path];
    const result = await runCheckTool(session, planned, command, { cwd: session.root, exitCodes: [] });
    const reportBytes = readOptionalBytes(workFolder.path, JSCPD_REPORT_FILE, JSCPD_REPORT_FILE);
    const output =
        reportBytes === undefined ? undefined : decodeCachedText(workFolder.path, reportBytes, JSCPD_REPORT_FILE);
    if (output === undefined)
        throw new CheckStop('error', `The jscpd command wrote no report: ${formatToolOutput(result)}`);
    const report = parseToolOutput(JSCPD_TOOL, output, jscpdOutputSchema);
    const minimum = getTable(planned.scope.settings, 'structure').min_duplicate_lines;
    return report.duplicates.flatMap((clone): CheckFinding[] => {
        const [file, first] = [clone.secondFile.name, clone.firstFile.name].map((name) => {
            const clonePath = isAbsolute(name)
                ? relative(toNamespacedPath(session.root), toNamespacedPath(name))
                : name;
            return convertToPosixPath(clonePath);
        }) as [string, string];
        if (!owned.has(file)) return [];
        const other = `${first}:${String(clone.firstFile.start)}`;
        const source = readTrackedText(session.cache, file);
        const repeated = clone.lines - countImportLines(source, { start: clone.secondFile.start, lines: clone.lines });
        if (repeated < minimum) return [];
        return [
            {
                file,
                line: clone.secondFile.start,
                rule: CLONE_RULE,
                message: `${String(repeated)} lines repeat ${other}.`,
            },
        ];
    });
}

export const STRUCTURE_JSCPD_CHECKS: Readonly<Record<string, CheckCode>> = {
    'structure/jscpd': { check: checkJscpd },
};
