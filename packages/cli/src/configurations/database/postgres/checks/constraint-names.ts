import type { RangeVar } from '@pgsql/types';
import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { SqlStatement } from '#cli/types/parsers/sql.ts';
import { listPostgresTokens } from '#cli/parsers/code/sql/tokens.ts';
import type { PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import type { SqlStatementVisitors } from '#cli/types/configurations/shared.ts';
import { listNodeFields, listTextOffsets } from '#cli/parsers/code/sql/statements.ts';
import { clipName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { listConstraints } from '#cli/configurations/database/postgres/checks/schema/constraints.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import type {
    CheckedName,
    MigrationCheck,
    WrittenConstraint,
    RenamedDeclaration,
} from '#cli/types/configurations/postgres/schema.ts';
import {
    MAX_NAME_BYTES,
    INDEX_NAME_RULE,
    INDEX_NAME_SUFFIX,
    CONSTRAINT_SUFFIXES,
    CONSTRAINT_NAME_RULE,
    CONSTRAINT_NAME_EXPLANATIONS,
} from '#cli/config/configurations/postgres/schema.ts';

function listConstraintNames(table: string, kind: string, name: string, location?: number): CheckedName[] {
    const suffix = CONSTRAINT_SUFFIXES[kind];
    if (suffix === undefined) return [];
    return [
        {
            rule: CONSTRAINT_NAME_RULE,
            noun: 'constraint',
            name,
            // A table has only one primary key, so its name needs no subject.
            template: kind === 'CONSTR_PRIMARY' ? [`${table}_${suffix}`] : [`${table}_`, `_${suffix}`],
            location,
        },
    ];
}

function listCheckedNames(relation: RangeVar | undefined, constraints: WrittenConstraint[]): CheckedName[] {
    const table = relation?.relname ?? '';
    // A key that USING INDEX adds without a name takes the name of its index.
    return constraints.flatMap(({ node: { contype = '', conname, indexname, location } }) =>
        listConstraintNames(table, contype, conname ?? indexname ?? '', location),
    );
}

function buildIndexName(table: string, { name, unique }: { name: string; unique: boolean }): CheckedName {
    const suffix = unique ? (CONSTRAINT_SUFFIXES['CONSTR_UNIQUE'] ?? '') : INDEX_NAME_SUFFIX;
    const template: CheckedName['template'] = [`${table}_`, `_${suffix}`];
    return { rule: INDEX_NAME_RULE, noun: 'index', name, template, location: undefined };
}

function listRenamedNames(renamed: RenamedDeclaration): CheckedName[] {
    if (renamed.kind === 'policy') return [];
    const table = renamed.table.slice(renamed.table.indexOf('.') + 1);
    return renamed.kind === 'constraint'
        ? listConstraintNames(table, renamed.type, renamed.name)
        : [buildIndexName(table, renamed)];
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
    IndexStmt: ({ fields: { idxname = '', unique, relation } }) => [
        buildIndexName(relation?.relname ?? '', { name: idxname, unique: unique === true }),
    ],
};

/**
Find a name as the statement writes it, from where its constraint or index starts: the first identifier that PostgreSQL
cuts to the name, or the name itself when none does.
*/
function findWrittenName(name: string, text: string): string {
    for (const { text: word } of listPostgresTokens(text)) {
        const written = word.startsWith('"') ? word.slice(1, -1).replaceAll('""', '"') : word.toLowerCase();
        if (clipName(written, MAX_NAME_BYTES) === name) return written;
    }
    return name;
}

/**
Tell whether a name fits its template. A name fits a template of two pieces when it starts with the first, ends with the
second, and holds a subject between them. PostgreSQL cuts a long name, so a cut name fits when the part that PostgreSQL
keeps starts with the first piece cut the same way, or, for a primary key, equals its template cut the same way.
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

function findConstraintNameMessage(named: CheckedName, written: string): string | undefined {
    if (isFittingName(named, written)) return undefined;
    const shown = named.template.join('<subject>');
    return named.name === ''
        ? `Name this ${named.noun} ${shown}.`
        : `Rename the ${named.noun} ${named.name} to ${shown}.`;
}

async function checkConstraintNames(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const parsed = await readParsedMigrations(session, planned);
    const { renames } = buildDatabaseSchema(parsed, session.cache);
    const migrations = listUnfrozenMigrations(parsed, planned);
    return migrations.flatMap((migration) => {
        const { source } = migration;
        const checked = migration.statements.flatMap((statement) => {
            const list = CHECKED_NAME_LISTERS[statement.kind] as
                ((statement: SqlStatement) => CheckedName[]) | undefined;
            const renamed = renames.get(migration)?.get(statement);
            const names = renamed === undefined ? (list?.(statement) ?? []) : listRenamedNames(renamed);
            return names.map((named) => ({ named, statement }));
        });
        // The parser locates a constraint by the bytes of the text that it read.
        const starts = listTextOffsets(
            source,
            checked.map(({ named }) => named.location),
        );
        return checked.flatMap(({ named, statement }, index) => {
            const start = starts[index] ?? statement.start;
            const written = findWrittenName(named.name, source.slice(start, statement.end));
            const message = findConstraintNameMessage(named, written);
            if (message === undefined) return [];
            return [{ file: migration.path, ...getPosition(migration.text, start), rule: named.rule, message }];
        });
    });
}

export const POSTGRES_CONSTRAINT_NAMES_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/constraint-names': { check: checkConstraintNames, explanations: CONSTRAINT_NAME_EXPLANATIONS },
};
