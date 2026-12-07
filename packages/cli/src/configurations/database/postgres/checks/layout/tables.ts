import type { SqlStatement } from '#cli/types/parsers.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { listSqlTokens, listNodeFields, listTextOffsets } from '#cli/parsers/code/sql.ts';
import { MASK_FILLER, COMMENT_TOKENS } from '#cli/config/configurations/postgres/layout.ts';
import type { Migration, TableEntry, PostgresLayoutFinding } from '#cli/types/configurations/postgres.ts';

import {
    splitEntries,
    maskNestedText,
    listTopParentheses,
} from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';
import {
    REFERENCES_END,
    REFERENCES_WORD,
    TIMESTAMP_COLUMNS,
    FOREIGN_KEY_ACTIONS,
    TABLE_LAYOUT_MESSAGES,
    STATEMENT_LAYOUT_RULES,
    TABLE_CONSTRAINT_ORDER,
    FOREIGN_KEY_ACTIONS_MESSAGE,
} from '#cli/config/configurations/postgres/statement-layout.ts';

/**
Split a CREATE TABLE into its entries, each with its node of the parse tree. An entry runs from its first to its last
token that is no comment, so a comment beside an entry stands outside it. A statement of another kind has none.
*/
function listTableEntries(source: string, statement: SqlStatement): TableEntry[] {
    if (statement.kind !== 'CreateStmt') return [];
    const tokens = listSqlTokens(source).toArray();
    const masked = replaceRanges(source, MASK_FILLER.repeat(source.length), tokens);
    const code = replaceRanges(
        source,
        ' '.repeat(source.length),
        tokens.filter(({ kind }) => COMMENT_TOKENS.has(kind)),
    );
    const [pair] = listTopParentheses(masked);
    const entries = pair === undefined ? [] : splitEntries(code, masked, ...pair);
    return (statement.fields.tableElts ?? []).flatMap((node, index) => {
        const entry = entries[index];
        return entry === undefined ? [] : [{ ...entry, node }];
    });
}

/**
List the faults of a CREATE TABLE that no edit fixes, as a fix that moves a column changes the table: a table constraint
above a column, created_at and updated_at away from the end of the columns, a constraint of a kind in
TABLE_CONSTRAINT_ORDER inside a column definition, and table constraints out of that order.
*/
function listTableFaults(migration: Migration, statement: SqlStatement): PostgresLayoutFinding[] {
    const entries = listTableEntries(migration.text.slice(statement.start, statement.end), statement);
    const columns = entries.flatMap(({ node, ...range }) =>
        'ColumnDef' in node
            ? [
                  {
                      range,
                      name: node.ColumnDef.colname ?? '',
                      constraints: listNodeFields(node.ColumnDef.constraints, 'Constraint'),
                  },
              ]
            : [],
    );
    const constraints = entries.flatMap(({ node, ...range }) =>
        'Constraint' in node ? [{ range, rank: TABLE_CONSTRAINT_ORDER.indexOf(node.Constraint.contype ?? '') }] : [],
    );
    const lastColumn = columns.at(-1)?.range.start ?? -1;
    const names = columns.map(({ name }) => name);
    // A timestamp column is out of place when a later column is not a timestamp column that TIMESTAMP_COLUMNS lists
    // after it.
    const timestamps = columns.filter(({ name }, index) => {
        const rank = TIMESTAMP_COLUMNS.indexOf(name);
        return rank !== -1 && names.slice(index + 1).some((later) => TIMESTAMP_COLUMNS.indexOf(later) <= rank);
    });
    const located = columns.flatMap(({ range, constraints }) =>
        constraints.flatMap(({ contype = '', location }) =>
            location === undefined || !TABLE_CONSTRAINT_ORDER.includes(contype) ? [] : [{ location, end: range.end }],
        ),
    );
    // The parse tree counts the bytes of the parsed source, which blanks the psql syntax.
    const starts = listTextOffsets(
        migration.source,
        located.map(({ location }) => location),
    );
    const columnConstraints = located.map(({ end }, index) => ({
        start: (starts[index] ?? statement.start) - statement.start,
        end,
    }));
    const unordered = constraints.filter(
        ({ rank }, index) => rank !== -1 && constraints.slice(0, index).some((before) => before.rank > rank),
    );
    const faults = [
        ...constraints
            .filter(({ range }) => range.start < lastColumn)
            .map(({ range }) => ({ range, message: TABLE_LAYOUT_MESSAGES.earlyConstraint })),
        ...timestamps.map(({ range }) => ({ range, message: TABLE_LAYOUT_MESSAGES.timestamps })),
        ...columnConstraints.map((range) => ({ range, message: TABLE_LAYOUT_MESSAGES.columnConstraint })),
        ...unordered.map(({ range }) => ({ range, message: TABLE_LAYOUT_MESSAGES.constraintOrder })),
    ];
    return faults.map(({ range, message }) => ({
        rule: STATEMENT_LAYOUT_RULES.table,
        message,
        range: { start: statement.start + range.start, end: statement.start + range.end },
    }));
}

/**
Report each REFERENCES of a CREATE TABLE or an ALTER TABLE that leaves out ON UPDATE or ON DELETE. A clause runs from
its REFERENCES to the next REFERENCES, the comma before the next command of an ALTER TABLE, or the end of its table
entry.
*/
function listForeignKeyFindings(source: string, statement: SqlStatement): PostgresLayoutFinding[] {
    const ranges =
        statement.kind === 'AlterTableStmt' ? [{ start: 0, end: source.length }] : listTableEntries(source, statement);
    return ranges.flatMap(({ start, end }) => {
        const masked = maskNestedText(source.slice(start, end));
        return masked
            .matchAll(REFERENCES_WORD)
            .flatMap(({ index, 0: word }) => {
                const rest = masked.slice(index + word.length);
                const stop = rest.search(REFERENCES_END);
                const clause = stop === -1 ? rest : rest.slice(0, stop);
                const at = statement.start + start + index;
                return FOREIGN_KEY_ACTIONS.every((action) => action.test(clause))
                    ? []
                    : [
                          {
                              rule: STATEMENT_LAYOUT_RULES.foreignKeyActions,
                              message: FOREIGN_KEY_ACTIONS_MESSAGE,
                              range: { start: at, end: at + word.length },
                          },
                      ];
            })
            .toArray();
    });
}

/**
List the findings of the tables of a migration that no edit fixes: the faults of table-layout, and each foreign key that
leaves out an action.
*/
export function listTableFindings(migration: Migration): PostgresLayoutFinding[] {
    return migration.statements.flatMap((statement) => {
        const source = migration.text.slice(statement.start, statement.end);
        return [...listTableFaults(migration, statement), ...listForeignKeyFindings(source, statement)];
    });
}

/**
List the edits that start the REFERENCES of each foreign key of a CREATE TABLE on its own line, at the indent of the
line where its constraint starts.
*/
export function listTableEdits(migration: Migration, statement: SqlStatement): LayoutEdit[] {
    const { text } = migration;
    const source = text.slice(statement.start, statement.end);
    return listTableEntries(source, statement).flatMap(({ start, end, node }) => {
        if (!('Constraint' in node) || node.Constraint.contype !== 'CONSTR_FOREIGN') return [];
        const masked = maskNestedText(source.slice(start, end));
        const at = masked.search(REFERENCES_WORD);
        const entryStart = statement.start + start;
        const lineBeforeEntry = text.slice(text.lastIndexOf('\n', entryStart - 1) + 1, entryStart);
        const form = `\n${lineBeforeEntry.slice(0, lineBeforeEntry.length - lineBeforeEntry.trimStart().length)}`;
        const range = { start: entryStart + masked.slice(0, at).trimEnd().length, end: entryStart + at };
        if (at === -1 || text.slice(range.start, range.end) === form) return [];
        return [{ rule: STATEMENT_LAYOUT_RULES.table, message: TABLE_LAYOUT_MESSAGES.references, range, form }];
    });
}
