import type { RuleExplanations } from '#cli/types/tools.ts';
import { MIGRATION_ORDER_EXPLANATIONS } from '#cli/config/configurations/postgres/migrations.ts';

// dependency checks
export const DEPENDENCY_RULES = {
    missing: 'missing-object',
    late: 'late-object',
    signature: 'wrong-signature',
    duplicate: 'duplicate-definition',
    input: 'invalid-input',
    field: 'invalid-field',
    cycle: 'dependency-cycle',
    evidence: 'needs-evidence',
    job: 'job-target',
    placement: 'job-order',
    jobDuplicate: 'duplicate-job',
    include: 'invalid-include',
    includeCycle: 'include-cycle',
    hook: 'hook-target',
    access: 'hook-access',
} as const;

export const DEPENDENCY_EXPLANATIONS = {
    ...MIGRATION_ORDER_EXPLANATIONS,
    [DEPENDENCY_RULES.missing]: {
        description: 'A reference has no matching declaration.',
        why: 'A stored query can fail on its first call.',
        fix: 'Define the target before its first use or correct the name.',
        example: 'A query reads `app.orders` after a migration drops it.',
    },
    [DEPENDENCY_RULES.late]: {
        description: 'The referenced object first appears after its use.',
        why: 'The migration can finish before the stored query first runs.',
        fix: 'Put the definition first in new migrations. For applied history add a forward migration that restores the target or changes the caller.',
        example: '`app.total()` reads `app.orders` before the table exists.',
    },
    [DEPENDENCY_RULES.signature]: {
        description: 'No overload accepts the supplied inputs.',
        why: 'PostgreSQL chooses routines by kind, argument names, and input types.',
        fix: 'Check the input types, argument names, and any casts. Use CALL for a procedure.',
        example: 'A call passes a UUID to a function that accepts only an integer.',
    },
    [DEPENDENCY_RULES.duplicate]: {
        description: 'Another definition of the object is still active.',
        why: 'A second CREATE can stop a reset.',
        fix: 'Remove the repeated definition or replace the body of the same routine.',
        example: 'Two setup files create the same function.',
    },
    [DEPENDENCY_RULES.input]: {
        description: 'A prerequisite for checking the SQL is missing or invalid.',
        why: 'Later statements would see an incomplete schema.',
        fix: 'Check the file paths, statement syntax, and transaction boundaries.',
        example: 'ROLLBACK TO names a savepoint that has already been released.',
    },
    [DEPENDENCY_RULES.field]: {
        description: 'The trigger reads a field or row that the event does not supply.',
        why: 'Each trigger runs against a particular table and event.',
        fix: 'Use a field from the bound table and guard reads by event.',
        example: 'An INSERT trigger reads OLD.id.',
    },
    [DEPENDENCY_RULES.cycle]: {
        description: 'Calls or writes can repeat along the reported path.',
        why: 'Reentering a routine or firing the same trigger again can exhaust the call stack.',
        fix: 'Break the return path or guard the write so the next pass stops.',
        example: 'Updating a price fires a trigger that updates that price again.',
    },
    [DEPENDENCY_RULES.evidence]: {
        description: 'The source alone cannot prove the target or stopping condition.',
        why: 'A dynamic identifier, role membership, or runtime branch can change the result.',
        fix: 'Add a focused database test of the reported condition. Review its result before recording an exception.',
        example: 'A table name for EXECUTE comes from a request.',
    },
    [DEPENDENCY_RULES.job]: {
        description: 'A scheduled command cannot reach its target at registration.',
        why: 'A job can fail only when it starts.',
        fix: 'Define a compatible target before scheduling the job.',
        example: 'A job calls a function introduced by the next migration.',
    },
    [DEPENDENCY_RULES.placement]: {
        description: 'A job is registered before the final migration.',
        why: 'The project requires jobs to start after the application is ready.',
        fix: 'Register new jobs in the final migration. Keep applied history intact.',
        example: 'A migration follows the job registrations while postgres.jobs_last is enabled.',
    },
    [DEPENDENCY_RULES.jobDuplicate]: {
        description: 'The job name is already active.',
        why: 'A repeated name can replace another schedule.',
        fix: 'Use a distinct job name or remove the old registration first.',
        example: 'Two jobs use the name refresh.',
    },
    [DEPENDENCY_RULES.include]: {
        description: 'A relative include cannot load the named SQL file.',
        why: 'A missing include leaves later setup incomplete.',
        fix: 'Use a tracked regular file inside the scope and a path relative to the including file.',
        example: 'An include still names a renamed helper.',
    },
    [DEPENDENCY_RULES.includeCycle]: {
        description: 'The SQL file includes a script that is still loading.',
        why: 'The setup cannot finish.',
        fix: 'Remove the include that leads back to an active script.',
        example: 'The index includes a helper that includes the index.',
    },
    [DEPENDENCY_RULES.hook]: {
        description: 'The registered hook has no compatible target.',
        why: 'The first request that calls it can fail.',
        fix: 'Correct the hook name and create a function with the required signature.',
        example: 'A request hook names a function that requires an argument.',
    },
    [DEPENDENCY_RULES.access]: {
        description: 'The Auth role lacks access to the hook.',
        why: 'Supabase Auth must reach the schema and execute the function.',
        fix: 'Grant USAGE on the schema and EXECUTE on the hook to supabase_auth_admin.',
        example: 'A migration revokes EXECUTE from PUBLIC without a grant to the Auth role.',
    },
} as const satisfies RuleExplanations;

export const HOOK_EXPLANATIONS = {
    ...MIGRATION_ORDER_EXPLANATIONS,
    [DEPENDENCY_RULES.hook]: DEPENDENCY_EXPLANATIONS[DEPENDENCY_RULES.hook],
    [DEPENDENCY_RULES.access]: DEPENDENCY_EXPLANATIONS[DEPENDENCY_RULES.access],
    [DEPENDENCY_RULES.input]: DEPENDENCY_EXPLANATIONS[DEPENDENCY_RULES.input],
    [DEPENDENCY_RULES.evidence]: DEPENDENCY_EXPLANATIONS[DEPENDENCY_RULES.evidence],
} as const satisfies RuleExplanations;

// extensions
export const PGTAP_FUNCTIONS = {
    alike: 'function',
    bag_eq: 'function',
    finish: 'function',
    is: 'function',
    isnt: 'function',
    lives_ok: 'function',
    matches: 'function',
    ok: 'function',
    plan: 'function',
    results_eq: 'function',
    throws_like: 'function',
    throws_ok: 'function',
} as const;
export const EXTENSION_MEMBERS: Readonly<Record<string, Readonly<Record<string, 'function' | 'type' | 'relation'>>>> = {
    pgtap: PGTAP_FUNCTIONS,
    pgcrypto: {
        digest: 'function',
        crypt: 'function',
        gen_salt: 'function',
        gen_random_bytes: 'function',
        gen_random_uuid: 'function',
        hmac: 'function',
        pgp_sym_encrypt: 'function',
        pgp_sym_decrypt: 'function',
    },
    'uuid-ossp': {
        uuid_generate_v1: 'function',
        uuid_generate_v4: 'function',
        uuid_generate_v5: 'function',
        uuid_ns_url: 'function',
    },
    postgis: {
        geometry: 'type',
        geography: 'type',
        st_collect: 'function',
        st_distance: 'function',
        st_dwithin: 'function',
        st_makepoint: 'function',
        st_setsrid: 'function',
        st_x: 'function',
        st_y: 'function',
        st_asgeojson: 'function',
        st_intersects: 'function',
        st_contains: 'function',
        st_geomfromtext: 'function',
        st_transform: 'function',
    },
    unaccent: { unaccent: 'function' },
    citext: { citext: 'type' },
    hstore: { hstore: 'type' },
    vector: { vector: 'type' },
    pg_trgm: { similarity: 'function', word_similarity: 'function' },
    pg_cron: {
        'cron.schedule': 'function',
        'cron.schedule_in_database': 'function',
        'cron.unschedule': 'function',
        'cron.job': 'relation',
        'cron.job_run_details': 'relation',
    },
    pg_net: {
        'net.http_post': 'function',
        'net.http_get': 'function',
        'net.http_delete': 'function',
        'net.http_request_queue': 'relation',
        'net._http_response': 'relation',
    },
};

// names and calls
export const ARGUMENT_COST = { exact: 0, implicit: 1, unknown: 2, polymorphic: 3, variadic: 1 } as const;
export const ANONYMOUS_JOB_ARGUMENTS = 2;
export const QUALIFIED_NAME_LENGTH = 2;
export const SQL_KINDS: Readonly<Record<string, 'relation' | 'type' | 'sequence' | 'schema' | 'extension'>> = {
    OBJECT_TABLE: 'relation',
    OBJECT_VIEW: 'relation',
    OBJECT_MATVIEW: 'relation',
    OBJECT_TYPE: 'type',
    OBJECT_DOMAIN: 'type',
    OBJECT_SEQUENCE: 'sequence',
    OBJECT_SCHEMA: 'schema',
    OBJECT_EXTENSION: 'extension',
};
export const JOB_FIELDS = ['job_name', 'schedule', 'command', 'database', 'username', 'active'] as const;
export const REQUEST_HOOK = 'pgrst.db_pre_request';
export const SIMPLE_SQL_NAME = /^[a-z_][a-z_0-9$]*$/u;
export const SQL_NAME_COMPONENT = /"(?:[^"]|"")+"|[\p{L}_][\p{L}\p{N}_$]*/gu;
export const SQL_GUARD_WORDS = /^(?<start>\^\\s\*|\\m)(?:\((?<choices>\w+(?:\|\w+)+)\)|(?<word>\w+))\\M$/u;
export const SQL_WORD = /[\p{L}\p{N}_]+/gu;
export const SQL_INCLUDE = /^\\(?:ir|include_relative)(?:\s+(?<path>\S.*))?$/u;
export const SQL_RUNTIME_PATH = /(?:^:|\u{60}|:[a-z_]\w*|:'|:")/iu;
export const SQL_TEST_RUNS_KEY = 'postgres.test_runs';
export const TRIGGER_FIELD = /\{([_\p{L}][_\p{L}\p{N}$]*)\}/gu;
export const TRIGGER_TIMING: Readonly<Record<number, string>> = { 2: 'BEFORE', 64: 'INSTEAD OF' };
export const TRIGGER_EVENTS = { INSERT: 4, DELETE: 8, UPDATE: 16, TRUNCATE: 32 } as const;
