import { posix } from 'node:path';
import { CheckStop } from '#cli/system/errors.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import type { TomlSyntax } from '#cli/types/parsers/formats.ts';
import { parseTomlSyntax } from '#cli/parsers/formats/toml/syntax.ts';
import type { MigrationCheck } from '#cli/types/configurations/postgres/schema.ts';
import { HOOK_DEPENDENCIES_CHECK } from '#cli/config/configurations/postgres/migrations.ts';
import { quoteIdentifier } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type { DatabaseHook, SupabaseProjectFile } from '#cli/types/configurations/platform.ts';
import { formatSite } from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import type { PlannedCheck, CheckFinding, CheckSession, CheckRunOptions } from '#cli/types/engine.ts';
import { readSupabaseProjectFile } from '#cli/configurations/platform/supabase/checks/project-file.ts';
import { DEPENDENCY_RULES, HOOK_EXPLANATIONS } from '#cli/config/configurations/postgres/dependencies.ts';
import type { SqlDeclaration, DependencyState } from '#cli/types/configurations/postgres/dependencies.ts';
import { hasDatabaseAccess } from '#cli/configurations/database/postgres/checks/dependencies/privileges.ts';
import { HOOK_ROLE, HOOK_TYPE, HOOK_ADDRESS, SUPABASE_PROJECT_FILE } from '#cli/config/configurations/supabase.ts';

import {
    getReplayIssue,
    buildDependencyAnalysis,
} from '#cli/configurations/database/postgres/checks/dependencies/migrations.ts';

function parseHookAddress(value: unknown): DatabaseHook['target'] {
    if (typeof value !== 'string') return undefined;
    const match = HOOK_ADDRESS.exec(value)?.groups;
    if (match === undefined) return undefined;
    const { database, schema, name } = match;
    if (database === undefined || schema === undefined || name === undefined) return undefined;
    return { database, schema: quoteIdentifier(schema), name: quoteIdentifier(name) };
}

function getHookLocation(syntax: TomlSyntax, name: string, key: string): Pick<DatabaseHook, 'key' | 'line' | 'column'> {
    const path = ['auth', 'hook', name, key];
    const property = syntax.pathNodes.find(
        ({ keyPath }) =>
            keyPath.length === path.length && path.every((component, index) => keyPath[index] === component),
    );
    const start = property?.node.loc.start;
    return { key: path.join('.'), line: start?.line ?? 1, column: (start?.column ?? 0) + 1 };
}

function listDatabaseHooks(project: SupabaseProjectFile, syntax: TomlSyntax): DatabaseHook[] {
    const settings = project.auth?.hook;
    if (settings === undefined) return [];
    const hooks: DatabaseHook[] = [];
    for (const [name, hook] of Object.entries(settings)) {
        if (hook.enabled !== true) continue;
        if (typeof hook.uri === 'string' && /^https?:\/\//iu.test(hook.uri)) continue;
        const key = hook.uri === undefined ? 'enabled' : 'uri';
        hooks.push({ ...getHookLocation(syntax, name, key), target: parseHookAddress(hook.uri) });
    }
    return hooks;
}

function formatAccessSite(declaration: SqlDeclaration | undefined): string {
    const site = declaration?.accessSite ?? declaration?.origin;
    if (site === undefined) return '';
    return ` Check ${formatSite(site)}.`;
}

function checkHookAccess(
    state: DependencyState,
    routine: SqlDeclaration,
    hook: DatabaseHook,
    file: string,
): CheckFinding[] {
    const schema = state.declarations.get(quoteIdentifier(routine.schema))?.find((entry) => entry.kind === 'schema');
    const rights = [
        { privilege: 'USAGE', declaration: schema, resource: `schema ${quoteIdentifier(routine.schema)}` },
        { privilege: 'EXECUTE', declaration: routine, resource: `function ${routine.name}(${HOOK_TYPE})` },
    ];
    const findings: CheckFinding[] = [];
    const at = { file, line: hook.line, column: hook.column };
    for (const { privilege, declaration, resource } of rights) {
        const access =
            declaration === undefined ? routine.schema === 'public' : hasDatabaseAccess(state, declaration, HOOK_ROLE);
        if (access === true) continue;
        const where = formatAccessSite(declaration);
        const advice =
            access === false
                ? `Grant ${privilege} on ${resource} to ${HOOK_ROLE}.`
                : `Verify that ${HOOK_ROLE} has ${privilege} on ${resource} through its role memberships.`;
        const rule = access === false ? DEPENDENCY_RULES.access : DEPENDENCY_RULES.evidence;
        findings.push({ ...at, rule, message: `${hook.key} requires database access. ${advice}${where}` });
    }
    return findings;
}

function matchHookSignature(state: DependencyState, name: string) {
    const routines = state.declarations.get(name) ?? [];
    const functions = routines.filter(({ kind, parameters }) => kind === 'function' && parameters.length === 1);
    const routine = functions.find(
        ({ parameters, returns }) => parameters[0]?.type === HOOK_TYPE && returns === HOOK_TYPE,
    );
    const isUnclear = functions.some(({ parameters, returns }) => {
        const type = parameters[0]?.type;
        return (type === '?' && (returns === HOOK_TYPE || returns === '?')) || (type === HOOK_TYPE && returns === '?');
    });
    return { routine, isUnclear, site: routines[0]?.origin ?? state.dropped.get(name) };
}

function checkDatabaseHook(state: DependencyState, hook: DatabaseHook, file: string): CheckFinding[] {
    const { line, column, target, key } = hook;
    const at = { file, line, column, rule: DEPENDENCY_RULES.hook };
    if (target === undefined)
        return [{ ...at, message: `${key} needs a database hook address with a database, schema, and function name.` }];
    if (target.database !== 'postgres')
        return [
            {
                ...at,
                rule: DEPENDENCY_RULES.evidence,
                message: `Verify the database and function permissions for ${key} in the target database.`,
            },
        ];
    const name = `${target.schema}.${target.name}`;
    const { routine, isUnclear, site } = matchHookSignature(state, name);
    if (routine !== undefined) return checkHookAccess(state, routine, hook, file);
    if (isUnclear)
        return [
            {
                ...at,
                rule: DEPENDENCY_RULES.evidence,
                message: `Check the column types in the signature of ${name} for ${key}.`,
            },
        ];
    const where = site === undefined ? '' : ` Check ${formatSite(site)}.`;
    return [{ ...at, message: `${key} requires function ${name}(${HOOK_TYPE}) returning ${HOOK_TYPE}.${where}` }];
}

async function checkHookDependencies(
    session: CheckSession,
    planned: PlannedCheck,
    options: CheckRunOptions,
): Promise<CheckFinding[]> {
    const file = posix.join(planned.scope.path, SUPABASE_PROJECT_FILE);
    if (!session.repository.paths.has(file)) return [];
    const parsed = readSupabaseProjectFile(session, planned);
    if (parsed === undefined) return [];
    if ('error' in parsed) return [parsed.error];
    const syntax = parseTomlSyntax(readTrackedText(session.cache, file), parsed.value);
    const hooks = listDatabaseHooks(parsed.value, syntax);
    if (hooks.length === 0) return [];
    const migrations = await readParsedMigrations(session, planned);
    const analysis = await buildDependencyAnalysis(session, planned.scope, migrations);
    if (analysis.blocked) {
        const issue = getReplayIssue(session, options.active ?? [planned], planned.scope.path, analysis);
        if (issue.reporter === HOOK_DEPENDENCIES_CHECK) return issue.findings;
        throw new CheckStop('skipped', `${issue.reason} ${issue.reporter} reports where.`);
    }
    return hooks.flatMap((hook) => checkDatabaseHook(analysis.state, hook, file));
}

export const SUPABASE_HOOK_DEPENDENCIES_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    [HOOK_DEPENDENCIES_CHECK]: { check: checkHookDependencies, explanations: HOOK_EXPLANATIONS },
};
