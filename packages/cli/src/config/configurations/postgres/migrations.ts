import type { RuleExplanations } from '#cli/types/tools.ts';
import { SYNTAX_EXPLANATIONS } from '#cli/config/configurations/shared.ts';
import { DOTTED_VERSION, VERSION_COMPONENTS } from '#cli/config/settings/tables.ts';

// edited-migrations check
export const EDITED_MIGRATIONS_CHECK = 'postgres/edited-migrations';
export const DELETED_MIGRATION_MESSAGE =
    'This committed migration is deleted or renamed. Restore it, and write the change as a new migration.';
export const DRIFT_GUARD_MESSAGE =
    '`IF NOT EXISTS` hides schema drift. Use it only on `CREATE INDEX CONCURRENTLY`, which cannot run in a transaction.';
export const DRIFT_GUARD_RULE = 'drift-guard';
export const FROZEN_EDIT_MESSAGE =
    'This migration differs from its committed text. Restore it and write a new migration.';
export const FROZEN_RULE = 'frozen';
export const EDITED_MIGRATION_EXPLANATIONS = {
    [FROZEN_RULE]: {
        description: 'A committed migration keeps its path and its committed text.',
        why: 'A database that already ran the migration skips the new text, so it drifts from a new database.',
        fix: 'Undo the edit, the rename, or the deletion, and put the change in a new migration.',
        example:
            'A changed column type in a committed `20260101_create_orders.sql` reports `frozen`, and so does deleting that file.',
    },
    [DRIFT_GUARD_RULE]: {
        description:
            'No migration after `postgres.frozen_through` uses `IF NOT EXISTS`, except `CREATE INDEX CONCURRENTLY`. None uses `OR REPLACE` on a function or procedure that no earlier migration creates.',
        why: 'The guard skips the statement, or replaces the function, when the object already exists, so a database whose schema drifted from the migrations shows no error.',
        fix: 'Remove `IF NOT EXISTS` or `OR REPLACE`, so that the migration fails when the object already exists.',
        example:
            '`CREATE TABLE IF NOT EXISTS orders (id bigint)` reports `drift-guard`, and so does `CREATE OR REPLACE FUNCTION` of a new function.',
    },
} as const satisfies RuleExplanations;
export const REPLACEMENT_DRIFT_MESSAGE =
    '`OR REPLACE` hides schema drift on a function that no earlier migration creates. Remove it, so that the migration fails when the function already exists.';

// generated config
export const SQUAWK_ALL_LEVEL_ON = ['require-table-schema'] as const;

// migration-order check
export const MIGRATION_RULES = { version: 'version', duplicateVersion: 'duplicate-version', order: 'order' } as const;
export const MIGRATION_ORDER_EXPLANATIONS = {
    [MIGRATION_RULES.order]: {
        description: 'A new migration sorts after every committed migration.',
        why: 'A database that already ran the committed migrations skips an older version, or runs it out of order.',
        fix: 'Rename the new migration with a version after the newest committed one.',
        example: 'A new `20250101_add_index.sql` after a committed `20260101_create_orders.sql` reports `order`.',
    },
    [MIGRATION_RULES.version]: {
        description: 'Each migration file name starts with a version number.',
        why: 'The version sets the order in which the migrations run.',
        fix: 'Rename the file with a version prefix, such as a timestamp.',
        example: '`add_orders.sql` reports `version`; `20260103120000_add_orders.sql` does not.',
    },
    [MIGRATION_RULES.duplicateVersion]: {
        description: 'Each migration has its own version.',
        why: 'Two files with one version run in an order that the migration tool does not define.',
        fix: 'Give one of the files a new version.',
        example: '`20260101_create_orders.sql` and `20260101_create_users.sql` report `duplicate-version`.',
    },
    ...SYNTAX_EXPLANATIONS,
} as const satisfies RuleExplanations;
export const MISSING_VERSION_MESSAGE = 'The file name starts with no version number.';

// migrations check
export const HOOK_DEPENDENCIES_CHECK = 'supabase/hook-dependencies';
export const MIGRATION_DEPENDENCIES_CHECK = 'postgres/migration-dependencies';
export const TEST_DEPENDENCIES_CHECK = 'postgres/test-dependencies';
export const DEPENDENCY_CHECKS: ReadonlySet<string> = new Set([
    MIGRATION_DEPENDENCIES_CHECK,
    HOOK_DEPENDENCIES_CHECK,
    TEST_DEPENDENCIES_CHECK,
]);
export const DOWN_MIGRATION_SUFFIX = '.down.sql';
export const MIGRATION_DOWN = /^[\t ]*--[\t ]*migrate:down\b/mu;
export const MIGRATION_ORDER_CHECK = 'postgres/migration-order';
export const MIGRATION_SKIP = 'A migration has invalid SQL or an ambiguous version.';
// An underscore before the description belongs to the description unless a double underscore separates it.
export const MIGRATION_VERSION = new RegExp(`^V?(?<version>${VERSION_COMPONENTS}(?=__|$)|${DOTTED_VERSION})`, 'u');
export const FORMER_MIGRATION_VERSION = new RegExp(`^V?(?<version>${VERSION_COMPONENTS})`, 'u');
export const PRISMA_MIGRATION_FILE = 'migration.sql';
export const ZERO_VERSION_COMPONENT = 0n;
