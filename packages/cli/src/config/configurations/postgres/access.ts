// grants check
export const GRANT_ALL_MESSAGE = 'GRANT ALL gives every privilege, present and future; name the privileges.';
export const GRANT_ALL_RULE = 'grant-all';
export const PUBLIC_CALL_RULE = 'public-execute';
export const TRIGGER_GRANT_RULE = 'trigger-execute-grant';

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
export const POLICY_NAME_VERB = '_can_';
export const POLICY_ROLE_JOINER = '_and_';
// A policy name may write a role with this word, such as `user_can_read_cards` for the authenticated role.
export const POLICY_ROLE_WORDS: Readonly<Record<string, string>> = { authenticated: 'user' };
export const POLICY_SUBJECT_PATTERN = /^[a-z\d]+(?:_[a-z\d]+)*$/u;
export const PUBLIC_ROLE = 'public';

// row-level-security check
export const IDENTITY_CALL_MESSAGE =
    'Wrap this identity call in `(select ...)`, so that the planner evaluates it once per statement.';
// The name list reader puts public before a bare name, so a bare current_setting call reads as public.current_setting.
export const IDENTITY_FUNCTIONS: ReadonlySet<string> = new Set([
    'auth.uid',
    'pg_catalog.current_setting',
    'public.current_setting',
]);
export const OPEN_POLICY_MESSAGE =
    'This `USING (true)` policy has no comment. Say why the table is public or service-only.';
export const POLICY_ROLES_MESSAGE = 'This policy names no role. Add `TO` with the roles that it covers.';
export const POLICY_RULES = {
    roles: 'policy-without-roles',
    identityCall: 'per-row-identity-call',
    open: 'open-policy',
    view: 'view-without-security-invoker',
} as const;
export const ROW_SECURITY_RULE = 'row-security';
export const SECURITY_INVOKER_MESSAGE =
    'Clients can read this view, and it skips the row security of its tables. Set `security_invoker = true`.';
export const SQL_COMMENT = /--|\/\*/u;
