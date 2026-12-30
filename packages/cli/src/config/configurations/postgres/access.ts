import type { RuleExplanations } from '#cli/types/tools.ts';
import { STALE_IGNORE_RULE, STALE_IGNORE_EXPLANATION } from '#cli/config/engine.ts';

// grants check
export const GRANT_ALL_MESSAGE = 'GRANT ALL gives every privilege, present and future; name the privileges.';
export const GRANT_ALL_RULE = 'grant-all';
export const PUBLIC_CALL_RULE = 'public-execute';
export const TRIGGER_GRANT_RULE = 'trigger-execute-grant';
export const GRANT_EXPLANATIONS = {
    [GRANT_ALL_RULE]: {
        description: 'A migration names the privileges it grants instead of `ALL`.',
        why: 'A full grant can let a role truncate the table and add triggers. Grant only the privileges that role needs.',
        fix: 'Name the privileges that the role needs, such as `SELECT` alone.',
        example: '`GRANT ALL ON TABLE public.items TO app_reader;` reports `grant-all`.',
    },
    [PUBLIC_CALL_RULE]: {
        description: 'PUBLIC cannot run a `SECURITY DEFINER` function, and at level all, no function.',
        why: 'PostgreSQL grants execution on new functions to `PUBLIC` by default. A `SECURITY DEFINER` function runs with the privileges of its owner.',
        fix: 'Revoke EXECUTE from PUBLIC on the function, then grant it to the roles that call it.',
        example:
            '`CREATE FUNCTION app.promote(p uuid) ... SECURITY DEFINER ...` without `REVOKE EXECUTE ... FROM PUBLIC` reports `public-execute`.',
    },
    [TRIGGER_GRANT_RULE]: {
        description: 'No role holds an EXECUTE grant on a trigger function.',
        why: 'A trigger runs its function without the grant, so the grant only lets clients call the function directly.',
        fix: 'Revoke the grant in a new migration.',
        example:
            '`GRANT EXECUTE ON FUNCTION app.touch() TO authenticated;` on a trigger function reports `trigger-execute-grant`.',
    },
    [STALE_IGNORE_RULE]: STALE_IGNORE_EXPLANATION,
} as const satisfies RuleExplanations;

// policy-names check
// A policy names its action with these words, after the command it covers.
export const POLICY_ACTIONS: Readonly<Record<string, string>> = {
    select: 'read',
    insert: 'insert',
    update: 'update',
    delete: 'delete',
    all: 'manage',
};
export const POLICY_NAME_RULE = 'policy-name';
export const POLICY_NAME_EXPLANATIONS = {
    [POLICY_NAME_RULE]: {
        description:
            'A policy is named `<role>_can_<action>_<subject>`: its role, `read`, `insert`, `update`, `delete`, or `manage` for `FOR ALL`, and what it guards. `user` may stand for the `authenticated` role.',
        why: 'A name that says who may do what lets a reader find the policy of a role and an action without reading its expressions.',
        fix: 'Rename the policy in the migration that creates it, or with `ALTER POLICY ... RENAME TO` in a new migration.',
        example:
            '`CREATE POLICY reads_orders ON app.orders FOR SELECT TO shopper ...` reports `policy-name`. Name it `shopper_can_read_orders`.',
    },
} as const satisfies RuleExplanations;
export const POLICY_NAME_VERB = '_can_';
export const POLICY_ROLE_JOINER = '_and_';
// A policy name may write a role with this word, such as `user_can_read_cards` for the authenticated role.
export const POLICY_ROLE_WORDS: Readonly<Record<string, string>> = { authenticated: 'user' };
export const POLICY_SUBJECT_PATTERN = /^[a-z\d]+(?:_[a-z\d]+)*$/u;

// row-level-security check
export const IDENTITY_CALL_MESSAGE =
    'Wrap this identity call in `(select ...)`, so that the planner evaluates it once per statement.';
// The name list reader puts public before a bare name, so a bare current_setting call reads as public.current_setting.
export const IDENTITY_FUNCTIONS: ReadonlySet<string> = new Set([
    'auth.uid',
    'pg_catalog.current_setting',
    'public.current_setting',
]);
export const OPEN_POLICY_MESSAGE = {
    qual: 'Explain why this policy allows the named roles to see every row with `USING (true)`.',
    with_check: 'Explain why this policy allows the named roles to write any row with `WITH CHECK (true)`.',
};
export const POLICY_CLAUSE = /\b(?:USING|WITH\s+CHECK)\s*\(/giu;
export const POLICY_ROLES_MESSAGE = 'This policy names no role. Add `TO` with the roles that it covers.';
export const POLICY_RULES = {
    roles: 'policy-without-roles',
    identityCall: 'per-row-identity-call',
    open: 'open-policy',
    view: 'view-without-security-invoker',
} as const;
export const ROW_SECURITY_RULE = 'row-security';
export const ROW_SECURITY_EXPLANATIONS = {
    [ROW_SECURITY_RULE]: {
        description: 'Each table in a schema of `postgres.client_schemas` turns on row level security.',
        why: 'Without it, any role that has a grant on the table reads and writes every row.',
        fix: 'Run `ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;` in a migration, and add policies.',
        example: 'A `public.orders` table without `ENABLE ROW LEVEL SECURITY` reports `row-security`.',
    },
    [POLICY_RULES.view]: {
        description: 'Each view in a client schema sets `security_invoker = true`.',
        why: 'A view runs as its owner by default, so it skips the row level security of its tables.',
        fix: 'Create the view `WITH (security_invoker = true)`.',
        example:
            '`CREATE VIEW public.order_totals AS SELECT ...` without the option reports `view-without-security-invoker`.',
    },
    [POLICY_RULES.roles]: {
        description: 'Each policy names its roles with `TO`.',
        why: 'A policy without `TO` applies to every role, `anon` included.',
        fix: 'Name the roles after `TO`, such as `TO authenticated`, or run `ALTER POLICY ... TO authenticated` in a new migration.',
        example: '`CREATE POLICY read_own ON orders USING (...)` without `TO` reports `policy-without-roles`.',
    },
    [POLICY_RULES.identityCall]: {
        description: 'A policy wraps `auth.uid()` and `current_setting()` in `(select ...)`.',
        why: 'A bare call runs once for each row, which slows queries on large tables.',
        fix: 'Write `(select auth.uid())` instead of `auth.uid()`, or run `ALTER POLICY` with that expression in a new migration.',
        example: '`USING (user_id = auth.uid())` reports `per-row-identity-call`.',
    },
    [POLICY_RULES.open]: {
        description:
            'Each explicit `USING (true)` or `WITH CHECK (true)` has a comment explaining why access is unrestricted.',
        why: 'An open policy gives the covered roles every row, and a reader needs to know that it is on purpose.',
        fix: 'Write the reason above the clause or at the end of its line. For a committed migration, explain the clause in an `ALTER POLICY` statement in a new migration.',
        example: '`CREATE POLICY read_all ON plans USING (true);` with no comment reports `open-policy`.',
    },
} as const satisfies RuleExplanations;
export const SECURITY_INVOKER_MESSAGE =
    'Clients can read this view, and it skips the row security of its tables. Set `security_invoker = true`.';
