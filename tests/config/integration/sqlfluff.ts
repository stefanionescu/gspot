// postgres
export const BODY_REFERENCES = `CREATE FUNCTION app.scores(p_id INT) RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
    v_result INT;
BEGIN
    SELECT a.id
    INTO v_result
    FROM app.a AS a INNER JOIN app.b AS b ON a.id = b.id
    WHERE a.id = p_id AND b.id = missing_id;
    UPDATE app.a AS a
    SET scores = ARRAY(
        SELECT u.stored + u.added
        FROM unnest(a.scores, d.scores) WITH ORDINALITY AS u (stored, added, element)
        ORDER BY u.element
    )
    FROM app.d AS d
    WHERE a.id = d.id;
    RETURN v_result;
END
$$;
CREATE FUNCTION app.read_names(p_name TEXT) RETURNS TEXT LANGUAGE sql AS $$
    SELECT t.name COLLATE "C" FROM app.t AS t WHERE t.name = normalize(p_name, nfkc);
$$;
CREATE FUNCTION app.sibling() RETURNS INT LANGUAGE sql AS $$
    WITH taken AS (SELECT a.id FROM app.a AS a)
    SELECT a.id FROM taken AS t WHERE t.id = 1;
$$;
CREATE FUNCTION app.changes() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.name := lower(NEW.name);
    INSERT INTO app.a AS a (id, scores)
    VALUES (NEW.id, NEW.scores)
    ON CONFLICT (id) DO UPDATE
    SET scores = ARRAY(
        SELECT u.stored + u.added
        FROM unnest(a.scores, excluded.scores) WITH ORDINALITY AS u (stored, added, element)
        ORDER BY u.element
    );
    RETURN NEW;
END
$$;
CREATE FUNCTION app.pages(ids INT[]) RETURNS SETOF INT LANGUAGE sql AS $$
    SELECT app.measure(o, x.page)
    FROM unnest(ids) AS o
    CROSS JOIN LATERAL app.items(o) AS x (page);
$$;
CREATE FUNCTION app.by_id(p_id INT) RETURNS SETOF app.t LANGUAGE sql AS $$
    SELECT * FROM app.t AS t WHERE t.id = p_id;
$$;
`;
export const MULTILINE_FIX = `BEGIN;
SAVEPOINT
    "one";
SELECT 1;
ROLLBACK TO
    SAVEPOINT "one";
SELECT 2;
RELEASE "one";
COMMIT;

SELECT a.id
FROM app.areas AS a
WHERE a.box OPERATOR (
    "ext". /* keep */ &&
) a.bounds;
`;
export const MULTILINE_SQL = `BEGIN;
SAVEPOINT
    "one";
select 1;
ROLLBACK TO
    SAVEPOINT "one";
select 2;
RELEASE "one";
COMMIT;
SELECT "é" OPERATOR (
    "ext". /* keep */ &&
) 1 AS ok where TRUE;
SELECT 'OPERATOR (fake.&&)' AS symbol; -- OPERATOR (fake.&&)
`;
export const OFFSET_FORMS = `SELECT id FROM app.things OFFSET /* plan */ 0;
SELECT id FROM app.things OFFSET (0);
SELECT id FROM app.things OFFSET 00;
SELECT id FROM app.things OFFSET 0 ROWS;
SELECT id FROM app.things LIMIT ALL OFFSET 0;
SELECT id FROM app.things OFFSET 0 LIMIT ALL;
SELECT id FROM app.things OFFSET (1) ROWS;
SELECT id FROM app.things OFFSET ($1);
SELECT id FROM app.things LIMIT 1 OFFSET (0);
SELECT id FROM app.things OFFSET 0 ROWS FETCH FIRST 2 ROWS ONLY;
SELECT id FROM (SELECT id FROM app.things OFFSET /* plan */ 0) AS t LIMIT 1;
SELECT id FROM app.things LIMIT ALL OFFSET 1;
`;
export const OFFSET_SQL = `SELECT id FROM app.things OFFSET 0;
SELECT id FROM app.things LIMIT 1 OFFSET 0;
SELECT id FROM app.things OFFSET 1;
SELECT id FROM app.things OFFSET $1;
SELECT id FROM (SELECT id FROM app.things OFFSET 0) AS t LIMIT 1;
SELECT id FROM app.things OFFSET 0 FETCH FIRST 1 ROW ONLY;
CREATE FUNCTION app.all_ids() RETURNS SETOF INT LANGUAGE sql AS $$
    SELECT id FROM app.things OFFSET 0;
$$;
`;
export const PARAMETER_COMPARISONS = `CREATE FUNCTION app.equals_three(a INT) RETURNS BOOLEAN LANGUAGE sql
RETURN a = 3;

CREATE FUNCTION app.is_pair(p_id INT, p_name TEXT) RETURNS BOOLEAN LANGUAGE sql
RETURN EXISTS (SELECT 1 FROM (SELECT p_id, p_name) AS t (id, name));

CREATE FUNCTION app.bad() RETURNS BOOLEAN LANGUAGE sql
RETURN 1 = 3;

SELECT id + 1, id + 2 FROM app.things;
`;
export const PARAMETER_SCOPES = `CREATE FUNCTION app.find_ids(p_id INT, INOUT p_value INT, OUT p_out INT) LANGUAGE sql
BEGIN ATOMIC
    SELECT t.id, p_id, p_value, p_out FROM app.things AS t INNER JOIN app.items AS u ON t.id = u.id;
END;
CREATE FUNCTION app.more(INT, "Key" INT) RETURNS TABLE (label INT) LANGUAGE sql
BEGIN ATOMIC
    SELECT t.id AS p_id FROM app.things AS t INNER JOIN app.items AS u ON t.id = u.id WHERE t.id = "Key" AND u.id = key;
    SELECT t.p_id, p_id, label FROM app.things AS t INNER JOIN app.items AS u ON t.id = u.id;
END;
CREATE FUNCTION app.mixed(P_ID INT) RETURNS INT LANGUAGE sql
BEGIN ATOMIC
    SELECT p_id, t.id FROM app.things AS t;
    SELECT t.id, p_id FROM app.things AS t;
    SELECT p_id, t.id, missing FROM app.things AS t;
END;
CREATE FUNCTION app.quoted(p_id INT) RETURNS INT LANGUAGE sql AS $$
    SELECT t.id FROM app.things AS t INNER JOIN app.items AS u ON t.id = u.id WHERE t.id = p_id AND u.id = p_unknown;
$$;
CREATE FUNCTION app.nested(p_id INT) RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
    v_id INT := p_id;
BEGIN
    FOR n IN 1..3 LOOP
        SELECT t.id INTO v_id FROM app.things AS t INNER JOIN app.items AS u ON u.id = t.id
        WHERE t.id = p_id AND u.id = v_id AND t.id = n AND u.id = p_unknown;
    END LOOP;
    SELECT t.id INTO v_id FROM app.things AS t INNER JOIN app.items AS u ON u.id = t.id WHERE t.id = n;
    RETURN v_id;
END
$$;
`;
export const POSTGRES_SYNTAX_SQL = `CREATE FUNCTION app.same_id(p_left INT, p_right INT) RETURNS BOOLEAN LANGUAGE sql
RETURN p_left = p_right;

CREATE FUNCTION app.find_ids(p_id INT, p_ids INT[]) RETURNS INT LANGUAGE sql
RETURN (
    SELECT t.id
    FROM app.things AS t
    WHERE t.id = p_id AND t.id = ANY ($2) AND EXISTS (SELECT 1)
);

SELECT a.id
FROM app.areas AS a
WHERE a.box OPERATOR (extensions.&&) a.bounds;

SELECT a.id
FROM app.areas AS a
WHERE a.box OPERATOR (extensions.@>) a.bounds AND a.bounds OPERATOR (extensions.<@) a.box;
`;
export const REFERENCE_SQL = `CREATE FUNCTION app.find_id("Key" INT) RETURNS INT LANGUAGE sql
BEGIN ATOMIC
    SELECT t.id FROM app.things AS t INNER JOIN app.users AS u ON t.id = u.id WHERE u.id = "Key" AND t.id = p_missing;
END;
`;

// savepoints
export const SAVEPOINT_SQL = `BEGIN;
SAVEPOINT "one";
SELECT 1;
ROLLBACK TO SAVEPOINT "one";
ROLLBACK TO "one";
RELEASE SAVEPOINT "one";
COMMIT;
`;

// style
export const SQL_FUNCTION_SOURCE = `CREATE FUNCTION get_user_name() RETURNS TEXT AS $$ SELECT 'Alex'; $$ LANGUAGE sql;
SELECT get_user_name();
`;
export const SQL_SANDBOX = {
    configurations: ['sql'],
    files: {},
} as const;
export const SQLFLUFF_DIALECT_SETTINGS = {
    tables: `[sql]
dialect = "postgres"
[[scope]]
path = "warehouse"
[scope.sql]
dialect = "duckdb"
[[scope]]
path = "warehouse/child"
`,
} as const;
export const SQLFLUFF_STYLE_SAMPLES = [
    {
        check: 'sql/sqlfluff',
        files: {
            'orders.sql': `SELECT
    status,
    count(*) AS total
FROM orders
GROUP BY 1
ORDER BY 1;
`,
        },
        expected: { file: 'orders.sql', line: 5, rule: 'AM06' },
        findings: [
            { file: 'orders.sql', line: 5, rule: 'AM06' },
            { file: 'orders.sql', line: 6, rule: 'AM06' },
        ],
        corrected: {
            files: {
                'orders.sql': `SELECT
    status,
    count(*) AS total
FROM orders
GROUP BY status
ORDER BY status;
`,
            },
        },
    },
    {
        check: 'sql/sqlfluff',
        files: {
            'orders.sql': `SELECT id
FROM orders
WHERE status != 'done';
`,
        },
        expected: { file: 'orders.sql', line: 3, rule: 'CV01' },
        corrected: {
            files: {
                'orders.sql': `SELECT id
FROM orders
WHERE status <> 'done';
`,
            },
        },
    },
    {
        check: 'sql/sqlfluff',
        apply: true,
        settings: '[sql]\ndialect = "postgres"\n',
        files: { 'orders.sql': 'SELECT cast(id AS TEXT) AS id_text\nFROM orders;\n' },
        expected: { file: 'orders.sql', line: 1, rule: 'CV11' },
        corrected: { files: { 'orders.sql': 'SELECT id::TEXT AS id_text\nFROM orders;\n' } },
    },
] as const;
export const WILDCARD_SELECT_SQL = 'SELECT * FROM orders;\n';
