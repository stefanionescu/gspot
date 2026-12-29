import type { CheckFinding } from '#cli/types/engine.ts';
import type { SqlOrigin } from '#cli/types/parsers/sql.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { SUPABASE_DATABASE_MEMBERS } from '#cli/config/configurations/supabase.ts';
import { DEPENDENCY_RULES } from '#cli/config/configurations/postgres/dependencies.ts';
import { listIdentifiers, listVisibleNames } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { BUILT_IN_TYPES, BUILT_IN_SCHEMAS, BUILT_IN_RELATIONS } from '#cli/config/configurations/postgres/schema.ts';
import { scoreArguments, matchRoutineCall } from '#cli/configurations/database/postgres/checks/dependencies/calls.ts';

import type {
    SqlMatch,
    SqlCaller,
    SqlTarget,
    SqlLookup,
    RowTrigger,
    QueryContext,
    SqlDeclaration,
    SqlObservation,
    DependencyTrace,
    DependencyState,
    DeclarationSite,
} from '#cli/types/configurations/postgres/dependencies.ts';

function isCompatibleKind(declaration: SqlDeclaration, target: SqlTarget): boolean {
    if (target.kind === 'type' && declaration.kind === 'relation') return true;
    if (target.kind === 'relation' && declaration.kind === 'sequence') return true;
    return target.kind === declaration.kind;
}

function canSupplyTarget({ declaration, extension }: DeclarationSite, target: SqlTarget): boolean {
    if (!isCompatibleKind(declaration, target)) return false;
    if (target.arguments === undefined || extension === true) return true;
    return (
        scoreArguments(declaration.parameters, target.arguments, target.exact === true ? 'identity' : 'call') !==
        undefined
    );
}

function findPlatformMember(name: string, target: SqlTarget): SqlMatch | undefined {
    const entry = SUPABASE_DATABASE_MEMBERS[name];
    if (entry === target.kind) return { status: 'found' };
    if (entry === undefined || typeof entry === 'string' || target.kind !== 'function') return undefined;
    const counts = typeof entry === 'number' ? [entry] : entry;
    const isAccepted = target.arguments === undefined || counts.includes(target.arguments.length);
    return { status: isAccepted ? 'found' : 'wrong' };
}

function isBuiltIn(name: string, target: SqlTarget): boolean {
    const [schema, identifier] = listIdentifiers(name);
    if (schema !== 'pg_catalog' || identifier === undefined) return false;
    if (target.kind === 'type') return BUILT_IN_TYPES.has(identifier);
    return target.kind === 'relation' && BUILT_IN_RELATIONS.has(identifier);
}

function findExternal(state: DependencyState, name: string, target: SqlTarget): SqlMatch | undefined {
    if (target.kind === 'schema' && BUILT_IN_SCHEMAS.has(name)) return { status: 'found' };
    const extension = state.extensions.get(name);
    if (extension?.kind === target.kind) return { status: 'found' };
    if (isBuiltIn(name, target)) return { status: 'found' };
    if (state.platform) return findPlatformMember(name, target);
    return undefined;
}

function getTargetLabel(target: SqlTarget): string {
    const label = `${target.kind} ${target.name}`;
    if (target.arguments === undefined) return label;
    const types = target.arguments.map((argument) =>
        argument.name === undefined ? argument.type : `${argument.name} => ${argument.type}`,
    );
    return `${label}(${types.join(', ')})`;
}

function matchNamedDeclaration({ names, target }: SqlLookup, state: DependencyState): SqlMatch {
    for (const name of names) {
        const declaration = state.declarations.get(name)?.find((each) => isCompatibleKind(each, target));
        if (declaration !== undefined) return { status: 'found', declaration };
        const external = findExternal(state, name, target);
        if (external !== undefined) return external;
    }
    return { status: 'missing' };
}

function findLaterSite(trace: DependencyTrace, observation: SqlObservation): DeclarationSite | undefined {
    const { lookup, step } = observation;
    if (lookup === undefined) return undefined;
    return lookup.names
        .flatMap((name) => trace.sites.get(name) ?? [])
        .filter((site) => site.step > step && canSupplyTarget(site, lookup.target))
        .toSorted((left, right) => left.step - right.step)[0];
}

function formatDependency(trace: DependencyTrace, observation: SqlObservation): CheckFinding {
    const { origin, caller, target, lookup } = observation;
    let { rule, message } = observation;
    const later = findLaterSite(trace, observation);
    if (later !== undefined) {
        if (rule === DEPENDENCY_RULES.missing || rule === DEPENDENCY_RULES.signature) rule = DEPENDENCY_RULES.late;
        message = `${target}, defined later at ${formatSite(later.declaration.origin)}. Define it before this use.`;
    } else if (lookup !== undefined) {
        const change = lookup.names.map((name) => trace.state.dropped.get(name)).find((site) => site !== undefined);
        if (change !== undefined) message += ` The name changed or disappeared at ${formatSite(change)}.`;
    }
    const via = origin.via === undefined || origin.via.length === 0 ? '' : ` Included from ${origin.via.join(' → ')}.`;
    return {
        file: origin.file,
        ...getPosition(origin.text, origin.offset),
        rule,
        message: `${caller.name} uses ${message}${via}`,
    };
}

export function formatSite({ file, text, offset, via = [] }: SqlOrigin): string {
    const { line, column } = getPosition(text, offset);
    const site = `${file}:${String(line)}:${String(column)}`;
    return [...via, site].join(' → ');
}

export function listDependencyFindings(trace: DependencyTrace): CheckFinding[] {
    const groups = new Set<string>();
    const findings: CheckFinding[] = [];
    const observations = [...trace.observations, ...trace.cycles.values()];
    const ordered = observations.toSorted(
        (a, b) => a.step - b.step || (a.origin.file === b.origin.file ? a.origin.offset - b.origin.offset : 0),
    );
    for (const observation of ordered) {
        const { caller, target } = observation;
        const finding = formatDependency(trace, observation);
        const { rule } = finding;
        const key = JSON.stringify([caller.id, rule, target]);
        if (groups.has(key)) continue;
        groups.add(key);
        findings.push(finding);
    }
    return findings;
}

export function buildTriggerCaller(trigger: RowTrigger): SqlCaller {
    const { name, relation, event, id } = trigger;
    const label = `trigger ${name} on ${relation.name} for ${event}`;
    return { trigger, name: label, id: String(id) };
}

export function reportDependency(
    context: Pick<QueryContext, 'trace' | 'caller'>,
    origin: SqlOrigin,
    rule: string,
    issue: Pick<SqlObservation, 'target' | 'message' | 'lookup'>,
): void {
    const { trace, caller } = context;
    const observation = { step: trace.step, caller, origin, rule, ...issue };
    trace.observations.push(observation);
}

export function requestEvidence(context: QueryContext, origin: SqlOrigin, detail: string): void {
    const target = `${formatSite(origin)} ${detail}`;
    const message = `an unresolved expression. ${detail}`;
    reportDependency(context, origin, DEPENDENCY_RULES.evidence, { target, message });
}

export function formatDeclaration(declaration: SqlDeclaration): string {
    const { kind, name, parameters } = declaration;
    if (kind !== 'function' && kind !== 'procedure') return name;
    return `${name}(${parameters.map((parameter) => parameter.type).join(', ')})`;
}

export function matchDependency(lookup: SqlLookup, state: DependencyState): SqlMatch {
    const { names, target } = lookup;
    if (names.length === 0) return { status: 'unclear', detail: `Test ${target.name} with the runtime search path.` };
    if (target.kind === 'function' || target.kind === 'procedure') {
        const match = matchRoutineCall(lookup, state);
        if (match.status !== 'missing') return match;
        for (const name of names) {
            const external = findExternal(state, name, target);
            if (external !== undefined) return external;
        }
        return match;
    }
    return matchNamedDeclaration(lookup, state);
}

export function buildLookup(target: SqlTarget, origin: SqlOrigin, search: string[] | null): SqlLookup {
    const isGlobal = target.kind === 'schema' || target.kind === 'extension';
    const names = isGlobal ? [target.name] : listVisibleNames(target.name, search, target.kind);
    return { target, origin, names };
}

export function checkLookup(context: QueryContext, lookup: SqlLookup, rule?: string): SqlMatch {
    const { origin, target } = lookup;
    const result = matchDependency(lookup, context.trace.state);
    if (result.status === 'found') return result;
    const label = getTargetLabel(target);
    if (result.status === 'unclear') {
        requestEvidence(context, origin, `${label}. ${result.detail ?? ''}`);
        return result;
    }
    const isWrong = result.status === 'wrong';
    const defect = context.caller.job === true ? DEPENDENCY_RULES.job : rule;
    const kind = defect ?? (isWrong ? DEPENDENCY_RULES.signature : DEPENDENCY_RULES.missing);
    const message = isWrong
        ? `${label}, but no visible signature matches. Check the input types and routine kind.`
        : `${label}, which is missing. Define it before this use.`;
    reportDependency(context, origin, kind, { target: label, message, lookup });
    return result;
}
