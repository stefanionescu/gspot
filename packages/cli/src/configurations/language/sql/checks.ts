import { getTable } from '#cli/settings/tables.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { createCopy } from '#cli/engine/copies/files.ts';
import { mergeCheckResults } from '#cli/engine/results.ts';
import type { BodyStatement } from '#cli/types/parsers.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { findFunctionBody } from '#cli/parsers/code/plpgsql.ts';
import { PRIVATE_FILE, NOT_LINE_BREAK } from '#cli/config/system.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';
import { fixSqlfluff } from '#cli/configurations/language/sql/fix.ts';
import type { BodyCopy } from '#cli/types/configurations/language.ts';
import { RAN_STATUSES, FILES_PLACEHOLDER } from '#cli/config/engine.ts';
import { listPlacedQueries } from '#cli/parsers/code/placed-queries.ts';
import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import { POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import type { CheckCode, CheckResult, PlannedCheck, CheckSession } from '#cli/types/engine.ts';
import { runSqlFiles, buildSqlCopy, listPlanningOffsets } from '#cli/configurations/language/sql/copies.ts';

import {
    SQLFLUFF_EXCLUDE_FLAG,
    SQLFLUFF_BODY_RULES_OFF,
    SQLFLUFF_IGNORE_PARSING_ARGUMENTS,
} from '#cli/config/configurations/sql.ts';
import {
    listSelectRanges,
    isCopyFindingKept,
    buildSqlfluffSource,
    isSqlfluffFindingKept,
} from '#cli/configurations/language/sql/misreads.ts';

/**
Build a copy of a SQL file that holds only the SQL statements of its function bodies, each at its line and column in
the file. Every line break stays, and a semicolon that lands on one goes in front of it.
*/
function buildBodyCopy(text: string, statements: readonly BodyStatement[]): string {
    const characters = text.replaceAll(NOT_LINE_BREAK, (character) => ' '.repeat(character.length)).split('');
    for (const { start, text: query } of statements)
        for (const [index, character] of query.split('').entries()) {
            const at = start + index;
            if (text[at] !== '\n') characters[at] = character;
            else if (character === ';') characters[at] = ';\n';
        }
    return characters
        .join('')
        .split('\n')
        .map((line) => line.trimEnd())
        .join('\n');
}

async function listBodyCopies(session: CheckSession, planned: PlannedCheck): Promise<BodyCopy[]> {
    const copies = await Promise.all(
        planned.files.map(async (file) => {
            const source = readTrackedText(session.cache, file.path);
            const { statements } = await parseSqlFile(source, session.cache);
            const placed = await Promise.all(
                statements.flatMap((statement) => {
                    if (statement.kind !== 'CreateFunctionStmt' && statement.kind !== 'DoStmt') return [];
                    const body = findFunctionBody(source, statement);
                    return body === undefined ? [] : [listPlacedQueries(source, statement, body, session.cache)];
                }),
            );
            const body = placed.flat();
            if (body.length === 0) return [];
            const bodies = {
                starts: buildSqlfluffSource(source).starts,
                planning: new Set<number>(),
                // The spaces in front of a placed query are blanked source text too, as between two expressions of
                // one line.
                gaps: body.flatMap(({ start, blanked }) => [...blanked, { start: start - 1, end: start }]),
                selects: body.flatMap((query) => listSelectRanges(query)),
                expressions: body.flatMap(({ start, source }) =>
                    start < source.start ? [{ start, end: source.end }] : [],
                ),
            };
            const copy = await buildSqlCopy(buildBodyCopy(source, body), session.cache, 'lint');
            for (const query of body) {
                const offsets = await listPlanningOffsets(query.text, session.cache);
                for (const offset of offsets) bodies.planning.add(query.start + offset);
            }
            return [{ file, copy: copy.text, bodies }];
        }),
    );
    return copies.flat();
}

/**
Build the SQLFluff command for the copy of function bodies, which skips the rules that gspot drops in a body before
SQLFluff computes them. `--exclude-rules` replaces the list in sqlfluff.cfg, so the list repeats the rules that the
generator of sqlfluff.cfg turns off for the tool.
*/
function buildBodyCommand(session: CheckSession, planned: PlannedCheck): string[] {
    if (planned.check.command === undefined) throw new Error(`${planned.check.id} has check code but no command.`);
    if (planned.configuration === undefined)
        throw new Error(`${planned.check.id} has check code but no configuration.`);
    const { configuration, scope, check } = planned;
    const config = { tool: [check.tool ?? check.command?.[0] ?? []].flat() };
    const { ignored, always, levelOff } = splitDisabledRules({
        config,
        configuration,
        scope,
        level: session.settings.level,
    });
    const disabled = [...new Set([...ignored, ...always, ...levelOff])];
    const rules = new Set([...disabled, ...SQLFLUFF_BODY_RULES_OFF]);
    const { command } = planned.check;
    const files = command.findIndex((argument) => FILES_PLACEHOLDER.test(argument));
    return command.toSpliced(
        files,
        0,
        SQLFLUFF_EXCLUDE_FLAG,
        [...rules].join(','),
        ...SQLFLUFF_IGNORE_PARSING_ARGUMENTS,
    );
}

/**
Run SQLFluff on the SQL files, protecting Postgres names and operators in a copy. Then check body queries separately.
SQLFluff reads a dollar-quoted body as one string. The fixer runs on the files, where a body stays a string, so a
finding inside a body has no fix.
*/
async function checkSqlfluff(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    const sources = new Map(planned.files.map(({ path }) => [path, readTrackedText(session.cache, path)]));
    const result = await runSqlFiles(session, planned, sources);
    const { dialect } = getTable(planned.scope.settings, 'sql');
    if (!RAN_STATUSES.has(result.status) || !POSTGRES_PARSER_DIALECTS.has(dialect)) return result;
    const copies = await listBodyCopies(session, planned);
    if (copies.length === 0) return result;
    using folder = await createCopy(session, [getConfigPath(session, planned, 'sqlfluff')]);
    const writer = openFiles(folder.path);
    for (const { file, copy } of copies) writer.write(file.path, { bytes: Buffer.from(copy), mode: PRIVATE_FILE });
    const files = copies.map(({ file }) => file);
    const command = buildBodyCommand(session, planned);
    const checked = await runCommandCheck(session, planned, { root: folder.path, files, command });
    const copySources = new Map(copies.map(({ file, copy }) => [file.path, buildSqlfluffSource(copy)]));
    const copiedBodies = new Map(copies.map(({ file, bodies }) => [file.path, bodies]));
    return mergeCheckResults(result, {
        ...checked,
        findings: checked.findings
            .filter((finding) => {
                const source = copySources.get(finding.file) ?? buildSqlfluffSource('');
                const bodies = copiedBodies.get(finding.file) ?? {
                    planning: new Set<number>(),
                    starts: [],
                    gaps: [],
                    selects: [],
                    expressions: [],
                };
                return isSqlfluffFindingKept(finding, source) && isCopyFindingKept(finding, source.lines, bodies);
            })
            .map((finding) => ({ ...finding, fixable: false })),
    });
}

export const SQL_CHECKS: Readonly<Record<string, CheckCode>> = {
    'sql/sqlfluff': { run: checkSqlfluff, fixCommand: fixSqlfluff },
};
