const RUN_DEFINITION = 'CREATE FUNCTION public.run(k INT) RETURNS INT LANGUAGE sql RETURN k + 1;\n';
export const EXPLICIT_EMPTY_SIGNATURE = `${RUN_DEFINITION}CREATE FUNCTION public.run() RETURNS INT LANGUAGE sql RETURN 1;
ALTER FUNCTION public.run() SECURITY DEFINER;
CREATE FUNCTION private.run(k INT) RETURNS INT LANGUAGE sql RETURN k;
ALTER FUNCTION private.run SECURITY DEFINER;
`;
export const OMITTED_SIGNATURES = `CREATE SCHEMA private;
CREATE FUNCTION app.mix(x INT, OUT value INT) LANGUAGE sql RETURN x;
CREATE FUNCTION private.mix(x INT) RETURNS INT LANGUAGE sql RETURN x;
CREATE PROCEDURE app.mix(x TEXT) LANGUAGE sql AS $$ SELECT 1 $$;
ALTER FUNCTION app.mix SECURITY DEFINER;
ALTER PROCEDURE app.mix SECURITY DEFINER;
ALTER FUNCTION app.mix RENAME TO renamed;
ALTER FUNCTION app.renamed SET SCHEMA private;
REVOKE EXECUTE ON PROCEDURE app.mix FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.renamed TO staff;
DROP FUNCTION private.mix;
`;
export const ROLE_DEFAULTS = [
    {
        name: 'a rollback discards routines and default privileges',
        source: `SET ROLE alice;
BEGIN;
CREATE FUNCTION app.discarded() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 1;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ROLLBACK;
CREATE FUNCTION app.visible() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 2;
`,
        expected: ['app.visible()'],
    },
    {
        name: 'rolling back to a reused savepoint restores the role and the earlier routines',
        source: `SET ROLE alice;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
BEGIN;
SAVEPOINT position;
SET LOCAL ROLE bob;
CREATE FUNCTION app.discarded() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 1;
SAVEPOINT position;
SET LOCAL ROLE alice;
RELEASE SAVEPOINT position;
ROLLBACK TO SAVEPOINT position;
CREATE FUNCTION app.hidden() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 2;
SET LOCAL ROLE bob;
CREATE FUNCTION app.visible() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 3;
COMMIT;
`,
        expected: ['app.visible()'],
    },
    {
        name: 'a chained transaction resets local roles before accepting another local change',
        source: `SET ROLE alice;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
BEGIN;
SET LOCAL ROLE bob;
COMMIT AND CHAIN;
CREATE FUNCTION app.hidden() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 1;
SET LOCAL ROLE bob;
CREATE FUNCTION app.visible() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 2;
COMMIT;
CREATE FUNCTION app.hidden_after() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 3;
`,
        expected: ['app.visible()'],
    },
    {
        name: 'a revoke by another creator cannot hide public execution',
        source: `ALTER DEFAULT PRIVILEGES FOR ROLE audit_other REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
SET ROLE app_owner;
CREATE FUNCTION app.first() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 1;
SET ROLE audit_other;
CREATE FUNCTION app.second() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 2;
RESET ROLE;
CREATE FUNCTION app.third() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 3;
`,
        expected: ['app.first()', 'app.third()'],
    },
    {
        name: 'a schema default adds privileges only for its creator and schema',
        source: `ALTER DEFAULT PRIVILEGES FOR ROLE alice, bob REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE alice IN SCHEMA app GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE bob IN SCHEMA app GRANT EXECUTE ON FUNCTIONS TO app_reader;
SET ROLE alice;
CREATE FUNCTION app.shared() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 1;
CREATE FUNCTION internal.hidden() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 2;
SET ROLE bob;
CREATE FUNCTION app.secret() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 3;
`,
        expected: ['app.shared()'],
    },
    {
        name: 'an unqualified default follows the creator and a local role ends at commit',
        source: `SET ROLE alice;
CREATE FUNCTION app.before() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 1;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
BEGIN;
SET LOCAL ROLE bob;
CREATE FUNCTION app.inside() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 2;
COMMIT;
CREATE FUNCTION app.after() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 3;
`,
        expected: ['app.before()', 'app.inside()'],
    },
    {
        name: 'replacement keeps privileges but recreation uses the new creator',
        source: `SET ROLE alice;
ALTER DEFAULT PRIVILEGES FOR ROLE CURRENT_USER REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
CREATE FUNCTION app.replaced() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 1;
CREATE FUNCTION app.recreated() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 2;
SET ROLE bob;
CREATE OR REPLACE FUNCTION app.replaced() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 3;
DROP FUNCTION app.recreated;
CREATE FUNCTION app.recreated() RETURNS INT LANGUAGE sql SECURITY DEFINER RETURN 4;
`,
        expected: ['app.recreated()'],
    },
] as const;
export const ROUTINE_LOOKUPS = ['public.run', 'public.run(INT)'].map((name) => ({
    name,
    source: `${RUN_DEFINITION}ALTER FUNCTION ${name} SECURITY DEFINER;\n`,
}));
export const RUN_OVERLOADS = `${RUN_DEFINITION}CREATE FUNCTION public.run(k BIGINT) RETURNS BIGINT LANGUAGE sql RETURN k + 1;
`;
