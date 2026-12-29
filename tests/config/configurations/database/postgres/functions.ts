// function size
export const FRAMED_BLOCKS_MESSAGE =
    'app.total(int4) has 11 code lines, over the limit of 10 in limits.sql.max_function_lines.';
export const FRAMED_BLOCKS_SQL = `CREATE FUNCTION app.total(p_count int) RETURNS int LANGUAGE plpgsql AS $$
<<outer>>
DECLARE
    v_total int := 0;
BEGIN
    FOR i IN 1..p_count LOOP
        DECLARE
            v_step int := i * 2;
        BEGIN
            IF v_step > 10 THEN
                EXIT;
            END IF;
            v_total := v_total + v_step;
        EXCEPTION
            WHEN numeric_value_out_of_range THEN
                v_total := 0;
        END;
    END LOOP;
    RETURN v_total;
END outer;
$$;
`;
export const FUNCTION_SIZE_LIMITS = `[limits.sql]
max_function_lines = 7
max_function_statements = 4
max_block_nesting = 1
max_function_parameters = 2
`;
export const FUNCTION_SIZE_FINDINGS = [
    {
        line: 1,
        rule: 'function-lines',
        fingerprint: 'app.settle(int4,int4,int4)',
        message: 'app.settle(int4,int4,int4) has 8 code lines, over the limit of 7 in limits.sql.max_function_lines.',
    },
    {
        line: 1,
        rule: 'function-statements',
        fingerprint: 'app.settle(int4,int4,int4)',
        message:
            'app.settle(int4,int4,int4) has 5 statements, over the limit of 4 in limits.sql.max_function_statements.',
    },
    {
        line: 1,
        rule: 'block-nesting',
        fingerprint: 'app.settle(int4,int4,int4)',
        message:
            'app.settle(int4,int4,int4) has 2 levels of nesting, over the limit of 1 in limits.sql.max_block_nesting.',
    },
    {
        line: 1,
        rule: 'function-parameters',
        fingerprint: 'app.settle(int4,int4,int4)',
        message:
            'app.settle(int4,int4,int4) has 3 parameters, over the limit of 2 in limits.sql.max_function_parameters.',
    },
] as const;
export const FUNCTION_SIZE_SQL = `CREATE FUNCTION app.settle(p_one int, p_two int, p_three int) RETURNS int LANGUAGE plpgsql AS $$
DECLARE
    v_total int := 0;
BEGIN
    IF p_one > 0 THEN
        FOR i IN 1..p_two LOOP
            v_total := v_total + i;
        END LOOP;
    END IF;

    -- Add the third value last.
    v_total := v_total + p_three;
    RETURN v_total;
END $$;
`;
export const SMALL_SETTLE_SQL =
    'CREATE OR REPLACE FUNCTION app.settle(p_one int, p_two int, p_three int) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n';
export const STANDARD_BODIES = {
    file: 'migrations/1_bodies.sql',
    sql: `CREATE FUNCTION app.one() RETURNS int RETURN (
    -- A comment with END.
    SELECT 1
);
CREATE FUNCTION app.pair() RETURNS int LANGUAGE sql BEGIN ATOMIC
    SELECT 1;
    SELECT 2;
END;
CREATE FUNCTION app.many() RETURNS int BEGIN ATOMIC
    SELECT 1; SELECT 2;
    SELECT CASE WHEN TRUE THEN 3
    END;
END;
CREATE PROCEDURE app.empty() BEGIN ATOMIC END;
`.replaceAll('\n', '\r\n'),
    sizes: [
        { fingerprint: 'app.one()', line: 1, rule: 'function-lines', measurement: '3 code lines' },
        { fingerprint: 'app.many()', line: 9, rule: 'function-lines', measurement: '3 code lines' },
        { fingerprint: 'app.many()', line: 9, rule: 'function-statements', measurement: '3 statements' },
    ],
    short: [
        { fingerprint: 'app.one()', line: 1, statements: 1 },
        { fingerprint: 'app.pair()', line: 5, statements: 2 },
        { fingerprint: 'app.empty()', line: 14, statements: 0 },
    ],
};
export const TWO_STATEMENT_SQL = `CREATE FUNCTION app.pair() RETURNS int LANGUAGE sql AS $$
SELECT 1;
SELECT 2;
$$;
`;

// trivial functions
export const BUMP_FUNCTION_SQL = `CREATE FUNCTION app.bump(p int) RETURNS int LANGUAGE plpgsql AS $$
BEGIN
    RETURN p + 1;
END $$;
`;
export const CLAMP_FINDING_MESSAGE =
    'app.clamp(int4) has 3 statements. Functions with 3 or fewer statements are reported. Check callers, grants, and external uses before deciding whether to inline it.';
export const CLAMP_FUNCTION_SQL = `CREATE FUNCTION app.clamp(p int) RETURNS int LANGUAGE plpgsql AS $$
BEGIN
    p := greatest(p, 0);
    p := p + 1;
    RETURN p;
END $$;
`;
export const COUNTED_FUNCTION_MESSAGES = [
    'app.bump(int4) has 1 statement. Functions with 2 or fewer statements are reported. Check callers, grants, and external uses before deciding whether to inline it.',
    'app.pair() has 2 statements. Functions with 2 or fewer statements are reported. Check callers, grants, and external uses before deciding whether to inline it.',
] as const;
export const DOUBLE_FUNCTION_SQL =
    'CREATE FUNCTION app.double(p int) RETURNS int LANGUAGE sql AS $$ SELECT p * 2 $$;\n';
export const SHORT_FUNCTION_FINDINGS = [
    {
        line: 1,
        fingerprint: 'app.double(int4)',
        message:
            'app.double(int4) has 1 statement. Functions with 2 or fewer statements are reported. Check callers, grants, and external uses before deciding whether to inline it.',
    },
    {
        line: 2,
        fingerprint: 'app.total(int4)',
        message:
            'app.total(int4) has 1 statement. Functions with 2 or fewer statements are reported. Check callers, grants, and external uses before deciding whether to inline it.',
    },
    {
        line: 1,
        fingerprint: 'app.twice(int4)',
        message:
            'app.twice(int4) has 1 statement. Functions with 2 or fewer statements are reported. Check callers, grants, and external uses before deciding whether to inline it.',
    },
] as const;
export const TOTAL_FUNCTION_SQL =
    'CREATE FUNCTION app.total(p int) RETURNS int LANGUAGE sql AS $$ SELECT app.double(p) + 1 $$;\nGRANT EXECUTE ON FUNCTION app.total(int) TO reader;\n';
export const TRIGGER_FUNCTION_SQL = `CREATE TABLE app.items (id int);
CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER touch BEFORE UPDATE ON app.items FOR EACH ROW EXECUTE FUNCTION app.touch();
CREATE FUNCTION app.record() RETURNS event_trigger LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
CREATE EVENT TRIGGER record_ddl ON ddl_command_end EXECUTE FUNCTION app.record();
CREATE FUNCTION app.value() RETURNS INT LANGUAGE plpgsql AS $$ BEGIN RETURN 1; END $$;
CREATE FUNCTION app.other() RETURNS app.trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;
`;
export const TWICE_FUNCTION_SQL =
    'CREATE FUNCTION app.twice(p int) RETURNS int LANGUAGE sql AS $$ SELECT app.double(p) * 2 $$;\nGRANT EXECUTE ON FUNCTION app.twice(int) TO reader;\n';
export const UNCOUNTED_FUNCTIONS_SQL = `CREATE FUNCTION app.add(a int, b int) RETURNS int LANGUAGE plv8 AS $$ return a + b; $$;
CREATE FUNCTION app.subtract(a int, b int) RETURNS int AS 'arithmetic', 'subtract' LANGUAGE c;
CREATE FUNCTION app.broken(p int) RETURNS int LANGUAGE sql AS $$ SELECT p FROM $$;
`;
