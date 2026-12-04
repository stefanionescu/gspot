// checks
// A storage policy names a bucket by this column of storage.objects.
export const BUCKET_COLUMN = 'bucket_id';
export const DENO_CHECK_COMMAND = ['deno', 'check', '--quiet'] as const;
export const DENO_CHECK_FAILED_MESSAGE = 'The deno check command failed.';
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
export const SUPABASE_DATABASE_ERROR = /supabase start is not running\./u;
export const SUPABASE_DATABASE_NOTE =
    'The local Supabase database is not running. Start it with `supabase start`, then check again. In CI, start it in the script that `ci.setup_command` names, or run this check in your own pipeline, in a job that starts it.';
export const SUPABASE_PROJECT_FILE = 'supabase/config.toml';
export const VERIFY_JWT_MESSAGE =
    'This function skips the JWT check. Say why on this line, such as a signed webhook or a public endpoint.';
export const VERIFY_JWT_OFF = /^\s*verify_jwt\s*=\s*false\s*$/u;

// generated config
export const SUPABASE_RULES = { 'gspot/no-unvalidated-json-body': 'error' } as const;
