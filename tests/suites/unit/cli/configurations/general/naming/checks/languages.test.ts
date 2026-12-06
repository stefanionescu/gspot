import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { listSqlIdentifiers } from '#cli/configurations/general/naming/checks/languages/sql.ts';

import {
    SQL_DECLARATIONS,
    SQL_SOURCE_NAMES,
    QUALIFIED_SQL_NAMES,
    QUALIFIED_FUNCTION_DECLARATION,
} from '#tests/config/configurations/general/naming/languages.ts';

test('every SQL name comes with its category and line', async () => {
    const cache = { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const { identifiers: found } = await listSqlIdentifiers('schema.sql', SQL_DECLARATIONS, cache);
    expect(found.map((identifier) => [identifier.category, identifier.name, identifier.line])).toStrictEqual([
        ...SQL_SOURCE_NAMES,
    ]);
});
test('psql variables are not names, and quoted names keep their positions', async () => {
    const source = '\\set table accounts\nCREATE TABLE :table ("createdAt" int);\nCREATE TABLE :"id" (id int);';
    const cache = { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const { identifiers } = await listSqlIdentifiers('schema.sql', source, cache);
    expect(identifiers.map(({ name, line, column }) => ({ name, line, column }))).toStrictEqual([
        { name: 'createdAt', line: 2, column: 23 },
        { name: 'id', line: 3, column: 21 },
    ]);
});
test('a qualified SQL name with spaces around its dots and quoted parts gives the position of its last part', async () => {
    const source =
        'CREATE TABLE "my.app" . "Accounts" (id int);\nCREATE FUNCTION app . "Touch""Up"() RETURNS void LANGUAGE sql AS $$ SELECT 1 $$;';
    const cache = { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const { identifiers } = await listSqlIdentifiers('schema.sql', source, cache);
    expect(identifiers.map(({ name, line, column }) => ({ name, line, column }))).toStrictEqual([
        { name: 'Accounts', line: 1, column: 26 },
        { name: 'id', line: 1, column: 37 },
        { name: 'Touch"Up', line: 2, column: 24 },
    ]);
});
test('qualified SQL function and parameter names use their own declaration positions', async () => {
    const cache = { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const { identifiers: found } = await listSqlIdentifiers('schema.sql', QUALIFIED_FUNCTION_DECLARATION, cache);
    expect(found.map(({ category, name, line, column }) => ({ category, name, line, column }))).toStrictEqual([
        ...QUALIFIED_SQL_NAMES,
    ]);
});
