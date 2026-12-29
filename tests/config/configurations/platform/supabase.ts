export const AVATARS_BUCKET_CONFIG = '[storage.buckets.avatars]\npublic = false\n';
export const DENO_PANIC_OUTPUT = `============================================================
Deno has panicked. This is a bug in Deno. Please report this
at https://github.com/denoland/deno/issues/new.

Platform: linux x86_64
Version: 2.1.4
Args: ["deno", "check", "--quiet", "index.ts"]

thread 'main' panicked at cli/tsc/mod.rs:1052:7:
called Option::unwrap() on a None value
`;
export const SERVICE_KEY_SETTINGS = `configurations = ["supabase"]
test_files = ["qa/**"]
[[scope]]
path = "apps/web"

test_files = ["qa/**", "verification/**"]
`;
// Recorded from `supabase gen types typescript --local` with Docker running and no local stack.
export const STOPPED_DATABASE_OUTPUTS = [
    {
        cli: '2.72.7',
        result: {
            code: 1,
            stdout: '',
            stderr: 'supabase start is not running.\nTry rerunning the command with --debug to troubleshoot the error.\n',
        },
    },
    {
        cli: '3.5.0',
        result: {
            code: 1,
            stdout: '{"target":{"kind":"local","host":"127.0.0.1","port":54322},"_tag":"Error","error":{"code":"GenTypesLocalDbNotRunningError","message":"supabase start is not running."}}\n',
            stderr: "Warning: --local isn't needed (local is the default) and will be removed in v4\nTarget: local stack (127.0.0.1:54322)\n",
        },
    },
] as const;
export const STORAGE_POLICIES = [
    {
        name: 'nested positive equality',
        sql: "CREATE POLICY p ON storage.objects USING (owner_id IS NOT NULL AND (bucket_id = 'avatars' OR NOT (bucket_id = 'other')));",
        allowed: true,
    },
    {
        name: 'nested positive membership',
        sql: "CREATE POLICY p ON storage.objects USING ((bucket_id IN ('photos', 'avatars') AND owner_id IS NOT NULL) OR NOT (bucket_id = 'other'));",
        allowed: true,
    },
    {
        name: 'negated group with membership',
        sql: "CREATE POLICY p ON storage.objects USING (bucket_id = 'photos' OR NOT (bucket_id IN ('avatars', 'other') AND owner_id IS NOT NULL));",
        allowed: false,
    },
    {
        name: 'dropped policy',
        sql: "CREATE POLICY p ON storage.objects USING (bucket_id = 'avatars'); DROP POLICY p ON storage.objects;",
        allowed: false,
    },
    {
        name: 'altered policy',
        sql: "CREATE POLICY p ON storage.objects USING (bucket_id = 'avatars'); ALTER POLICY p ON storage.objects USING (bucket_id = 'other');",
        allowed: false,
    },
    {
        name: 'owner comparison',
        sql: "CREATE POLICY p ON storage.objects USING (owner_id = 'avatars');",
        allowed: false,
    },
    {
        name: 'bucket inequality',
        sql: "CREATE POLICY p ON storage.objects USING (bucket_id <> 'avatars');",
        allowed: false,
    },
    {
        name: 'negated condition',
        sql: "CREATE POLICY p ON storage.objects USING (NOT (bucket_id = 'avatars'));",
        allowed: false,
    },
    {
        name: 'qualified bucket list',
        sql: "CREATE POLICY p ON storage.objects USING (objects.bucket_id IN ('avatars', 'other'));",
        allowed: true,
    },
    {
        name: 'alter preserves with check',
        sql: "CREATE POLICY p ON storage.objects WITH CHECK (bucket_id = 'avatars'); ALTER POLICY p ON storage.objects TO authenticated;",
        allowed: true,
    },
    {
        name: 'unrelated table',
        sql: "CREATE POLICY p ON public.objects USING (bucket_id = 'avatars');",
        allowed: false,
    },
    {
        name: 'unrelated statement',
        sql: "CREATE POLICY p ON storage.objects USING (true); SELECT 'avatars';",
        allowed: false,
    },
    {
        name: 'quoted identifier',
        sql: 'CREATE POLICY p ON storage.objects USING ("avatars" = bucket_id);',
        allowed: false,
    },
    {
        name: 'literal on the left',
        sql: "CREATE POLICY p ON storage.objects USING ('avatars' = bucket_id);",
        allowed: true,
    },
    {
        name: 'with check array',
        sql: "CREATE POLICY p ON storage.objects WITH CHECK (bucket_id = ANY(ARRAY['other', 'avatars']));",
        allowed: true,
    },
    {
        name: 'operator with its schema',
        sql: "CREATE POLICY p ON storage.objects USING (bucket_id OPERATOR(pg_catalog.=) 'avatars');",
        allowed: true,
    },
] as const;
export const TWO_BUCKETS = {
    config: `[storage.buckets.avatars]
public = false

[storage.buckets.shows]
public = true
`,
    findings: [
        {
            file: 'supabase/config.toml',
            line: 1,
            rule: 'bucket-policy',
            fingerprint: 'storage.buckets.avatars',
            message: 'storage.buckets.avatars has no policy on storage.objects in any migration.',
        },
        {
            file: 'supabase/config.toml',
            line: 1,
            rule: 'bucket-policy',
            fingerprint: 'storage.buckets.shows',
            message: 'storage.buckets.shows has no policy on storage.objects in any migration.',
        },
    ],
} as const;
export const UNEXPLAINED_VERIFY_JWT_FORMS = [
    { name: 'a dotted key', files: { 'supabase/config.toml': 'functions.hook.verify_jwt = false\n' }, line: 1 },
    {
        name: 'an inline table',
        files: { 'supabase/config.toml': '[functions]\nhook = { verify_jwt = false }\n' },
        line: 2,
    },
    { name: 'a quoted key', files: { 'supabase/config.toml': '[functions.hook]\n"verify_jwt" = false\n' }, line: 2 },
    {
        name: 'an empty comment',
        files: { 'supabase/config.toml': '[functions.hook]\nverify_jwt = false #\n' },
        line: 2,
    },
] as const;

// Auth hooks
export const HOOK_FILE = 'supabase/config.toml';
export const HOOK_MIGRATION = 'supabase/migrations/1_hook.sql';
export const AUTH_HOOK = `[auth.hook.custom_access_token]
enabled=true
  uri="pg-functions://postgres/accounts/set_token_role"
[functions.example]
verify_jwt=true
[storage.buckets.pictures]
public=false`;
export const TOKEN_FUNCTION =
    'CREATE FUNCTION accounts.set_token_role(event jsonb) RETURNS jsonb LANGUAGE sql RETURN event;';
export const HOOK_USAGE = 'GRANT USAGE ON SCHEMA accounts TO supabase_auth_admin;';
export const HOOK_GRANT = 'GRANT EXECUTE ON FUNCTION accounts.set_token_role(jsonb) TO supabase_auth_admin;';
export const HOOK_OWNER = 'ALTER FUNCTION accounts.set_token_role(jsonb) OWNER TO supabase_auth_admin;';
export const HOOK_REVOKE = 'REVOKE EXECUTE ON FUNCTION accounts.set_token_role(jsonb) FROM supabase_auth_admin;';
export const HOOK_SCHEMA_GRANT = 'GRANT EXECUTE ON ALL ROUTINES IN SCHEMA accounts TO supabase_auth_admin;';
export const HOOK_SQL = `CREATE SCHEMA accounts;
${TOKEN_FUNCTION}
REVOKE EXECUTE ON FUNCTION accounts.set_token_role(jsonb) FROM PUBLIC;
${HOOK_USAGE}
${HOOK_GRANT}`;
export const HOOK_TABLE = 'CREATE TABLE accounts.tokens (payload jsonb);';
export const HOOK_COLUMN_TYPES = `CREATE SCHEMA accounts;
${HOOK_TABLE}
CREATE FUNCTION accounts.set_token_role(event accounts.tokens.payload%TYPE)
RETURNS accounts.tokens.payload%TYPE LANGUAGE sql RETURN event;
REVOKE EXECUTE ON FUNCTION accounts.set_token_role(jsonb) FROM PUBLIC;
${HOOK_USAGE}
GRANT EXECUTE ON FUNCTION accounts.set_token_role(accounts.tokens.payload%TYPE) TO supabase_auth_admin;`;
export const HOOK_VIEW = "CREATE VIEW accounts.tokens AS SELECT '{}'::jsonb AS payload;";
export const HOOK_SIGNATURES = [
    'CREATE PROCEDURE accounts.set_token_role(event jsonb) LANGUAGE sql AS $$ SELECT event $$;',
    'CREATE FUNCTION accounts.set_token_role(event text) RETURNS jsonb LANGUAGE sql RETURN to_jsonb(event);',
    'CREATE FUNCTION accounts.set_token_role(event jsonb) RETURNS text LANGUAGE sql RETURN event::text;',
] as const;
export const HOOK_DEFAULTS = `CREATE SCHEMA accounts;
${HOOK_USAGE}
ALTER DEFAULT PRIVILEGES FOR ROLE owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE owner GRANT EXECUTE ON FUNCTIONS TO reader;
SET ROLE owner;
${TOKEN_FUNCTION}
RESET ROLE;`;
