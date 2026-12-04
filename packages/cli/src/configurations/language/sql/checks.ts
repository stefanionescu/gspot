import { getTable } from '#cli/settings/tables.ts';
import { PRIVATE_FILE } from '#cli/config/system.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { findToolName } from '#cli/manifests/tools.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { createCopy } from '#cli/engine/copies/files.ts';
import { blankText } from '#cli/system/text/positions.ts';
import type { BodyStatement } from '#cli/types/parsers.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { findText, readText } from '#cli/system/files/reads.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';
import { RAN_STATUSES, FILES_PLACEHOLDER } from '#cli/config/engine.ts';
import { listDisabledRules } from '#cli/configurations/rule-options.ts';
import { listPlacedQueries } from '#cli/parsers/code/placed-queries.ts';
import { POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import { mergeCheckResults, restoreCommandPaths } from '#cli/engine/results.ts';
import { assertCommandCheck, assertShippedCheck } from '#cli/engine/plan/checks.ts';
import type { CheckCode, CheckResult, CheckSession } from '#cli/types/engine/run.ts';
import type { CopiedBodies, SqlfluffSource } from '#cli/types/configurations/language.ts';

import {
    SQLFLUFF_EXCLUDE_FLAG,
    SQLFLUFF_BODY_RULES_OFF,
    SQLFLUFF_IGNORE_PARSING_ARGUMENTS,
} from '#cli/config/configurations/sql.ts';
import {
    keepsCopyFinding,
    listSelectRanges,
    readSqlfluffSource,
    keepsSqlfluffFinding,
} from '#cli/configurations/language/sql/misreads.ts';

type BodyCopy = { file: TrackedFile; copy: string; bodies: CopiedBodies };

/**
Build a copy of a SQL file that holds only the SQL statements of its function bodies, each at its line and column in
the file. Every line break stays, and a semicolon that lands on one goes in front of it.
*/
function buildBodyCopy(text: string, statements: readonly BodyStatement[]): string {
    const characters = blankText(text).split('');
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
            const source = readText(session.cache, file.path);
            const { statements } = await parseSqlFile(source, session.cache);
            const placed = await Promise.all(
                statements.map((statement) =>
                    statement.kind === 'CreateFunctionStmt' || statement.kind === 'DoStmt'
                        ? listPlacedQueries(source, statement, session.cache)
                        : Promise.resolve([]),
                ),
            );
            const body = placed.flat();
            if (body.length === 0) return [];
            const bodies = {
                starts: readSqlfluffSource(source).starts,
                // The spaces in front of a placed query are blanked source text too, as between two expressions of
                // one line.
                gaps: body.flatMap(({ start, blanked }) => [...blanked, { start: start - 1, end: start }]),
                selects: body.flatMap((query) => listSelectRanges(query)),
                expressions: body.flatMap(({ start, source }) =>
                    start < source.start ? [{ start, end: source.end }] : [],
                ),
            };
            return [{ file, copy: buildBodyCopy(source, body), bodies }];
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
    assertCommandCheck(planned);
    assertShippedCheck(planned);
    const { configuration, scope, check } = planned;
    const config = { tool: [findToolName(check) ?? []].flat() };
    const disabled = listDisabledRules({ config, configuration, scope, level: session.settings.level });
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
Run SQLFluff on the SQL files, then, for the Postgres dialect, on copies that hold only the SQL inside function bodies:
SQLFluff reads a dollar-quoted body as one string. The fixer runs on the files, where a body stays a string, so a
finding inside a body has no fix.
*/
async function checkSqlfluff(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    const ran = await runCommandCheck(session, planned);
    const sources = new Map<string, SqlfluffSource>();
    const readSource = (path: string): SqlfluffSource => {
        const source = sources.get(path) ?? readSqlfluffSource(findText(session.cache, path) ?? '');
        sources.set(path, source);
        return source;
    };
    const result = {
        ...ran,
        findings: ran.findings.filter((finding) => keepsSqlfluffFinding(finding, readSource(finding.file))),
    };
    const { dialect } = getTable(planned.scope.settings, 'sql');
    if (!RAN_STATUSES.has(result.status) || !POSTGRES_PARSER_DIALECTS.has(dialect)) return result;
    const copies = await listBodyCopies(session, planned);
    if (copies.length === 0) return result;
    using folder = await createCopy(session, [getConfigPath(session, planned, 'sqlfluff')]);
    const writer = openFiles(folder.path);
    for (const { file, copy } of copies) writer.write(file.path, { bytes: Buffer.from(copy), mode: PRIVATE_FILE });
    const files = copies.map(({ file }) => file);
    const command = buildBodyCommand(session, planned);
    const checked = await runCommandCheck({ ...session, root: folder.path }, { ...planned, files }, { command });
    const copySources = new Map(copies.map(({ file, copy }) => [file.path, readSqlfluffSource(copy)]));
    const copiedBodies = new Map(copies.map(({ file, bodies }) => [file.path, bodies]));
    return mergeCheckResults(result, {
        ...restoreCommandPaths(checked, folder.path, session.root),
        findings: checked.findings
            .filter((finding) => {
                const source = copySources.get(finding.file) ?? readSqlfluffSource('');
                const bodies = copiedBodies.get(finding.file) ?? { starts: [], gaps: [], selects: [], expressions: [] };
                return keepsSqlfluffFinding(finding, source) && keepsCopyFinding(finding, source.lines, bodies);
            })
            .map((finding) => ({ ...finding, fixable: false })),
    });
}

export const SQL_CHECKS: Readonly<Record<string, CheckCode>> = {
    'sql/sqlfluff': { run: checkSqlfluff },
};
