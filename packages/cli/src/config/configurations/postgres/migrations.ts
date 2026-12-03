// edited-migrations check
export const DELETED_MIGRATION_MESSAGE =
    'This committed migration is deleted or renamed. Restore it, and write the change as a new migration.';
export const DRIFT_GUARD_MESSAGE =
    '`IF NOT EXISTS` hides schema drift. Use it only on `CREATE INDEX CONCURRENTLY`, which cannot run in a transaction.';
export const DRIFT_GUARD_RULE = 'drift-guard';
export const FROZEN_EDIT_MESSAGE =
    'This migration differs from its committed text. Restore it and write a new migration.';
export const FROZEN_RULE = 'frozen';

// generated config
export const SQUAWK_ALL_LEVEL_ON = ['require-table-schema'] as const;

// migration-order check
export const MIGRATION_RULES = { version: 'version', duplicateVersion: 'duplicate-version', order: 'order' } as const;
export const MISSING_VERSION_MESSAGE = 'The file name starts with no version number.';

// migrations check
export const DOWN_MIGRATION_SUFFIX = '.down.sql';
export const MIGRATION_DOWN = /^[\t ]*--[\t ]*migrate:down\b/mu;
export const MIGRATION_SYNTAX_SKIP = 'A migration does not parse. postgres/migration-order reports where.';
export const MIGRATION_VERSION = /^V?(?<version>\d+(?:[._]\d+)*)/u;
export const PRISMA_MIGRATION_FILE = 'migration.sql';
export const SQUAWK_CHECK = 'postgres/squawk';
