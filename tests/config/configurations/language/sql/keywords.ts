export const KEYWORD_CASES = [
    {
        name: 'the PL/pgSQL keywords, types, and names of a body, which SQLFluff does not read',
        sql: `CREATE FUNCTION app.probe(p_id UUID) RETURNS SETOF UUID LANGUAGE plpgsql AS $$
declare
    v_id uuid;
    r record;
begin
    select x.id into v_id from app.items as x where x.id = p_id;
    if v_id is null then
        raise exception 'missing %', p_id;
    end if;
    perform app.touch(v_id);
    return query select z.id from app.items as z where z.id = any(array (select 1)) and not(Found);
end
$$;
`,
        rules: { 'keyword-case': 16, 'type-case': 2, 'keyword-bracket': 3, 'special-name': 1 },
        fixed: `CREATE FUNCTION app.probe(p_id UUID) RETURNS SETOF UUID LANGUAGE plpgsql AS $$
DECLARE
    v_id UUID;
    r RECORD;
BEGIN
    select x.id INTO v_id from app.items as x where x.id = p_id;
    IF v_id is null THEN
        RAISE EXCEPTION 'missing %', p_id;
    END IF;
    PERFORM app.touch(v_id);
    RETURN QUERY select z.id from app.items as z where z.id = ANY (ARRAY(select 1)) and NOT (FOUND);
END
$$;
`,
    },
    {
        name: 'keyword calls and PL/pgSQL names outside a body',
        sql: 'SELECT t.a FROM app.t AS t WHERE t.x = ANY(t.y) AND exists (SELECT 1) AND Old.id = New.id;\n',
        rules: { 'keyword-case': 1, 'keyword-bracket': 1, 'special-name': 2 },
        fixed: 'SELECT t.a FROM app.t AS t WHERE t.x = ANY (t.y) AND EXISTS (SELECT 1) AND OLD.id = NEW.id;\n',
    },
    {
        name: 'the keywords of a DO block',
        sql: `DO $$
begin
    if exists (select 1) then
        raise notice 'x';
    end if;
end
$$;
`,
        rules: { 'keyword-case': 9 },
        fixed: `DO $$
BEGIN
    IF EXISTS (select 1) THEN
        RAISE NOTICE 'x';
    END IF;
END
$$;
`,
    },
] as const;
export const KEYWORD_PASSES = [
    {
        name: 'a variable and a field with the name of a keyword, and words inside strings and comments',
        sql: `CREATE FUNCTION app.note(p_id UUID) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
    message TEXT;
    v_row app.items;
BEGIN
    -- begin with the type of the row
    message := v_row.type;
    RAISE NOTICE 'if then end %', message;
    RETURN message;
END
$$;
`,
    },
    { name: 'names in either case', sql: 'SELECT NEW.id, new.id, TG_OP, tg_op, ARRAY(SELECT 1), ARRAY[1];\n' },
] as const;
// Line 5 holds two arguments, which the copy joins behind one SELECT. The loop of line 6 fills a generic record, which
// reads the columns of its query by name.
export const BODY_EXPRESSIONS_FUNCTION = `CREATE FUNCTION app.walk(p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    r record;
BEGIN
    RAISE NOTICE '% %', lower(p_id::text), upper(p_id::text);
    FOR r IN SELECT count(*) FROM app.items AS i LOOP
        IF r.count IS NULL THEN
            RETURN;
        END IF;
    END LOOP;
END $$;
`;
export const BODY_EXPRESSIONS_COPY = [
    '',
    '',
    '',
    '',
    '                 SELECT lower(p_id::text), upper(p_id::text);',
    '             SELECT count(*) FROM app.items AS i;',
    '    SELECT r.count IS NULL;',
    '',
    '',
    '',
    '',
    '',
].join('\n');
