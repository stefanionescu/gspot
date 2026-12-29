import type { Session } from '#cli/types/tools.ts';
import type { CreatePolicyStmt } from '@pgsql/types';
import { getPosition } from '#cli/system/text/positions.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import type { MigrationCheck } from '#cli/types/configurations/postgres/schema.ts';
import { PUBLIC_ROLE, KEYWORD_ROLES } from '#cli/config/configurations/postgres/schema.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    POLICY_ACTIONS,
    POLICY_NAME_RULE,
    POLICY_NAME_VERB,
    POLICY_ROLE_WORDS,
    POLICY_ROLE_JOINER,
    POLICY_SUBJECT_PATTERN,
    POLICY_NAME_EXPLANATIONS,
} from '#cli/config/configurations/postgres/access.ts';

/**
List the spellings of the roles that a policy name may start with: each role of the policy, in the word that names it
or as itself, joined in the order of `TO`. A policy without `TO` applies to PUBLIC.
*/
function listRoleSpellings(policy: CreatePolicyStmt): string[] {
    const named = listNodeFields(policy.roles, 'RoleSpec').map(
        (role) => role.rolename ?? KEYWORD_ROLES[role.roletype ?? ''] ?? '',
    );
    const roles = named.length === 0 ? [PUBLIC_ROLE] : named;
    let spellings = [''];
    for (const role of roles) {
        const word = POLICY_ROLE_WORDS[role];
        const options = word === undefined ? [role] : [word, role];
        spellings = spellings.flatMap((spelling) =>
            options.map((option) => (spelling === '' ? option : `${spelling}${POLICY_ROLE_JOINER}${option}`)),
        );
    }
    return spellings;
}

function findPolicyNameMessage(policy: CreatePolicyStmt): string | undefined {
    const { policy_name: name = '', cmd_name: command = 'all', table } = policy;
    const action = POLICY_ACTIONS[command] ?? command;
    const prefixes = listRoleSpellings(policy).map((roles) => `${roles}${POLICY_NAME_VERB}${action}_`);
    const isFits = prefixes.some(
        (prefix) => name.startsWith(prefix) && POLICY_SUBJECT_PATTERN.test(name.slice(prefix.length)),
    );
    if (isFits) return undefined;
    const [prefix = ''] = prefixes;
    return `Name this policy ${prefix}<what it guards>, such as ${prefix}${table?.relname ?? ''}.`;
}

async function checkPolicyNames(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const parsed = await readParsedMigrations(session, planned);
    const { renames } = buildDatabaseSchema(parsed, session.cache);
    const migrations = listUnfrozenMigrations(parsed, planned);
    return migrations.flatMap((migration) =>
        migration.statements.flatMap((statement) => {
            const renamed = renames.get(migration)?.get(statement);
            const previous = renamed?.kind === 'policy' ? renamed.policy : undefined;
            const policy = statement.kind === 'CreatePolicyStmt' ? statement.fields : previous;
            if (policy === undefined) return [];
            const message = findPolicyNameMessage(policy);
            if (message === undefined) return [];
            return [
                {
                    file: migration.path,
                    ...getPosition(migration.text, statement.start),
                    rule: POLICY_NAME_RULE,
                    message,
                },
            ];
        }),
    );
}

export const POSTGRES_POLICY_NAMES_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/policy-names': { check: checkPolicyNames, explanations: POLICY_NAME_EXPLANATIONS },
};
