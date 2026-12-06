import type { RangeVar } from '@pgsql/types';
import type { Session } from '#cli/types/tools.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { SqlStatementVisitors } from '#cli/types/configurations/shared.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { clipName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type { CheckedName, WrittenConstraint } from '#cli/types/configurations/postgres.ts';
import { listConstraints } from '#cli/configurations/database/postgres/checks/schema/constraints.ts';
import { parseSqlFile, listNodeFields, listTextOffsets, listWrittenNames } from '#cli/parsers/code/sql.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    MAX_NAME_BYTES,
    INDEX_NAME_RULE,
    INDEX_NAME_SUFFIX,
    CONSTRAINT_SUFFIXES,
    CONSTRAINT_NAME_RULE,
    CONSTRAINT_NAME_EXPLANATIONS,
} from '#cli/config/configurations/postgres/schema.ts';

/**
List the names of the constraints of a table whose kind has a suffix, each with its template: the text before and after
its subject. A table holds one primary key, so the template of a primary key is its whole name.
*/
function listCheckedNames(relation: RangeVar | undefined, constraints: WrittenConstraint[]): CheckedName[] {
    const table = relation?.relname ?? '';
    return constraints.flatMap(({ node: { contype = '', conname, indexname, location } }): CheckedName[] => {
        const suffix = CONSTRAINT_SUFFIXES[contype];
        if (suffix === undefined) return [];
        return [
            {
                rule: CONSTRAINT_NAME_RULE,
                noun: 'constraint',
                // A key that USING INDEX adds without a name takes the name of its index.
                name: conname ?? indexname ?? '',
                template: contype === 'CONSTR_PRIMARY' ? [`${table}_${suffix}`] : [`${table}_`, `_${suffix}`],
                location,
            },
        ];
    });
}

const CHECKED_NAME_LISTERS: SqlStatementVisitors<CheckedName[]> = {
    CreateStmt: ({ fields }) => listCheckedNames(fields.relation, listConstraints(fields.tableElts)),
    AlterTableStmt: ({ fields }) =>
        listCheckedNames(
            fields.relation,
            listNodeFields(fields.cmds, 'AlterTableCmd').flatMap(({ subtype, def }) =>
                (subtype === 'AT_AddConstraint' || subtype === 'AT_AddColumn') && def !== undefined
                    ? listConstraints([def])
                    : [],
            ),
        ),
    IndexStmt: ({ fields: { idxname = '', unique, relation } }) => {
        const suffix = unique === true ? (CONSTRAINT_SUFFIXES['CONSTR_UNIQUE'] ?? '') : INDEX_NAME_SUFFIX;
        return [
            {
                rule: INDEX_NAME_RULE,
                noun: 'index',
                name: idxname,
                template: [`${relation?.relname ?? ''}_`, `_${suffix}`],
                location: undefined,
            },
        ];
    },
};

/**
Find a name as the text from where its constraint or index starts writes it: the first identifier that Postgres cuts to
the name, or the name itself when none does.
*/
async function findWrittenName(name: string, text: string): Promise<string> {
    if (name === '') return name;
    const written = await listWrittenNames(text);
    return written.find((writtenName) => clipName(writtenName, MAX_NAME_BYTES) === name) ?? name;
}

/**
Tell whether a name fits its template. A name fits a template of two pieces when it starts with the first, ends with the
second, and holds a subject between them. Postgres cuts a name that the statement writes longer than it keeps, so such
a name fits when what Postgres keeps starts with the first piece, cut the same way, or, for a primary key, equals its
template cut the same way.
*/
function isFittingName({ name, template }: CheckedName, written: string): boolean {
    const [head, tail] = template;
    if (Buffer.byteLength(written) > MAX_NAME_BYTES) {
        const cutHead = clipName(head, MAX_NAME_BYTES);
        return tail === undefined ? name === cutHead : name.startsWith(cutHead);
    }
    if (tail === undefined) return name === head;
    return name.length > head.length + tail.length && name.startsWith(head) && name.endsWith(tail);
}

function findNameMessage(named: CheckedName, written: string): string | undefined {
    if (isFittingName(named, written)) return undefined;
    const shown = named.template.join('<subject>');
    return named.name === ''
        ? `Name this ${named.noun} ${shown}.`
        : `Rename the ${named.noun} ${named.name} to ${shown}.`;
}

async function checkConstraintNames(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    const findings = await Promise.all(
        migrations.map(async (migration) => {
            const { source } = await parseSqlFile(migration.text, session.cache);
            const checked = migration.statements.flatMap((statement) => {
                const list = CHECKED_NAME_LISTERS[statement.kind] as
                    ((statement: SqlStatement) => CheckedName[]) | undefined;
                return (list?.(statement) ?? []).map((named) => ({ named, statement }));
            });
            // The parser locates a constraint by the bytes of the text that it read.
            const starts = listTextOffsets(
                source,
                checked.map(({ named }) => named.location),
            );
            const found = await Promise.all(
                checked.map(async ({ named, statement }, index) => {
                    const start = starts[index] ?? statement.start;
                    const written = await findWrittenName(named.name, source.slice(start, statement.end));
                    const message = findNameMessage(named, written);
                    if (message === undefined) return [];
                    return [{ file: migration.path, ...getPosition(migration.text, start), rule: named.rule, message }];
                }),
            );
            return found.flat();
        }),
    );
    return findings.flat();
}

export const POSTGRES_CONSTRAINT_NAMES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/constraint-names': { check: checkConstraintNames, explanations: CONSTRAINT_NAME_EXPLANATIONS },
};
