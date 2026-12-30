// executable SQL
export const QUERY_TARGETS = `WITH visible AS (SELECT a.id FROM app.accounts AS a)
INSERT INTO log (id)
SELECT visible.id FROM visible
WHERE app.allowed(visible.id::app.account_id);
UPDATE log AS l SET id=l.id, paid=true;
CALL app.save(1);`;
export const QUERY_VALUES = [
    { value: "format('SELECT %I',labels[1])", sql: 'SELECT "visible"', word: 'visible' },
    { value: "'SELECT it''s ' || 'ready()'", sql: "SELECT it's ready()", word: 'ready' },
    { value: `format('SELECT %2$I(%1$L)', 'two', 'total')`, sql: `SELECT "total"('two')`, word: 'total' },
    {
        value: `format('SELECT 1 FROM %I WHERE id=%L', 'entries', user_id)`,
        sql: 'SELECT 1 FROM "entries" WHERE id=NULL',
        word: 'entries',
    },
    {
        value: "format('SELECT %I FROM app.users', tg_argv[v_index+1])",
        sql: 'SELECT "visible" FROM app.users',
        word: 'visible',
    },
    { value: String.raw`E'α\nSELECT app.go()'`, sql: 'α\nSELECT app.go()', word: 'go' },
    { value: '$cmd$SELECT café, missing()$cmd$', sql: 'SELECT café, missing()', word: 'missing' },
];

// plpgsql
export const PLPGSQL_FUNCTION_SQL = `CREATE FUNCTION app.sync_order(p_order_id uuid, p_note text DEFAULT NULL)
RETURNS SETOF uuid
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    c_limit CONSTANT integer := 50;
    v_total integer := 0;
    v_id uuid;
    r record;
BEGIN
    -- Count the orders first.
    SELECT count(*)
    INTO v_total
    FROM app.orders AS o
    WHERE o.id = p_order_id;
    INSERT INTO app.audit (order_id)
    VALUES (p_order_id)
    RETURNING id INTO v_id;
    PERFORM app.touch(v_id);
    FOR r IN
        SELECT o.id FROM app.orders AS o LIMIT c_limit
    LOOP
        IF r.id IS NULL THEN
            CONTINUE;
        END IF;
    END LOOP;
    RETURN QUERY SELECT o.id
        FROM app.orders AS o;
    BEGIN
        UPDATE app.orders SET note = p_note WHERE id = p_order_id;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE WARNING 'update failed: %', SQLERRM;
    END;
END
$$;
`;
export const SQL_LANGUAGE_FUNCTION = 'CREATE FUNCTION app.one() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\n';
// The statements of each body, each at its first word. A PERFORM, which the body places as a SELECT one character into
// its keyword, and an expression, such as the initial value of a variable, list no statement.
export const BODY_STATEMENT_CASES = [
    {
        name: 'an array of a table row type as the return type',
        sql: `CREATE FUNCTION app.rows() RETURNS app.orders[] LANGUAGE plpgsql AS $$
BEGIN
    SELECT 1;
    RETURN NULL;
END $$;
`,
        statements: [{ kind: 'SelectStmt', line: 3, column: 5 }],
    },
    {
        name: 'an array of a table row type in a multiple target list',
        sql: `CREATE FUNCTION app.total() RETURNS int LANGUAGE plpgsql AS $$
DECLARE
    v_rows app.orders[];
    v_count int;
BEGIN
    SELECT array_agg(o), count(*) INTO v_rows, v_count FROM app.orders AS o;
    RETURN v_count;
END $$;
`,
        statements: [{ kind: 'SelectStmt', line: 6, column: 5 }],
    },
    {
        name: 'a PL/pgSQL body',
        sql: PLPGSQL_FUNCTION_SQL,
        statements: [
            { kind: 'SelectStmt', line: 13, column: 5 },
            { kind: 'InsertStmt', line: 17, column: 5 },
            { kind: 'SelectStmt', line: 22, column: 9 },
            { kind: 'SelectStmt', line: 28, column: 18 },
            { kind: 'UpdateStmt', line: 31, column: 9 },
        ],
    },
    { name: 'a SQL body', sql: SQL_LANGUAGE_FUNCTION, statements: [{ kind: 'SelectStmt', line: 1, column: 62 }] },
] as const;
export const CONDITIONAL_DELETE = `DO $$
BEGIN
    IF app.is_ready() THEN
        DELETE FROM app.items;
    END IF;
END
$$;
`;
export const MULTIBYTE_INTO = `DO $$
DECLARE "数" integer;
BEGIN
    SELECT 1 INTO "数" FROM data;
END $$;`;
// What the body places as SQL: its queries, and each expression behind a SELECT that takes the columns before it. A
// trailing INTO ends its query, so that query leaves no blank. The loop over the generic record `r` reads its columns by
// name, so its query does not fill by position.
export const PLPGSQL_LINT_QUERIES = [
    { line: 7, column: 26, text: 'SELECT 50;', source: '50', positional: true, blanked: [] },
    { line: 8, column: 17, text: 'SELECT 0;', source: '0', positional: true, blanked: [] },
    {
        line: 13,
        column: 5,
        text: 'SELECT count(*)',
        source: 'SELECT count(*)',
        positional: true,
        blanked: ['INTO v_total'],
    },
    {
        line: 17,
        column: 5,
        text: 'INSERT INTO app.audit (order_id)',
        source: 'INSERT INTO app.audit (order_id)',
        positional: true,
        blanked: [],
    },
    {
        line: 20,
        column: 6,
        text: 'SELECT app.touch(v_id);',
        source: 'ERFORM app.touch(v_id)',
        positional: true,
        blanked: [],
    },
    {
        line: 22,
        column: 9,
        text: 'SELECT o.id FROM app.orders AS o LIMIT c_limit;',
        source: 'SELECT o.id FROM app.orders AS o LIMIT c_limit',
        positional: false,
        blanked: [],
    },
    { line: 24, column: 5, text: 'SELECT r.id IS NULL;', source: 'r.id IS NULL', positional: true, blanked: [] },
    { line: 28, column: 18, text: 'SELECT o.id', source: 'SELECT o.id', positional: true, blanked: [] },
    {
        line: 31,
        column: 9,
        text: 'UPDATE app.orders SET note = p_note WHERE id = p_order_id;',
        source: 'UPDATE app.orders SET note = p_note WHERE id = p_order_id',
        positional: false,
        blanked: [],
    },
    { line: 34, column: 40, text: 'SELECT SQLERRM;', source: 'SQLERRM', positional: true, blanked: [] },
] as const;
export const PLPGSQL_TOP_STATEMENTS = ['execsql', 'execsql', 'perform', 'fors', 'return_query', 'block'] as const;
// PL/pgSQL counts lines from the line where the body opens, which is line 5 of the file.
export const PLPGSQL_VARIABLES = [
    { name: 'c_limit', line: 3, constant: true, initial: '50', cursor: undefined },
    { name: 'v_total', line: 4, constant: false, initial: '0', cursor: undefined },
    { name: 'v_id', line: 5, constant: false, initial: undefined, cursor: undefined },
    { name: 'r', line: 6, constant: false, initial: undefined, cursor: undefined },
] as const;
export const TRIGGER_ASSIGNMENTS = `CREATE FUNCTION clean() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE label text;
BEGIN
    label := trim(NEW.name);
    NEW.name := upper(label);
    RETURN NEW;
END
$$;
`;
export const UNDECLARED_LOOP_SQL =
    'CREATE FUNCTION app.broken() RETURNS void LANGUAGE plpgsql AS $$ BEGIN FOR r IN SELECT 1 LOOP END LOOP; END $$;\n';

// sql comments
export const NESTED_COMMENT_SQL = [
    '-- 前言',
    '/* outer',
    ' /* nested */',
    '*/',
    'DROP TABLE app.users;',
    '-- Between statements.',
    '/* next */',
    ' SELECT 1;',
].join('\n');
export const QUOTED_PSQL_SOURCES = [
    String.raw`SELECT ':value', E'\\:value', $$:value$$, $body$
\set literal
$body$;`,
    '/* :value /* :nested */ :value */',
    '-- :value',
    'SELECT 1::int;',
] as const;

// sql masks
export const MASKED_SQL = "SELECT 'a (b' AS t -- c (d\nFROM f($$ (e $$);";
export const MASKED_SQL_RESULT = 'SELECT        AS t        \nFROM f(        );';

// sql references
export const SQL_REFERENCES = [
    {
        name: 'a non-lateral subquery can refer to its grandparent but not its siblings',
        text: 'SELECT (SELECT n.total FROM b, (SELECT a.id + b AS total) n) FROM a;',
        positions: [
            ['n', 'qualifier'],
            ['a', 'qualifier'],
        ],
    },
    {
        name: 'a lateral subquery can refer to its siblings',
        text: 'SELECT n.id FROM b, LATERAL (SELECT b.id) n;',
        positions: [
            ['n', 'qualifier'],
            ['b', 'qualifier'],
        ],
    },
    {
        name: 'a lateral subquery cannot see a later alias',
        text: 'SELECT sub.id FROM a, LATERAL (SELECT later AS id) sub, b AS later;',
        positions: [['sub', 'qualifier']],
    },
    {
        name: 'a lateral join sees the left relation and its join condition sees both inputs',
        text: 'SELECT n.id FROM b JOIN LATERAL (SELECT b.id) n ON b.id = n.id;',
        positions: [
            ['n', 'qualifier'],
            ['b', 'qualifier'],
            ['b', 'qualifier'],
            ['n', 'qualifier'],
        ],
    },
    {
        name: 'a join alias hides both input names',
        text: 'SELECT joined, a, b, joined.id FROM (a JOIN b USING (id)) joined;',
        positions: [
            ['joined', 'row'],
            ['joined', 'qualifier'],
        ],
    },
    {
        name: 'unaliased joins expose both inputs',
        text: 'SELECT a, b, p, a.p, missing FROM a JOIN b USING (id);',
        positions: [
            ['a', 'row'],
            ['b', 'row'],
            ['p', 'parameter'],
            ['a', 'qualifier'],
        ],
    },
    {
        name: 'an insert target is visible in the conflict action and hidden from the source',
        text: 'INSERT INTO a SELECT a, p FROM b ON CONFLICT (id) DO UPDATE SET val = excluded.val + a.val;',
        positions: [
            ['p', 'parameter'],
            ['excluded', 'qualifier'],
            ['a', 'qualifier'],
        ],
    },
    {
        name: 'a CTE sees no aliases from its parent query',
        text: 'WITH t AS (SELECT a, p FROM u) SELECT a.id FROM a;',
        positions: [
            ['p', 'parameter'],
            ['a', 'qualifier'],
        ],
    },
] as const;

// text offsets
// The parser gives a location in bytes. `😀` takes four bytes and two JavaScript characters, and `é` two bytes and one
// character. The locations point at `SELECT`, `😀`, and `é`, then at no place and at a place the parser does not know.
export const BYTE_LOCATION_SAMPLE = {
    text: '-- 😀 é\nSELECT 1;',
    locations: [11, 3, 8, undefined, -1],
    offsets: [8, 3, 6, undefined, undefined],
} as const;
