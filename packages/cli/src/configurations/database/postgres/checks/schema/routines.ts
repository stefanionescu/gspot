import { getPosition } from '#cli/system/text/positions.ts';
import type { TypeName, ObjectWithArgs } from '@pgsql/types';
import type { SqlStatement } from '#cli/types/parsers/sql.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { moveEntry } from '#cli/configurations/database/postgres/checks/schema/state.ts';
import { qualifyNameList, isCompatibleKind } from '#cli/configurations/database/postgres/checks/schema/names.ts';

import {
    PUBLIC_SCHEMA,
    ROUTINE_KINDS,
    BUILT_IN_SCHEMA,
    AMBIGUOUS_ROUTINE_RULE,
} from '#cli/config/configurations/postgres/schema.ts';
import type {
    Migration,
    SchemaState,
    FunctionMove,
    DatabaseFunction,
    MigrationStatement,
} from '#cli/types/configurations/postgres/schema.ts';

/**
List the argument types of a function for its key. The grammar puts `pg_catalog` before the SQL spelling of a built-in
type, such as `integer`, and not before its catalog name, such as `int4`, so the key leaves it out. The replay reads an
unqualified name as a name in `public`, so the key leaves `public` out as well.
*/
export function listArgumentTypes(parameters: Array<TypeName | undefined>): string[] {
    return parameters.map((parameter) => {
        const path = listNodeFields(parameter?.names, 'String').map(({ sval = '' }) => sval);
        const type = (path[0] === BUILT_IN_SCHEMA || path[0] === PUBLIC_SCHEMA ? path.slice(1) : path).join('.');
        return (parameter?.arrayBounds?.length ?? 0) > 0 ? `${type}[]` : type;
    });
}

export function isRoutineKind(routine: DatabaseFunction, kind = ''): boolean {
    const expected = ROUTINE_KINDS.get(kind);
    if (expected === undefined) return false;
    return isCompatibleKind(routine.procedure ? 'procedure' : 'function', expected);
}

/**
An explicit empty list is a zero-argument signature. An absent list names the only matching routine of
the requested kind. An unknown routine can be external to these migrations.
*/
export function findRoutineKey(
    state: SchemaState,
    routine: ObjectWithArgs,
    kind: string | undefined,
    { migration, statement }: MigrationStatement,
): string | undefined {
    const name = qualifyNameList(routine.objname);
    const types = listArgumentTypes(listNodeFields(routine.objargs, 'TypeName'));
    const signature = `${name}(${types.join(',')})`;
    if (routine.args_unspecified !== true) {
        const routine = state.functions.get(signature);
        return routine === undefined || isRoutineKind(routine, kind) ? signature : undefined;
    }
    const keys = state.functions
        .entries()
        .filter(([, routine]) => routine.name === name && isRoutineKind(routine, kind))
        .map(([key]) => key)
        .toArray();
    if (keys.length === 0) return state.functions.has(signature) ? undefined : signature;
    if (keys.length === 1) return keys[0];
    state.issues.push({
        file: migration.path,
        ...getPosition(migration.text, statement.start),
        rule: AMBIGUOUS_ROUTINE_RULE,
        message: `${name} matches several routines. Specify the input types to select one of ${keys.join(', ')}.`,
    });
    return undefined;
}

/**
Move a function that ALTER FUNCTION renames or moves to another schema.
*/
export function moveFunctions(
    state: SchemaState,
    { object: declaration, newname, newschema }: FunctionMove,
    kind: string,
    at: MigrationStatement,
): void {
    if (declaration === undefined || !('ObjectWithArgs' in declaration)) return;
    const routine = declaration.ObjectWithArgs;
    const routineName = qualifyNameList(routine.objname);
    // The replay keeps no name with a dot in it, so the first dot of a key ends its schema.
    const dot = routineName.indexOf('.');
    const schema = routineName.slice(0, dot);
    const bareName = routineName.slice(dot + 1);
    const movedSchema = newschema ?? schema;
    const moved = `${movedSchema === '' ? PUBLIC_SCHEMA : movedSchema}.${newname ?? bareName}`;
    const key = findRoutineKey(state, routine, kind, at);
    if (key === undefined) return;
    const defined = state.functions.get(key);
    if (defined === undefined) return;
    defined.schema = movedSchema;
    defined.name = moved;
    moveEntry(state.functions, key, `${defined.name}(${defined.argumentTypes.join(',')})`);
}

/**
Apply a DROP FUNCTION, DROP PROCEDURE, or DROP ROUTINE.
*/
export function applyDropFunction(statement: SqlStatement<'DropStmt'>, state: SchemaState, migration: Migration): void {
    for (const routine of listNodeFields(statement.fields.objects, 'ObjectWithArgs')) {
        const key = findRoutineKey(state, routine, statement.fields.removeType, { statement, migration });
        if (key !== undefined) state.functions.delete(key);
    }
}

export function dropFunctions(state: SchemaState, isDropped: (routine: DatabaseFunction) => boolean): void {
    for (const [key, routine] of state.functions) if (isDropped(routine)) state.functions.delete(key);
}
