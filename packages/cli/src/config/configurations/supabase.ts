import type { RuleExplanations } from '#cli/types/tools.ts';
import { REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import { STALE_IGNORE_RULE, STALE_IGNORE_EXPLANATION } from '#cli/config/engine.ts';
import { BUCKETS_TABLE, SYNTAX_EXPLANATIONS } from '#cli/config/configurations/shared.ts';

// auth hooks
export const HOOK_ADDRESS =
    /^pg-functions:\/\/(?<database>[\w-]+)\/(?<schema>[\p{L}_][\p{L}\p{N}_$]*)\/(?<name>[\p{L}_][\p{L}\p{N}_$]*)$/u;
export const HOOK_ROLE = 'supabase_auth_admin';
export const HOOK_TYPE = 'jsonb';

// checks
// A storage policy names a bucket by this column of storage.objects.
export const BUCKET_COLUMN = 'bucket_id';
const ESCAPED_BUCKETS_TABLE = BUCKETS_TABLE.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
// The fingerprint of a bucket finding: the table of the bucket, then its name.
export const BUCKET_FINGERPRINT = new RegExp(String.raw`^${ESCAPED_BUCKETS_TABLE}\..+$`, 'u');
export const DENO_CHECK_COMMAND = ['deno', 'check', '--quiet'] as const;
// deno check opens each error that it reports with error: or a TypeScript code. The banner of a crash holds neither.
export const DENO_ERROR_LINE = /^(?:error:|TS\d+)/mu;
export const DENO_IMPORT_MAP_FLAG = '--import-map';
export const DENO_LINT_COMMAND = ['deno', 'lint', '--json'] as const;
export const DENO_LINT_NAME = 'deno lint';
export const DENO_LOCATION = /at (?<file>file:\/\/\S+?):(?<line>\d+):\d+/u;
export const FILE_URL_PREFIX = 'file://';
export const FUNCTION_ENTRYPOINT = /\/index\.tsx?$/u;
export const SERVICE_ROLE_KEY_MESSAGE =
    'This file names a privileged Supabase key, which bypasses row level security, outside the paths allowed to hold it.';
export const SERVICE_ROLE_KEY_NAMES = [
    'SERVICE_ROLE_KEY',
    'service_role_key',
    'serviceRoleKey',
    'SUPABASE_SECRET_KEY',
    'supabase_secret_key',
    'supabaseSecretKey',
    'sb_secret_',
] as const;
export const SHARED_PREFIX = '_';
export const STORAGE_POLICY_TABLE = 'storage.objects';
export const SUPABASE_CHECK_RULES = {
    bucketPolicy: 'bucket-policy',
    typeError: 'type-error',
    serviceRoleKey: 'service-role-key',
    verifyJwt: 'verify-jwt',
} as const;
export const DENO_CHECK_EXPLANATIONS = {
    [SUPABASE_CHECK_RULES.typeError]: {
        description: 'The entry file of each edge function passes `deno check`.',
        why: 'A type error in an edge function fails when the function deploys or runs.',
        fix: 'Fix the type error at the reported line.',
        example: 'Passing a number where the handler expects a `Request` reports `type-error`.',
    },
    ...SYNTAX_EXPLANATIONS,
} as const satisfies RuleExplanations;
export const STORAGE_POLICY_EXPLANATIONS = {
    [SUPABASE_CHECK_RULES.bucketPolicy]: {
        description: 'A migration policy on `storage.objects` names each bucket of `supabase/config.toml`.',
        why: 'A bucket that no policy names has access rules that nobody wrote down.',
        fix: 'Add a policy on `storage.objects` that checks `bucket_id` for the bucket.',
        example: 'A bucket `avatars` that no policy names reports `bucket-policy`.',
    },
    [STALE_IGNORE_RULE]: STALE_IGNORE_EXPLANATION,
    ...SYNTAX_EXPLANATIONS,
} as const satisfies RuleExplanations;
export const SUPABASE_DATABASE_ERROR = /supabase start is not running\./u;
export const SUPABASE_DATABASE_NOTE =
    'The local Supabase database is not running. Start it with `supabase start`, then check again. In CI, start it in the script that `ci.setup_command` names, or run this check in your own pipeline, in a job that starts it.';
export const SUPABASE_PROJECT_FILE = 'supabase/config.toml';
export const VERIFY_JWT_KEY = 'verify_jwt';
export const VERIFY_JWT_MESSAGE =
    'This function skips the JWT check. Say why on this line, such as a signed webhook or a public endpoint.';

// generated config
export const SUPABASE_RULES = { 'gspot/no-unvalidated-json-body': 'error' } as const;

// database objects
export const SUPABASE_DATABASE_MEMBERS: Readonly<Record<string, number | string | readonly number[]>> = {
    'auth.uid': 0,
    'auth.role': 0,
    'auth.jwt': 0,
    'auth.email': 0,
    'auth.users': 'relation',
    'auth.sessions': 'relation',
    'auth.identities': 'relation',
    'auth.refresh_tokens': 'relation',
    'auth.mfa_factors': 'relation',
    'storage.objects': 'relation',
    'storage.buckets': 'relation',
    'storage.foldername': 1,
    'storage.filename': 1,
    'storage.extension': 1,
    'storage.operation': 0,
    'storage.allow_only_operation': 1,
    'vault.decrypted_secrets': 'relation',
    'vault.secrets': 'relation',
    'vault.update_secret': [1, 2, 3, 4, 5],
    'vault.create_secret': [1, 2, 3, 4],
    'realtime.messages': 'relation',
    auth: 'schema',
    storage: 'schema',
    realtime: 'schema',
    vault: 'schema',
    extensions: 'schema',
};
