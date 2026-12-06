export const JSON_CALL_CASES = [
    {
        name: 'the pairs of a JSON object call on a line past the print width',
        sql: "INSERT INTO app.events (payload) VALUES (jsonb_build_object('id', 1, 'name', 'one', 'price', 10));\n",
        lines: [1],
        fixed: `INSERT INTO app.events (payload) VALUES (jsonb_build_object(
    'id', 1,
    'name', 'one',
    'price', 10
));
`,
    },
    {
        name: 'a JSON object call with one argument per line that fits on one line',
        sql: `SELECT json_build_object(
    'id',
    1,
    'name',
    'one'
);
`,
        lines: [1],
        fixed: "SELECT json_build_object('id', 1, 'name', 'one');\n",
    },
    {
        name: 'a JSON object call with one argument per line past the print width',
        sql: `SELECT jsonb_build_object(
    'identifier',
    1,
    'description',
    'a long description'
);
`,
        lines: [1],
        fixed: `SELECT jsonb_build_object(
    'identifier', 1,
    'description', 'a long description'
);
`,
    },
    {
        name: 'a JSON object call inside a call, both past the print width',
        sql: "SELECT jsonb_build_object('item', jsonb_build_object('identifier', 1, 'description', 'a long description'), 'count', 2);\n",
        lines: [1],
        fixed: `SELECT jsonb_build_object(
    'item', jsonb_build_object(
        'identifier', 1,
        'description', 'a long description'
    ),
    'count', 2
);
`,
    },
    {
        // The outer call keeps its form, so the finding stands at the inner call.
        name: 'a broken JSON object call inside a call that fits on its line',
        sql: `SELECT jsonb_build_object(
    'item', jsonb_build_object(
        'id', 1,
        'name', 'one'
    ),
    'count', 2
);
`,
        lines: [2],
        fixed: `SELECT jsonb_build_object(
    'item', jsonb_build_object('id', 1, 'name', 'one'),
    'count', 2
);
`,
    },
    {
        name: 'the pairs of a JSON object call in a file with CRLF line ends',
        sql: `SELECT json_build_object(
    'id', 1, 'name', 'one'
);
`.replaceAll('\n', '\r\n'),
        lines: [1],
        fixed: "SELECT json_build_object('id', 1, 'name', 'one');\r\n",
    },
    {
        name: 'a JSON object call in an expression of a PL/pgSQL body',
        sql: `CREATE FUNCTION app.item_payload(p_id bigint) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
    RETURN jsonb_build_object('id', p_id, 'name', 'one', 'price', 10);
END $$;
`,
        lines: [3],
        fixed: `CREATE FUNCTION app.item_payload(p_id bigint) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
    RETURN jsonb_build_object(
        'id', p_id,
        'name', 'one',
        'price', 10
    );
END $$;
`,
    },
    {
        // A parameter spans lines only inside the call of its default, which the list lays out.
        name: 'parameters with a broken JSON object call as a default',
        sql: `CREATE FUNCTION app.f(p_a int, p_meta jsonb DEFAULT jsonb_build_object(
    'a', 1,
    'b', 2
)) RETURNS void LANGUAGE sql AS $$ SELECT 1 $$;
`,
        lines: [1],
        fixed: `CREATE FUNCTION app.f(
    p_a int,
    p_meta jsonb DEFAULT jsonb_build_object('a', 1, 'b', 2)
) RETURNS void LANGUAGE sql AS $$ SELECT 1 $$;
`,
    },
    {
        name: 'a JSON object call in pg_catalog on a line past the print width',
        sql: "SELECT pg_catalog.jsonb_build_object('identifier', 1, 'description', 'a long description');\n",
        lines: [1],
        fixed: `SELECT pg_catalog.jsonb_build_object(
    'identifier', 1,
    'description', 'a long description'
);
`,
    },
    {
        // The name that CREATE FUNCTION defines is no call, so its parameters stand one per line.
        name: 'the parameters of a function named jsonb_build_object',
        sql: 'CREATE FUNCTION jsonb_build_object(p_a text, p_b integer, p_c text, p_d integer) RETURNS jsonb LANGUAGE sql AS $$ SELECT NULL::jsonb $$;\n',
        lines: [1],
        fixed: `CREATE FUNCTION jsonb_build_object(
    p_a text,
    p_b integer,
    p_c text,
    p_d integer
) RETURNS jsonb LANGUAGE sql AS $$ SELECT NULL::jsonb $$;
`,
    },
    {
        name: 'the parameters of a procedure named jsonb_build_object',
        sql: 'CREATE PROCEDURE jsonb_build_object(p_a text, p_b integer, p_c text, p_d integer) LANGUAGE sql AS $$ SELECT 1 $$;\n',
        lines: [1],
        fixed: `CREATE PROCEDURE jsonb_build_object(
    p_a text,
    p_b integer,
    p_c text,
    p_d integer
) LANGUAGE sql AS $$ SELECT 1 $$;
`,
    },
    {
        // The calls inside the outer call keep their form, so the finding stands at the outer call.
        name: 'a JSON object call of a PL/pgSQL body with a broken call in each of its pairs',
        sql: `CREATE FUNCTION app.order_payload(p_id bigint) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
    RETURN jsonb_build_object(
        'order',
        jsonb_build_object(
            'identifier', p_id,
            'description', 'a long description'
        ),
        'customer',
        jsonb_build_object(
            'identifier', p_id,
            'email', 'a long email address'
        )
    );
END $$;
`,
        lines: [3],
        fixed: `CREATE FUNCTION app.order_payload(p_id bigint) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
    RETURN jsonb_build_object(
        'order', jsonb_build_object(
            'identifier', p_id,
            'description', 'a long description'
        ),
        'customer', jsonb_build_object(
            'identifier', p_id,
            'email', 'a long email address'
        )
    );
END $$;
`,
    },
    {
        // The default of p_c spans lines, so the parameters keep their form. Each call stands on a line past the print
        // width, so it breaks.
        name: 'JSON object calls as defaults of parameters with a default that spans lines',
        sql: `CREATE FUNCTION app.f(p_a jsonb DEFAULT json_build_object('a', 1, 'b', 2), p_b jsonb DEFAULT json_build_object('c', 3, 'd', 4), p_c integer DEFAULT (SELECT
1)) RETURNS void LANGUAGE sql AS $$ SELECT 1 $$;
`,
        lines: [1, 1],
        fixed: `CREATE FUNCTION app.f(p_a jsonb DEFAULT json_build_object(
    'a', 1,
    'b', 2
), p_b jsonb DEFAULT json_build_object(
    'c', 3,
    'd', 4
), p_c integer DEFAULT (SELECT
1)) RETURNS void LANGUAGE sql AS $$ SELECT 1 $$;
`,
    },
    {
        // The last argument of the outer call spans lines, so the outer call keeps its form.
        name: 'JSON object calls three deep in a call with an argument that spans lines',
        sql: `SELECT json_build_object('a', json_build_object('b', json_build_object('c', 1, 'd', 2), 'e', 3), 'g', (SELECT
1));
`,
        lines: [1],
        fixed: `SELECT json_build_object('a', json_build_object(
    'b', json_build_object('c', 1, 'd', 2),
    'e', 3
), 'g', (SELECT
1));
`,
    },
] as const;
export const JSON_CALL_PASSES = [
    {
        name: 'a JSON object call with one pair',
        sql: `SELECT jsonb_build_object(
    'id', 1
);
`,
    },
    {
        name: 'a JSON object call that ends in a comment',
        sql: `SELECT jsonb_build_object(
    'id', 1, 'name', 'one' -- The keys of an item.
);
`,
    },
    {
        name: 'a JSON object call with an argument that spans lines',
        sql: `SELECT jsonb_build_object(
    'id', 1,
    'name', concat(
        'a', 'b'
    )
);
`,
    },
    {
        name: 'a JSON object call with a key that has no value',
        sql: `SELECT jsonb_build_object(
    'id', 1,
    'name'
);
`,
    },
    {
        name: 'a call of a function of another schema named jsonb_build_object',
        sql: "SELECT app.jsonb_build_object('identifier', 1, 'description', 'a long description');\n",
    },
    {
        name: 'a JSON object call in a PL/v8 body',
        sql: `CREATE FUNCTION app.item_payload() RETURNS jsonb LANGUAGE plv8 AS $$
    const query = \`SELECT jsonb_build_object('identifier', 1, 'description', 'a long description')\`;
    return plv8.execute(query)[0];
$$;
`,
    },
] as const;
// Calls broken inside each other that fit on one line at a print width of 120: one fix joins them all.
export const NESTED_JSON_CALLS = [
    {
        name: 'a call inside a call',
        sql: `SELECT json_build_object(
    'a', json_build_object(
        'b', 1,
        'c', 2
    ),
    'd', 3
);
`,
        fixed: "SELECT json_build_object('a', json_build_object('b', 1, 'c', 2), 'd', 3);\n",
    },
    {
        name: 'two calls inside a call',
        sql: `SELECT json_build_object(
    'a', json_build_object(
        'b', 1,
        'c', 2
    ),
    'd', json_build_object(
        'e', 3,
        'f', 4
    )
);
`,
        fixed: "SELECT json_build_object('a', json_build_object('b', 1, 'c', 2), 'd', json_build_object('e', 3, 'f', 4));\n",
    },
    {
        name: 'calls three deep',
        sql: `SELECT json_build_object(
    'a', json_build_object(
        'b', json_build_object(
            'c', 1,
            'd', 2
        ),
        'e', 3
    ),
    'f', 4
);
`,
        fixed: "SELECT json_build_object('a', json_build_object('b', json_build_object('c', 1, 'd', 2), 'e', 3), 'f', 4);\n",
    },
] as const;
