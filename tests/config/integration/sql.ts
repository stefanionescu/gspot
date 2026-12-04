// expressions
// The condition of line 10 holds a keyword and a literal in lower case. The rest of the body is clean: two arguments of
// one RAISE, an assignment, and a NOT before a bracket.
export const BODY_EXPRESSIONS_SQL = `CREATE FUNCTION app.walk(p_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_count INTEGER := 0;
BEGIN
    IF p_id is null THEN
        RETURN v_count;
    END IF;
    RAISE NOTICE '% %', lower(p_id::TEXT), upper(p_id::TEXT);
    v_count := v_count + 1;
    IF NOT (v_count > 0 OR p_id IS NULL) THEN
        RETURN 0;
    END IF;
    RETURN v_count;
END
$$;
`;
export const BODY_EXPRESSION_FINDINGS = [
    { file: 'walk.sql', line: 10, rule: 'CP01' },
    { file: 'walk.sql', line: 10, rule: 'CP04' },
] as const;

// function bodies
export const BODY_JOIN_FINDINGS = [{ line: 5, rule: 'AM05' }] as const;
export const BODY_JOIN_SOURCE = `CREATE FUNCTION app.owner_items(p_name TEXT) RETURNS SETOF UUID LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY select i.id
        FROM app.items AS i
        JOIN app.owners AS o ON i.owner_id = o.id
        WHERE o.name = p_name;
END $$;
`;
export const BODY_QUERY_FINDINGS = [{ line: 3, column: 18, rule: 'CP01', fixable: false }] as const;
export const BODY_QUERY_SOURCE = `CREATE FUNCTION app.owner_items(p_name TEXT) RETURNS SETOF UUID LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY select i.id
        FROM app.items AS i
        INNER JOIN app.owners AS o ON i.owner_id = o.id
        WHERE o.name = p_name;
END $$;
`;

// misreads
export const CORRELATED_LATERAL_SQL = `SELECT
    o.id,
    l.n
FROM app.orders AS o
LEFT JOIN LATERAL (
    WITH picks AS (
        SELECT k.n
        FROM app.pick(o.id) AS k
    )

    SELECT picks.n
    FROM picks
) AS l ON TRUE;
`;
export const FILLING_QUERIES_SQL = `CREATE FUNCTION app.load(p_now TIMESTAMPTZ)
RETURNS TABLE (a TIMESTAMPTZ, b TIMESTAMPTZ)
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_config app.config;
    v_count INTEGER;
    v_max INTEGER;
BEGIN
    SELECT c.*
    INTO v_config
    FROM app.config AS c;
    SELECT
        count(*),
        max(x.n)
    INTO v_count, v_max
    FROM app.items AS x;
    RETURN QUERY SELECT
        p_now,
        p_now;
END
$$;
`;
export const INTO_GAP_SQL = `CREATE FUNCTION app.find(p_id UUID)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_id UUID;
BEGIN
    SELECT x.id INTO v_id FROM app.items AS x WHERE x.id = p_id;
    RETURN v_id;
END
$$;
`;
export const KEYWORD_CALLS_SQL = `SELECT t.id
FROM app.items AS t
WHERE
    t.id = ANY (ARRAY[1, 2])
    AND EXISTS (
        SELECT 1
        FROM app.items AS u
        WHERE u.id = t.id
    );
`;
export const ROWS_FROM_SQL = `SELECT
    o.id,
    r.variant_id,
    r.n
FROM app.orders AS o
LEFT JOIN ROWS FROM (jsonb_to_recordset(o.variants) AS (variant_id UUID)) WITH ORDINALITY AS r (variant_id, n) ON TRUE;
`;
export const SPECIAL_NAMES_SQL = `CREATE FUNCTION app.touch()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    UPDATE app.items SET seen = TRUE WHERE id = NEW.id AND kind = TG_TABLE_NAME;
    UPDATE app.items SET seen = FALSE WHERE id = old.id;
    RETURN NEW;
END
$$;

CREATE TRIGGER trg_items_touch
AFTER UPDATE ON app.items
FOR EACH ROW
WHEN (OLD.id IS DISTINCT FROM new.id)
EXECUTE FUNCTION app.touch();
`;
