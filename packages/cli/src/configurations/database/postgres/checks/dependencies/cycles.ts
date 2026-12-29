import { DEPENDENCY_RULES } from '#cli/config/configurations/postgres/dependencies.ts';
import { listWriteEdges } from '#cli/configurations/database/postgres/checks/dependencies/writes.ts';
import { formatSite, describeDeclaration } from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';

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
                names.set(declaration.id, describeDeclaration(declaration));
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
            const next = stack.at(-1)!;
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

function* listComponents(graph: DependencyGraph) {
    const reverse = new Map<number, number[]>();
    for (const edges of graph.values()) {
        for (const { from, to } of edges) {
            const entries = reverse.get(to) ?? [];
            entries.push(from);
            reverse.set(to, entries);
        }
    }
    const seen = new Set<number>();
    for (const id of listFinishOrder(graph).reverse()) {
        if (seen.has(id)) continue;
        seen.add(id);
        const group = new Set([id]);
        for (const node of group) {
            for (const from of reverse.get(node) ?? []) {
                if (seen.has(from)) continue;
                seen.add(from);
                group.add(from);
            }
        }
        if (group.size > 1 || graph.get(id)?.some((edge) => edge.to === id) === true) yield group;
    }
}

function getCycle(end: DependencyEdge, parents: Map<number, DependencyEdge>): DependencyEdge[] {
    const path = [end];
    let edge = end;
    while (edge.from !== end.to) {
        edge = parents.get(edge.from)!;
        path.push(edge);
    }
    return path.reverse();
}

function findReturn(
    graph: DependencyGraph,
    group: Set<number>,
    start: number,
    policy: 'proved' | 'all',
): DependencyEdge[] | undefined {
    const queue = [start];
    const parents = new Map<number, DependencyEdge>();
    for (const node of queue) {
        for (const edge of graph.get(node) ?? []) {
            if (!group.has(edge.to) || (policy === 'proved' && edge.condition !== undefined)) continue;
            if (edge.to === start) return getCycle(edge, parents);
            if (parents.has(edge.to)) continue;
            parents.set(edge.to, edge);
            queue.push(edge.to);
        }
    }
    return undefined;
}

function findShortestCycle(graph: DependencyGraph, group: Set<number>): DependencyEdge[] {
    const starts = [...group].sort((a, b) => a - b);
    for (const policy of ['proved', 'all'] as const) {
        let shortest: DependencyEdge[] | undefined;
        for (const start of starts) {
            const cycle = findReturn(graph, group, start, policy);
            if (cycle === undefined) continue;
            if (cycle.length === 1) return cycle;
            if (shortest === undefined || cycle.length < shortest.length) shortest = cycle;
        }
        if (shortest !== undefined) return shortest;
    }
    throw new Error('A cyclic component has no return path.');
}

function recordCycle(trace: DependencyTrace, names: Map<number, string>, cycle: DependencyEdge[]): void {
    const first = cycle[0]!;
    const path = cycle.map((edge) => names.get(edge.from)!).concat(names.get(first.from)!);
    const target = path.join(' → ');
    const sites = new Set(cycle.flatMap((edge) => [edge.origin, ...(edge.via ?? [])]).map(formatSite));
    const condition = cycle.find((edge) => edge.condition !== undefined)?.condition;
    const rule = condition === undefined ? DEPENDENCY_RULES.cycle : DEPENDENCY_RULES.evidence;
    const detail =
        condition === undefined ? 'Break the return path.' : `Test whether this path repeats when ${condition}.`;
    const message = `the path ${target} at ${[...sites].join(' → ')}. ${detail}`;
    const caller = { id: String(first.from), name: names.get(first.from)! };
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
        recordCycle(trace, names, findShortestCycle(graph, group));
    }
}
