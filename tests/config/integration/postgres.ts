import { BANNER_LINE } from '#tests/config/setup/languages.ts';

// layout fixes
export const LAYOUT_FIXED_SQL = `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (
    id BIGINT NOT NULL,
    title TEXT NOT NULL,
    price NUMERIC,
    description TEXT,
    CONSTRAINT items_pkey PRIMARY KEY (id),
    CONSTRAINT items_price_check CHECK (price > 0 AND price < 1000)
);
CREATE TABLE app.orders (
    id BIGINT NOT NULL,
    item_id BIGINT NOT NULL,
    CONSTRAINT orders_pkey PRIMARY KEY (id),
    CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id)
    REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE RESTRICT
);

${BANNER_LINE}
-- Internal functions
${BANNER_LINE}

CREATE FUNCTION app.add_item(p_id BIGINT, p_title TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
    INSERT INTO app.items (id, title, price, description) VALUES (p_id, p_title, 10, 'new');
    PERFORM pg_notify('items', jsonb_build_object(
        'id', p_id,
        'title', p_title,
        'price', 10,
        'description', 'new',
        'source', 'add_item'
    )::TEXT);
END;
$$;

${BANNER_LINE}
-- Trigger functions
${BANNER_LINE}

CREATE FUNCTION app.touch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

${BANNER_LINE}
-- Triggers
${BANNER_LINE}

CREATE TRIGGER trg_items_touch
BEFORE UPDATE ON app.items
FOR EACH ROW
EXECUTE FUNCTION app.touch();

${BANNER_LINE}
-- Row Level Security
${BANNER_LINE}

CREATE POLICY reader_can_read_items ON app.items
FOR SELECT TO reader
USING (TRUE);

${BANNER_LINE}
-- Grants
${BANNER_LINE}

GRANT SELECT ON TABLE app.items TO reader;
GRANT SELECT ON TABLE app.orders TO reader;
GRANT INSERT (id, title, price, description),
UPDATE (title, price, description),
DELETE
ON TABLE app.items TO editor_with_a_long_role_name_for_items;
REVOKE ALL ON FUNCTION app.a() FROM public;
REVOKE ALL ON FUNCTION app.longer_name() FROM public;

${BANNER_LINE}
-- Rows
${BANNER_LINE}

-- These rows seed the items that the tests read, and this comment runs past the comment width of one hundred and
-- twenty.
INSERT INTO app.items (id, title, price)
VALUES
(1, 'one', 10),
(2, 'two', 20);
`;
export const LAYOUT_UNFIXED_SQL = `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (
    id BIGINT NOT NULL,
    title TEXT NOT NULL,
    price NUMERIC,
    description TEXT,
    CONSTRAINT items_pkey PRIMARY KEY (id),
    CONSTRAINT items_price_check CHECK (
        price > 0
        AND price < 1000
    )
);
CREATE TABLE app.orders (
    id BIGINT NOT NULL,
    item_id BIGINT NOT NULL,
    CONSTRAINT orders_pkey PRIMARY KEY (id),
    CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id) REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE RESTRICT
);

${BANNER_LINE}
-- Internal functions
${BANNER_LINE}

CREATE FUNCTION app.add_item(p_id BIGINT, p_title TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
    INSERT INTO app.items (
        id, title, price, description
    ) VALUES (p_id, p_title, 10, 'new');
    PERFORM pg_notify('items', jsonb_build_object('id', p_id, 'title', p_title, 'price', 10, 'description', 'new', 'source', 'add_item')::TEXT);
END;
$$;

${BANNER_LINE}
-- Trigger functions
${BANNER_LINE}

CREATE FUNCTION app.touch() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

${BANNER_LINE}
-- Triggers
${BANNER_LINE}

CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items FOR EACH ROW EXECUTE FUNCTION app.touch();

${BANNER_LINE}
-- Row Level Security
${BANNER_LINE}

CREATE POLICY reader_can_read_items ON app.items FOR SELECT TO reader USING (TRUE);

${BANNER_LINE}
-- Grants
${BANNER_LINE}

GRANT SELECT ON TABLE app.items, app.orders TO reader;
GRANT INSERT (id, title, price, description), UPDATE (title, price, description), DELETE ON TABLE app.items TO editor_with_a_long_role_name_for_items;
REVOKE ALL ON FUNCTION app.longer_name() FROM public;
REVOKE ALL ON FUNCTION app.a() FROM public;

${BANNER_LINE}
-- Rows
${BANNER_LINE}

-- These rows seed the items that the tests read, and this comment runs past the comment width of one hundred and twenty.
INSERT INTO app.items (id, title, price) VALUES (1, 'one', 10), (2, 'two', 20);
`;

// sqlfluff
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
export const PROTECTED_SQL = `CREATE FUNCTION app.same_id(p_left INT, p_right INT) RETURNS BOOLEAN LANGUAGE sql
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

export const SAVEPOINT_SQL = `BEGIN;
SAVEPOINT "one";
SELECT 1;
ROLLBACK TO SAVEPOINT "one";
ROLLBACK TO "one";
RELEASE SAVEPOINT "one";
COMMIT;
`;

// squawk migrations
export const SQUAWK_CHILD_MIGRATION_PATH = 'transactional/child/supabase/migrations/0001_initial.sql';
export const SQUAWK_ROOT_MIGRATION_PATH = 'supabase/migrations/0001_initial.sql';
export const SQUAWK_SCOPE_SETTINGS = `[postgres]
assume_in_transaction = false
[[scope]]
path = "transactional"

[scope.postgres]
assume_in_transaction = true
[[scope]]
path = "transactional/child"

`;
export const UNWRAPPED_MIGRATION_SQL = `SET lock_timeout = '5s';
SET statement_timeout = '30s';
ALTER TABLE public.teams ADD COLUMN size BIGINT;
`;
