import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { listPostgresTokens } from '#cli/parsers/code/sql/tokens.ts';
import type { SqlOrigin, SqlStatement } from '#cli/types/parsers/sql.ts';
import type { SqlTarget, DependencyStep } from '#cli/types/configurations/postgres/dependencies.ts';
import type { Node, RangeVar, TypeName, Constraint, ObjectWithArgs, VariableSetStmt } from '@pgsql/types';
import { SQL_KINDS, SIMPLE_SQL_NAME, SQL_NAME_COMPONENT } from '#cli/config/configurations/postgres/dependencies.ts';

import {
    PUBLIC_SCHEMA,
    MAX_NAME_BYTES,
    BUILT_IN_SCHEMA,
    SCHEMA_NAME_INDEX,
    CONSTRAINT_SUFFIXES,
} from '#cli/config/configurations/postgres/schema.ts';

function getTargetName(node: Node, kind: string): string | undefined {
    if ('RangeVar' in node) return getRelationName(node.RangeVar);
    if ('List' in node) return getSqlName(node.List.items);
    if (!('String' in node)) return undefined;
    const name = node.String.sval ?? '';
    return kind === 'extension' ? name : quoteIdentifier(name);
}

function getRelationTarget(
    relation: RangeVar | undefined,
    kind: SqlTarget['kind'] = 'relation',
): SqlTarget | undefined {
    if (relation === undefined) return undefined;
    const name = getRelationName(relation);
    return { kind, name };
}

function getCreatedType(statement: SqlStatement): SqlTarget | undefined {
    switch (statement.kind) {
        case 'CreateDomainStmt': {
            return { kind: 'type', name: getSqlName(statement.fields.domainname) };
        }
        case 'CompositeTypeStmt': {
            return getRelationTarget(statement.fields.typevar, 'type');
        }
        case 'CreateRangeStmt':
        case 'CreateEnumStmt': {
            return { kind: 'type', name: getSqlName(statement.fields.typeName) };
        }
        default: {
            return undefined;
        }
    }
}

function getCreatedRelation(statement: SqlStatement): SqlTarget | undefined {
    switch (statement.kind) {
        case 'CreateStmt': {
            return getRelationTarget(statement.fields.relation);
        }
        case 'CreateTableAsStmt': {
            return getRelationTarget(statement.fields.into?.rel);
        }
        case 'ViewStmt': {
            return getRelationTarget(statement.fields.view);
        }
        case 'CreateSeqStmt': {
            return getRelationTarget(statement.fields.sequence, 'sequence');
        }
        default: {
            return getCreatedType(statement);
        }
    }
}

// Cut a name to at most the given bytes, as Postgres cuts a name that is too long, without splitting a character.
export function clipName(name: string, bytes: number): string {
    let clipped = '';
    for (const character of name) {
        if (Buffer.byteLength(clipped + character) > bytes) break;
        clipped += character;
    }
    return clipped;
}

/**
Build the name that Postgres gives a key or an index that a statement leaves unnamed: the table, the columns, and the
label, joined by `_`. A name longer than Postgres allows loses bytes from the longer of the table and the columns first,
and the cut never splits a character.
*/
export function buildDefaultName(table: string, columns: string[], label: string): string {
    const joinedColumns = columns.length === 0 ? [] : [columns.join('_')];
    // The label and the joined columns each follow a `_`.
    const available = MAX_NAME_BYTES - Buffer.byteLength(label) - joinedColumns.length - 1;
    let tableBytes = Buffer.byteLength(table);
    let columnBytes = Buffer.byteLength(joinedColumns.join(''));
    while (tableBytes + columnBytes > available) {
        if (tableBytes > columnBytes) tableBytes -= 1;
        else columnBytes -= 1;
    }
    const clippedColumns = joinedColumns.map((joined) => clipName(joined, columnBytes));
    return [clipName(table, tableBytes), ...clippedColumns, label].join('_');
}

/**
Build the key of a relation, such as a table or a view: its schema, the public schema when the statement names none, a
dot, and its name. The replay keeps no name with a dot in it, so the first dot of a key ends its schema.
*/
export function qualifyRelation(relation: RangeVar | undefined): string {
    const schema = relation?.schemaname;
    const tableSchema = schema === undefined || schema === '' ? PUBLIC_SCHEMA : schema;
    return `${tableSchema}.${relation?.relname ?? ''}`;
}

// A name list ends with the name, after the schema and the database when it names them.
export function qualifyNameList(names: Node[] | undefined): string {
    const path = listNodeFields(names, 'String').map(({ sval = '' }) => sval);
    const schema = path.at(SCHEMA_NAME_INDEX);
    return `${schema === undefined || schema === '' ? PUBLIC_SCHEMA : schema}.${path.at(-1) ?? ''}`;
}

export function buildConstraintName(table: string, node: Constraint, keys: string[]): string {
    const constraintName = node.conname ?? '';
    if (constraintName !== '') return constraintName;
    // Postgres adds a digit to a column name that the INCLUDE columns repeat, so `UNIQUE (p_id) INCLUDE (p_id)` gives
    // `rep_p_id_p_id1_key` where the replay gives `rep_p_id_p_id_key`.
    const included = listNodeFields(node.including, 'String').map(({ sval = '' }) => sval);
    const columns = node.contype === 'CONSTR_PRIMARY' ? [] : [...keys, ...included];
    return buildDefaultName(
        table.slice(table.indexOf('.') + 1),
        columns,
        CONSTRAINT_SUFFIXES[node.contype ?? ''] ?? '',
    );
}

/**
PostgreSQL folds an unquoted identifier to lower case. Keep components quoted
when folding changes the name, or a dot belongs to one component.
*/
export function quoteIdentifier(name: string): string {
    if (SIMPLE_SQL_NAME.test(name)) return name;
    return `"${name.replaceAll('"', '""')}"`;
}

export function listIdentifiers(name: string): string[] {
    const components = name.match(SQL_NAME_COMPONENT);
    if (components?.join('.') !== name) return [];
    return components.map((value) =>
        value.startsWith('"') ? value.slice(1, -1).replaceAll('""', '"') : value.toLowerCase(),
    );
}

export function getSqlName(nodes: Node[] | undefined): string {
    const names = listNodeFields(nodes, 'String').map(({ sval = '' }) => quoteIdentifier(sval));
    return names.join('.');
}

export function getRelationName({ schemaname, relname = '', relpersistence }: RangeVar): string {
    const name = quoteIdentifier(relname);
    if (schemaname === undefined) return relpersistence === 't' ? `pg_temp.${name}` : name;
    return `${quoteIdentifier(schemaname)}.${name}`;
}

export function getTypeName(type: TypeName | undefined): string {
    const name = getSqlName(type?.names);
    const base = name.startsWith('pg_catalog.') ? name.slice('pg_catalog.'.length) : name;
    return (type?.arrayBounds?.length ?? 0) > 0 ? `${base}[]` : base;
}

export function listVisibleNames(name: string, search: string[] | null, kind: SqlTarget['kind']): string[] {
    if (listIdentifiers(name).length > 1) return [name];
    if (search === null) return [];
    const schemas = search.includes(BUILT_IN_SCHEMA) ? search : [BUILT_IN_SCHEMA, ...search];
    // PostgreSQL searches the temporary schema first for relations and types, and never for routines.
    const isRoutine = kind === 'function' || kind === 'procedure';
    const path = isRoutine ? schemas.filter((schema) => schema !== 'pg_temp') : [...schemas];
    if (!isRoutine && !path.includes('pg_temp')) path.unshift('pg_temp');
    return path.map((schema) => `${quoteIdentifier(schema)}.${name}`);
}

export function getSearchPath(setting: VariableSetStmt, search: string[] | null): string[] | null {
    if (setting.kind === 'VAR_SET_CURRENT') return search;
    if (setting.kind !== 'VAR_SET_VALUE') return [PUBLIC_SCHEMA];
    const names = listNodeFields(setting.args, 'A_Const').map(({ sval }) => sval?.sval ?? '');
    if (names.includes('$user')) return null;
    return names.filter((name) => name !== '');
}

export function getRoutineTarget(routine: ObjectWithArgs, kind: string | undefined): SqlTarget {
    const name = getSqlName(routine.objname);
    const parameters = listNodeFields(routine.objfuncargs, 'FunctionParameter');
    const types =
        parameters.length > 0
            ? parameters
                  .filter((parameter) => parameter.mode !== 'FUNC_PARAM_OUT' && parameter.mode !== 'FUNC_PARAM_TABLE')
                  .map((parameter) => parameter.argType)
            : listNodeFields(routine.objargs, 'TypeName');
    return {
        name,
        kind: kind === 'OBJECT_PROCEDURE' ? 'procedure' : 'function',
        exact: true,
        arguments: routine.args_unspecified === true ? undefined : types.map((type) => ({ type: getTypeName(type) })),
    };
}

export function getNodeTarget(node: Node, kind: string | undefined): SqlTarget | undefined {
    if ('ObjectWithArgs' in node) return getRoutineTarget(node.ObjectWithArgs, kind);
    if ('TypeName' in node) return { kind: 'type', name: getSqlName(node.TypeName.names) };
    const key = SQL_KINDS[kind ?? ''];
    if (key === undefined) return undefined;
    const name = getTargetName(node, key);
    return name === undefined ? undefined : { kind: key, name };
}

export function findNameOrigin(step: DependencyStep, name: string): SqlOrigin {
    const { source, statement } = step;
    const first = listIdentifiers(name)[0];
    const token = listPostgresTokens(source.text.slice(statement.start, statement.end)).find(
        (word) => word.text === name || word.text.toLowerCase() === first || word.text === quoteIdentifier(first ?? ''),
    );
    return token === undefined ? step.origin : source.origin(statement.start + token.start);
}

export function getCreatedTarget(statement: SqlStatement): SqlTarget | undefined {
    switch (statement.kind) {
        case 'CreateSchemaStmt': {
            return {
                kind: 'schema',
                name: quoteIdentifier(statement.fields.schemaname ?? statement.fields.authrole?.rolename ?? ''),
            };
        }
        case 'CreateFunctionStmt': {
            return {
                kind: statement.fields.is_procedure === true ? 'procedure' : 'function',
                name: getSqlName(statement.fields.funcname),
            };
        }
        case 'CreateExtensionStmt': {
            return { kind: 'extension', name: statement.fields.extname ?? '' };
        }
        default: {
            return getCreatedRelation(statement);
        }
    }
}

export function getDeclarationName(target: SqlTarget, search: string[] | null): { name: string; schema: string } {
    if (target.kind === 'schema' || target.kind === 'extension') return { schema: '', name: target.name };
    const identifiers = listIdentifiers(target.name);
    const schema = identifiers.at(SCHEMA_NAME_INDEX) ?? search?.[0] ?? PUBLIC_SCHEMA;
    const name = identifiers.length > 1 ? target.name : `${quoteIdentifier(schema)}.${target.name}`;
    return { schema, name };
}
