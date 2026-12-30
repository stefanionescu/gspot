// field bindings
export const CONDITIONAL_FIELDS = `CREATE TABLE products(id int);
CREATE TABLE stock(product_id int);
CREATE FUNCTION check_product() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE entry int;
BEGIN
    IF tg_table_name IN ('products', 'archive') THEN
        IF tg_op = 'UPDATE' AND old.id <> new.id THEN RETURN NULL; END IF;
        RETURN new;
    ELSIF new.product_id IS NULL THEN
        RETURN NULL;
    END IF;
    IF tg_op = 'INSERT' OR old.product_id <> new.product_id THEN
        SELECT p.id INTO entry FROM products p WHERE p.id=new.product_id AND entry IS NULL;
    END IF;
    RETURN new;
END $$;
CREATE TRIGGER products_key BEFORE INSERT OR UPDATE ON products FOR EACH ROW EXECUTE FUNCTION check_product();
CREATE TRIGGER stock_key BEFORE INSERT OR UPDATE ON stock FOR EACH ROW EXECUTE FUNCTION check_product();`;
export const FIELD_TRIGGERS = `CREATE TABLE branches(branch_id int, content jsonb);
CREATE TABLE shops(id int, content jsonb);
CREATE FUNCTION check_key() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE doc jsonb := to_jsonb(new);
BEGIN
    PERFORM doc ->> tg_argv[0];
    EXECUTE format('SELECT ($1).%I', tg_argv[0]) USING new;
    RETURN new;
END $$;
CREATE TRIGGER branches_key BEFORE INSERT ON branches FOR EACH ROW EXECUTE FUNCTION check_key('branch_id');
CREATE TRIGGER shops_key BEFORE INSERT ON shops FOR EACH ROW EXECUTE FUNCTION check_key('id');`;
export const GUARD_FIELDS = `CREATE TABLE entries(id int);
CREATE FUNCTION check_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF tg_op='INSERT' THEN
        PERFORM new.id;
    ELSIF tg_op='DELETE' THEN
        PERFORM old.id;
    ELSE
        PERFORM old.id,new.id;
    END IF;
    RETURN NULL;
END $$;
CREATE TRIGGER watch AFTER INSERT OR DELETE OR UPDATE ON entries FOR EACH ROW EXECUTE FUNCTION check_event();`;
export const MEDIA_FIELDS = `CREATE TABLE config(max_count int);
CREATE TABLE files(id int,avatar text,video text);
CREATE FUNCTION verify() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE format('SELECT c.%I FROM config AS c',tg_argv[0]);
    FOR i IN 1..tg_nargs-1 BY 3 LOOP
        EXECUTE format('SELECT ($1).%I',tg_argv[i]) USING new;
    END LOOP;
    RETURN new;
END $$;
CREATE TRIGGER media BEFORE UPDATE ON files FOR EACH ROW
EXECUTE FUNCTION verify('max_count','avatar','image','users/{id}','video','media','{id}');`;
export const SKU_FUNCTION = `CREATE FUNCTION check_sku() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM new.sku;
    RETURN new;
END $$;`;
export const STOCK_TRIGGER = `CREATE TABLE stock(price int, quantity int, sku int);
${SKU_FUNCTION}
CREATE TRIGGER check_stock AFTER UPDATE OF price ON stock
FOR EACH ROW WHEN (old.price IS DISTINCT FROM new.price) EXECUTE FUNCTION check_sku();`;
export const TRANSITION_FIELD = `CREATE TABLE places(place int, parent_id int);
CREATE TABLE parents(id int);
CREATE FUNCTION watch_parent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE format('SELECT p.id FROM %I p WHERE p.id IN (SELECT c.%I FROM after_rows c)', tg_argv[0], tg_argv[1]);
    RETURN NULL;
END $$;
CREATE TRIGGER parent AFTER UPDATE ON places REFERENCING NEW TABLE AS after_rows
FOR EACH STATEMENT EXECUTE FUNCTION watch_parent('parents','parent_id');`;

// routine calls
export const CALL_CYCLE = `CREATE FUNCTION first_call() RETURNS int LANGUAGE sql RETURN second_call();
CREATE FUNCTION second_call() RETURNS int LANGUAGE sql RETURN first_call();`;
export const CYCLE_PATHS = `CREATE FUNCTION a() RETURNS int LANGUAGE plpgsql AS $$
BEGIN
    IF random()>0 THEN RETURN b(); END IF;
    RETURN c()+d();
END $$;
CREATE FUNCTION b() RETURNS int LANGUAGE sql RETURN a();
CREATE FUNCTION c() RETURNS int LANGUAGE sql RETURN e();
CREATE FUNCTION d() RETURNS int LANGUAGE sql RETURN e();
CREATE FUNCTION e() RETURNS int LANGUAGE sql RETURN a();`;
export const RECURSION = `CREATE FUNCTION choose_offer(offer int,copies int) RETURNS int LANGUAGE plpgsql AS $$
BEGIN
    IF offer>5 OR copies<=0 THEN RETURN copies; END IF;
    RETURN choose_offer(offer+1,copies-1);
END $$;`;

// write effects
export const COLUMN_TRIGGER = `CREATE TABLE prices(id int PRIMARY KEY,price int,quantity int);
CREATE FUNCTION reprice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE prices SET price=price;
    RETURN NULL;
END $$;
CREATE TRIGGER price_write AFTER UPDATE OF price ON prices
FOR EACH ROW EXECUTE FUNCTION reprice();`;
export const DEFERRED_TRIGGER = `CREATE TABLE prices(id int PRIMARY KEY, price int);
CREATE FUNCTION run_again() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE prices SET price=price+1;
    RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER later AFTER UPDATE ON prices DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION run_again();`;
export const DEFERRED_WRITE = 'UPDATE prices SET price=10;';
export const DELETE_ACTION = `CREATE TABLE sellers(id int PRIMARY KEY);
CREATE TABLE items(seller int, sku int);
ALTER TABLE items ADD CONSTRAINT owner FOREIGN KEY (seller) REFERENCES sellers(id) ON DELETE SET NULL (seller);
${SKU_FUNCTION}
CREATE TRIGGER clear_seller AFTER UPDATE OF seller ON items FOR EACH ROW EXECUTE FUNCTION check_sku();
ALTER TABLE items DROP COLUMN sku;
ALTER TABLE items RENAME COLUMN seller TO owner_id;
ALTER TABLE items RENAME CONSTRAINT owner TO current_owner;`;
export const FOREIGN_WRITES = `CREATE TABLE owners(id int PRIMARY KEY);
CREATE TABLE entries(owner int REFERENCES owners(id) ON UPDATE CASCADE);
CREATE FUNCTION change_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE owners SET id=id+1;
    RETURN NULL;
END $$;
CREATE TRIGGER owner_update AFTER UPDATE OF owner ON entries FOR EACH ROW EXECUTE FUNCTION change_owner();`;
export const NESTED_WRITE = `${STOCK_TRIGGER.replace('CREATE TRIGGER', 'CREATE CONSTRAINT TRIGGER').replace('FOR EACH', 'DEFERRABLE INITIALLY DEFERRED FOR EACH')}
ALTER TABLE stock DROP COLUMN sku;
${DEFERRED_TRIGGER.replace('UPDATE prices', 'UPDATE stock')}
${DEFERRED_WRITE}`;
export const PRICE_ROUTINES = `${DEFERRED_TRIGGER}
CREATE FUNCTION change_price() RETURNS void LANGUAGE sql AS $$ ${DEFERRED_WRITE} $$;
CREATE FUNCTION refresh_price() RETURNS void LANGUAGE sql RETURN change_price();`;
export const REFRESH = `CREATE TABLE offers(id int PRIMARY KEY,low int,high int,price int);
CREATE FUNCTION refresh_prices(ids int[]) RETURNS void LANGUAGE sql AS $$
    UPDATE offers SET price=1 WHERE id=ANY(ids)
$$;
CREATE FUNCTION changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ids int[];
BEGIN
    ids := ARRAY(
        SELECT c.id FROM prior p JOIN changed_rows c ON p.id=c.id
        WHERE (p.low,p.high) IS DISTINCT FROM (c.low,c.high)
    );
    IF ids <> '{}' THEN
        PERFORM refresh_prices(ids);
    END IF;
    RETURN NULL;
END $$;
CREATE TRIGGER changes AFTER UPDATE ON offers REFERENCING OLD TABLE AS prior NEW TABLE AS changed_rows
FOR EACH STATEMENT EXECUTE FUNCTION changed();`;
