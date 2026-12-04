import type { Session } from '#cli/types/tools.ts';
import type { CreatePolicyStmt } from '@pgsql/types';
import { listNodeFields } from '#cli/parsers/code/sql.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { PUBLIC_ROLE } from '#cli/config/configurations/postgres/schema.ts';
import { getRoleName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { POLICY_NAME_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';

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
} from '#cli/config/configurations/postgres/access.ts';

/**
List the spellings of the roles that a policy name may start with: each role of the policy, in the word that names it
or as itself, joined in the order of `TO`. A policy without `TO` applies to PUBLIC.
*/
function listRoleSpellings(policy: CreatePolicyStmt): string[] {
    const named = listNodeFields(policy.roles, 'RoleSpec').map((role) => getRoleName(role));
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

function findNameMessage(policy: CreatePolicyStmt): string | undefined {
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
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    return migrations.flatMap((migration) =>
        migration.statements.flatMap((statement) => {
            if (statement.kind !== 'CreatePolicyStmt') return [];
            const message = findNameMessage(statement.fields);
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

export const POSTGRES_POLICY_NAMES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/policy-names': { check: checkPolicyNames, explanations: POLICY_NAME_EXPLANATIONS },
};
