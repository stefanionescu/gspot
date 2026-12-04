export const AVATARS_BUCKET_CONFIG = '[storage.buckets.avatars]\npublic = false\n';
export const SERVICE_KEY_SETTINGS = `configurations = ["supabase"]
test_files = ["qa/**"]
[[scope]]
path = "apps/web"

test_files = ["qa/**", "verification/**"]
`;
// Recorded from `supabase status` of CLI 3 with Docker running and no local stack. CLI 2 prints the same stderr and no
// stdout, and both exit with code 1.
export const STOPPED_DATABASE_STATUS = {
    code: 1,
    stdout: 'Not linked.\n',
    stderr: `failed to inspect container health: Error response from daemon: No such container: supabase_db_types-sample
Try rerunning the command with --debug to troubleshoot the error.
`,
} as const;
export const STORAGE_POLICIES = [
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
