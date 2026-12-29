import { getRequired } from '#cli/system/tables.ts';
import { DEPENDENCY_RULES } from '#cli/config/configurations/postgres/dependencies.ts';
import { listWriteEdges } from '#cli/configurations/database/postgres/checks/dependencies/writes.ts';
import { formatSite, formatDeclaration } from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';

import type {
    DependencyEdge,
    DependencyGraph,
    DependencyTrace,
    DependencyState,
} from '#cli/types/configurations/postgres/dependencies.ts';

function listLiveNames(state: DependencyState): Map<number, string> {
    const names = new Map<number, string>();
    for (const declarations of state.declarations.values()) {
        for (const declaration of declarations) {
            if (declaration.kind === 'function' || declaration.kind === 'procedure')
                names.set(declaration.id, formatDeclaration(declaration));
        }
    }
    for (const trigger of state.triggers.values()) {
        names.set(trigger.id, `trigger ${trigger.name} on ${trigger.relation.name} for ${trigger.event}`);
    }
    return names;
}

function buildGraph(trace: DependencyTrace, names: Map<number, string>): DependencyGraph {
    const graph: DependencyGraph = new Map();
    function add(edge: DependencyEdge): void {
        if (!names.has(edge.from) || !names.has(edge.to)) return;
        const edges = graph.get(edge.from) ?? [];
        edges.push(edge);
        graph.set(edge.from, edges);
    }
    for (const { from, to, lookup, condition } of trace.state.calls) {
        if (to === undefined || to === from) continue;
        add({ from, to, origin: lookup.origin, condition });
    }
    for (const edge of listWriteEdges(trace)) add(edge);
    for (const edges of graph.values()) {
        edges.sort((a, b) => (a.origin.file === b.origin.file ? a.origin.offset - b.origin.offset : 0));
    }
    return graph;
}

// Keep the DFS cursor on the heap. A chain of SQL functions can be longer than
// the JavaScript call stack even without a single cycle.
function listFinishOrder(graph: DependencyGraph): number[] {
    const seen = new Set<number>();
    const finished: number[] = [];
    for (const id of graph.keys()) {
        if (seen.has(id)) continue;
        seen.add(id);
        const stack = [{ node: id, index: 0 }];
        while (stack.length > 0) {
            const next = stack.at(-1);
            if (next === undefined) throw new Error('A nonempty traversal stack has no node.');
            const edge = graph.get(next.node)?.[next.index++];
            if (edge === undefined) {
                finished.push(next.node);
                stack.pop();
            } else if (!seen.has(edge.to)) {
                seen.add(edge.to);
                stack.push({ node: edge.to, index: 0 });
            }
        }
    }
    return finished;
}

function reverseGraph(graph: DependencyGraph) {
    const reverse = new Map<number, number[]>();
    for (const edges of graph.values()) {
        for (const { from, to } of edges) {
            const entries = reverse.get(to) ?? [];
            entries.push(from);
            reverse.set(to, entries);
        }
    }
    return reverse;
}

function findComponent(reverse: Map<number, number[]>, seen: Set<number>, id: number) {
    const group = new Set([id]);
    const stack = [id];
    seen.add(id);
    while (stack.length > 0) {
        const node = stack.pop();
        if (node === undefined) break;
        const parents = reverse.get(node) ?? [];
        for (const from of parents) {
            if (seen.has(from)) continue;
            seen.add(from);
            stack.push(from);
            group.add(from);
        }
    }
    return group;
}

function* listComponents(graph: DependencyGraph) {
    const reverse = reverseGraph(graph);
    const seen = new Set<number>();
    const order = listFinishOrder(graph).toReversed();
    for (const id of order) {
        if (seen.has(id)) continue;
        const group = findComponent(reverse, seen, id);
        if (group.size > 1 || graph.get(id)?.some((edge) => edge.to === id) === true) yield group;
    }
}

function getCycle(end: DependencyEdge, parents: Map<number, DependencyEdge>): DependencyEdge[] {
    const path = [end];
    let edge = end;
    while (edge.from !== end.to) {
        edge = getRequired(parents, edge.from, 'cycle predecessor');
        path.push(edge);
    }
    return path.toReversed();
}

function listNeighbors(graph: DependencyGraph, node: number, group: Set<number>, policy: 'proved' | 'all') {
    const edges = graph.get(node) ?? [];
    const members = edges.filter((edge) => group.has(edge.to));
    return policy === 'all' ? members : members.filter((edge) => edge.condition === undefined);
}

function findReturnPath(
    graph: DependencyGraph,
    group: Set<number>,
    start: number,
    policy: 'proved' | 'all',
): DependencyEdge[] | undefined {
    const queue = [start];
    const parents = new Map<number, DependencyEdge>();
    for (let index = 0; index < queue.length; index++) {
        const node = queue[index];
        if (node === undefined) continue;
        for (const edge of listNeighbors(graph, node, group, policy)) {
            if (parents.has(edge.to)) continue;
            if (edge.to === start) return getCycle(edge, parents);
            parents.set(edge.to, edge);
            queue.push(edge.to);
        }
    }
    return undefined;
}

function selectShortestCycle(graph: DependencyGraph, group: Set<number>): DependencyEdge[] {
    const starts = [...group].toSorted((a, b) => a - b);
    for (const policy of ['proved', 'all'] as const) {
        let shortest: DependencyEdge[] | undefined;
        for (const start of starts) {
            const cycle = findReturnPath(graph, group, start, policy);
            if (cycle === undefined) continue;
            if (cycle.length === 1) return cycle;
            if (shortest === undefined || cycle.length < shortest.length) shortest = cycle;
        }
        if (shortest !== undefined) return shortest;
    }
    throw new Error('A cyclic component has no return path.');
}

function recordCycle(trace: DependencyTrace, names: Map<number, string>, cycle: DependencyEdge[]): void {
    const [first] = cycle;
    if (first === undefined) throw new Error('A cycle needs at least one edge.');
    const name = getRequired(names, first.from, 'cycle start');
    const path = [name, ...cycle.map((edge) => getRequired(names, edge.to, 'cycle target'))];
    const target = path.join(' → ');
    const sites = new Set(cycle.flatMap((edge) => [edge.origin, ...(edge.via ?? [])]).map((site) => formatSite(site)));
    const condition = cycle.find((edge) => edge.condition !== undefined)?.condition;
    const rule = condition === undefined ? DEPENDENCY_RULES.cycle : DEPENDENCY_RULES.evidence;
    const detail =
        condition === undefined ? 'Break the return path.' : `Test whether this path repeats when ${condition}.`;
    const message = `the path ${target} at ${[...sites].join(' → ')}. ${detail}`;
    const caller = { id: String(first.from), name };
    const key = JSON.stringify(cycle.map((edge) => edge.from));
    const previous = trace.cycles.get(key);
    if (previous !== undefined && (previous.rule === DEPENDENCY_RULES.cycle || condition !== undefined)) return;
    trace.cycles.set(key, { origin: first.origin, step: trace.step, caller, rule, target, message });
}

/**
Inspect a lifetime before a replacement, drop or rollback can end it. A test
overlay inherits the application graph without repeating its old findings.
*/
export function checkCycles(trace: DependencyTrace): void {
    if (!trace.dirty) return;
    trace.dirty = false;
    const names = listLiveNames(trace.state);
    const graph = buildGraph(trace, names);
    for (const group of listComponents(graph)) {
        trace.session.cancelSignal?.throwIfAborted();
        if (!group.values().some((id) => id >= trace.firstId || trace.firing.has(id))) continue;
        recordCycle(trace, names, selectShortestCycle(graph, group));
    }
}
