import type { DefElem, ColumnDef, Constraint } from '@pgsql/types';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { SERIAL_TYPES, SCHEMA_NAME_INDEX } from '#cli/config/configurations/postgres/schema.ts';
import type { SchemaState, SequenceOwner, StatementApplier } from '#cli/types/configurations/database.ts';

/**
Name the sequence of a serial or identity column: its SEQUENCE NAME, or else the name that Postgres derives from the
table and the column, in the schema of the table.
*/
function nameOwnedSequence(table: string, column: string, identity: Constraint | undefined): string {
    const option = listNodeFields(identity?.options, 'DefElem').find(({ defname }) => defname === 'sequence_name');
    const names = listNodeFields(findNodeFields(option?.arg, 'List')?.items, 'String').map(({ sval }) => sval);
    return names.length === 0 ? `${table}_${column}_seq` : qualifyName(names.at(SCHEMA_NAME_INDEX), names.at(-1));
}

function addColumnSequence(
    state: SchemaState,
    table: string,
    { colname = '', constraints, typeName }: ColumnDef,
): void {
    const identity = listNodeFields(constraints, 'Constraint').find(({ contype }) => contype === 'CONSTR_IDENTITY');
    const type = listNodeFields(typeName?.names, 'String').at(-1)?.sval ?? '';
    if (identity === undefined && !SERIAL_TYPES.has(type)) return;
    const owner = { table, column: colname, identity: identity !== undefined };
    state.sequences.set(nameOwnedSequence(table, colname, identity), owner);
}

/**
Read the column of an OWNED BY clause. OWNED BY NONE names no column.
*/
function readSequenceOwner(option: DefElem): SequenceOwner | undefined {
    const path = listNodeFields(findNodeFields(option.arg, 'List')?.items, 'String').map(({ sval }) => sval);
    const table = path.slice(0, -1);
    if (table.length === 0) return undefined;
    return {
        table: qualifyName(table.at(SCHEMA_NAME_INDEX), table.at(-1)),
        column: path.at(-1) ?? '',
        identity: false,
    };
}

/**
Record the sequences that serial and identity columns own.
*/
export function addOwnedSequences(state: SchemaState, table: string, columns: Array<ColumnDef | undefined>): void {
    for (const column of columns) if (column !== undefined) addColumnSequence(state, table, column);
}

/**
Record a sequence that CREATE SEQUENCE or ALTER SEQUENCE names, with the column of its OWNED BY clause. A statement
without that clause keeps the owner of a sequence that the replay knows.
*/
export const applySequenceOwner: StatementApplier<'CreateSeqStmt' | 'AlterSeqStmt'> = ({ fields }, state) => {
    const name = qualifyName(fields.sequence?.schemaname, fields.sequence?.relname);
    const option = listNodeFields(fields.options, 'DefElem').find(({ defname }) => defname === 'owned_by');
    if (option !== undefined) state.sequences.set(name, readSequenceOwner(option));
    else if (!state.sequences.has(name)) state.sequences.set(name, undefined);
};

/**
End the GRANT ALL statements on the sequences whose owner a migration drops, and forget those sequences.
*/
export function dropOwnedSequences(state: SchemaState, isDropped: (owner: SequenceOwner) => boolean): void {
    for (const [sequence, owner] of state.sequences) {
        if (owner === undefined || !isDropped(owner)) continue;
        state.sequences.delete(sequence);
        state.grantAllStatements.delete(sequence);
    }
}

/**
Follow the column that owns a sequence through a rename of that column.
*/
export function renameOwnerColumn(state: SchemaState, table: string, previous: string, name: string): void {
    for (const owner of state.sequences.values())
        if (owner?.table === table && owner.column === previous) owner.column = name;
}
