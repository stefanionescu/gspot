import { getTable } from '#cli/settings/tables.ts';
import { getRequired } from '#cli/system/tables.ts';
import type { FileSystem } from '#cli/types/system.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { mergeCheckResults } from '#cli/engine/results.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import type { BodyStatement } from '#cli/types/parsers.ts';
import { listLineStarts } from '#cli/system/text/positions.ts';
import { findFunctionBody } from '#cli/parsers/code/plpgsql.ts';
import { createCopyFolder } from '#cli/engine/copies/folders.ts';
import { PRIVATE_FILE, NOT_LINE_BREAK } from '#cli/config/system.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';
import { RAN_STATUSES, FILES_PLACEHOLDER } from '#cli/config/engine.ts';
import { listPlacedQueries } from '#cli/parsers/code/placed-queries.ts';
import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import { POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import type { CheckResult, PlannedCheck, CheckSession } from '#cli/types/engine.ts';
import type { BodyCopy, SqlfluffInput } from '#cli/types/configurations/language.ts';
import { mapSqlfluffFinding, buildSqlfluffInput } from '#cli/configurations/language/sql/sqlfluff-input.ts';

import {
    listSelectRanges,
    isCopyFindingKept,
    isSqlfluffFindingKept,
} from '#cli/configurations/language/sql/misreads.ts';
import {
    SQLFLUFF_EXCLUDE_FLAG,
    SQLFLUFF_BODY_RULES_OFF,
    SQLFLUFF_CONSISTENCY_RULE,
    SQLFLUFF_CONSISTENCY_ARGS,
    SQLFLUFF_IGNORE_PARSING_ARGUMENTS,
} from '#cli/config/configurations/sql.ts';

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

async function listBodyCopies(
    session: CheckSession,
    planned: PlannedCheck,
    texts: Map<string, string>,
): Promise<BodyCopy[]> {
    const copies = await Promise.all(
        planned.files.map(async (file) => {
            const source = getRequired(texts, file.path, 'SQL source');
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
                starts: listLineStarts(source),
                // The spaces in front of a placed query are blanked source text too, as between two expressions of
                // one line.
                gaps: body.flatMap(({ start, blanked }) => [...blanked, { start: start - 1, end: start }]),
                selects: body.flatMap((query) => listSelectRanges(query)),
                expressions: body.flatMap(({ start, source }) =>
                    start < source.start ? [{ start, end: source.end }] : [],
                ),
            };
            const input = await buildSqlfluffInput(buildBodyCopy(source, body), session.cache, 'lint', {
                original: source,
                queries: body,
            });
            return [{ file, input, bodies }];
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
RF03 chooses the style of a SELECT from its first reference. If the SELECT mentions an input, ask
SQLFluff for just RF03 without those references. Never use this second input for alias or expression rules.
*/
function writeReferenceCopies(
    fileSystem: FileSystem,
    files: PlannedCheck['files'],
    sources: Map<string, SqlfluffInput>,
    result: CheckResult,
) {
    const mixed = new Set(
        result.findings.filter(({ rule }) => rule === SQLFLUFF_CONSISTENCY_RULE).map(({ file }) => file),
    );
    const recheck = [];
    for (const file of files) {
        if (!mixed.has(file.path)) continue;
        const { references } = getRequired(sources, file.path, 'SQL input');
        if (references === undefined) continue;
        fileSystem.write(file.path, { bytes: Buffer.from(references), mode: PRIVATE_FILE });
        recheck.push(file);
    }
    return recheck;
}

function mapSqlFindings(
    result: CheckResult,
    sources: Map<string, SqlfluffInput>,
    bodies?: Map<string, BodyCopy['bodies']>,
): CheckResult {
    const findings = result.findings.flatMap((finding) => {
        const input = sources.get(finding.file);
        if (input === undefined) return [finding];
        const mapped = mapSqlfluffFinding(finding, input);
        if (mapped === undefined || !isSqlfluffFindingKept(mapped, input.source)) return [];
        const body = bodies?.get(finding.file);
        if (body === undefined) return [mapped];
        return isCopyFindingKept(mapped, input.source.lines, body) ? [{ ...mapped, fixable: false }] : [];
    });
    return {
        ...result,
        findings,
        status: findings.length === 0 && result.findings.length > 0 ? 'passed' : result.status,
    };
}

async function lintCopies(
    session: CheckSession,
    planned: PlannedCheck,
    sources: Map<string, SqlfluffInput>,
    bodies?: Map<string, BodyCopy['bodies']>,
): Promise<CheckResult> {
    using folder = createCopyFolder(session.root);
    const fileSystem = openFileSystem(folder.path);
    const pathToConfig = getConfigPath(session, planned, 'sqlfluff');
    const config = openFileSystem(session.root).read(pathToConfig);
    if (config !== undefined) fileSystem.write(pathToConfig, config);
    for (const [path, input] of sources) fileSystem.write(path, { bytes: Buffer.from(input.text), mode: PRIVATE_FILE });
    const files = planned.files.filter(({ path }) => sources.has(path));
    const command = bodies === undefined ? planned.command : buildBodyCommand(session, planned);
    if (command === undefined) throw new Error('The SQLFluff command is absent.');
    let result = await runCommandCheck(session, planned, { root: folder.path, files, command });
    if (!RAN_STATUSES.has(result.status)) return result;
    const recheck = writeReferenceCopies(fileSystem, files, sources, result);
    if (recheck.length > 0) {
        const paths = new Set(recheck.map(({ path }) => path));
        const at = command.findIndex((arg) => FILES_PLACEHOLDER.test(arg));
        const next = await runCommandCheck(session, planned, {
            root: folder.path,
            files: recheck,
            command: command.toSpliced(at, 0, ...SQLFLUFF_CONSISTENCY_ARGS),
        });
        if (!RAN_STATUSES.has(next.status)) return next;
        result = mergeCheckResults(
            {
                ...result,
                findings: result.findings.filter(
                    ({ file, rule }) => rule !== SQLFLUFF_CONSISTENCY_RULE || !paths.has(file),
                ),
            },
            { ...next, findings: next.findings.filter(({ rule }) => rule === SQLFLUFF_CONSISTENCY_RULE) },
        );
    }
    return mapSqlFindings(result, sources, bodies);
}

export async function runSqlFiles(
    session: CheckSession,
    planned: PlannedCheck,
    texts: Map<string, string>,
): Promise<CheckResult> {
    const { dialect } = getTable(planned.scope.settings, 'sql');
    if (!POSTGRES_PARSER_DIALECTS.has(dialect)) return runCommandCheck(session, planned);
    const sources = new Map<string, SqlfluffInput>();
    for (const [path, text] of texts) sources.set(path, await buildSqlfluffInput(text, session.cache, 'lint'));
    const result = await lintCopies(session, planned, sources);
    if (!RAN_STATUSES.has(result.status)) return result;
    const copies = await listBodyCopies(session, planned, texts);
    if (copies.length === 0) return result;
    const bodies = new Map(copies.map(({ file, bodies: ranges }) => [file.path, ranges]));
    const bodySources = new Map(copies.map(({ file, input }) => [file.path, input]));
    return mergeCheckResults(result, await lintCopies(session, planned, bodySources, bodies));
}
