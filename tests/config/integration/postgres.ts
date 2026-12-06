import { BANNER_LINE } from '#tests/config/setup/languages.ts';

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
