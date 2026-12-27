import { test, expect } from 'bun:test';
import { openRunCache } from '#cli/system/cache.ts';
import { SQL_REFERENCES } from '#tests/config/parsers/code/plpgsql.ts';
import { listSqlReferences } from '#cli/parsers/code/column-references.ts';
import { parseSqlFile, listPostgresTokens } from '#cli/parsers/code/sql.ts';

test.each([...SQL_REFERENCES])('$name', async ({ text, positions }) => {
    const cache = openRunCache(process.cwd());
    const { source, statements, error } = await parseSqlFile(text, cache);
    expect(error).toBeUndefined();
    const references = listSqlReferences(statements, new Set(['p']));
    const names = listPostgresTokens(source)
        .filter(({ location }) => references.has(location))
        .map(({ text: name, location }) => [name, references.get(location)]);
    expect(names).toStrictEqual(positions.map(([name, kind]) => [name, kind]));
    expect(references.size).toBe(positions.length);
});
