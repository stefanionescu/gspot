import { isTable, findValueAt } from '#cli/system/tables.ts';
import type { SqlReference, RelationScope } from '#cli/types/parsers.ts';

// A join alias hides its inputs. Otherwise both inputs are visible.
function addRelations(names: Set<string>, value: unknown): void {
    if (Array.isArray(value)) {
        for (const relation of value) addRelations(names, relation);
        return;
    }
    if (!isTable(value)) return;
    const name = findValueAt(value, ['alias', 'aliasname']) ?? value['relname'];
    if (typeof name === 'string') {
        names.add(name);
        return;
    }
    const children = Object.entries(value).filter(
        ([key]) => key.startsWith('Range') || key === 'JoinExpr' || key === 'larg' || key === 'rarg',
    );
    for (const [, child] of children) addRelations(names, child);
}

function getQueryScope(node: Record<string, unknown>, scope: RelationScope): RelationScope {
    const { fromClause, usingClause, relation } = node;
    if (fromClause === undefined && usingClause === undefined && relation === undefined) return scope;
    const visible = new Set(scope.visible);
    addRelations(visible, fromClause);
    addRelations(visible, usingClause);
    addRelations(visible, relation);
    return { outer: scope.visible, visible };
}

/**
A CTE cannot see its query's FROM clause. An INSERT target is visible in ON CONFLICT but hidden
from the source SELECT. A non-lateral subquery can still see the enclosing query's outer aliases.
*/
function getChildScope(key: string, child: unknown, scope: RelationScope): RelationScope {
    const { outer, visible } = scope;
    if (key === 'onConflictClause') return { outer, visible: new Set([...visible, 'excluded']) };
    if (key === 'withClause' || key === 'selectStmt') return { outer, visible: outer };
    if (key === 'RangeSubselect' && findValueAt(child, ['lateral']) !== true) return { outer, visible: outer };
    return scope;
}

function classifyColumn(
    node: unknown,
    parameters: ReadonlySet<string>,
    visible: ReadonlySet<string>,
): SqlReference | undefined {
    const name = findValueAt(node, ['fields', 0, 'String', 'sval']);
    if (typeof name !== 'string') return undefined;
    const isParameter = parameters.has(name);
    if (!isParameter && !visible.has(name)) return undefined;
    if (findValueAt(node, ['fields', 1]) !== undefined) return 'qualifier';
    return isParameter ? 'parameter' : 'row';
}

function markSyntax(kind: string, node: Record<string, unknown>, references: Map<number, SqlReference>): void {
    const { location, funcformat } = node;
    if (kind === 'CollateClause' && typeof location === 'number') references.set(location, 'collation');
    if (kind !== 'FuncCall' || funcformat !== 'COERCE_SQL_SYNTAX') return;
    if (findValueAt(node, ['funcname', 1, 'String', 'sval']) !== 'normalize') return;
    const form = findValueAt(node, ['args', 1, 'A_Const', 'location']);
    if (typeof form === 'number') references.set(form, 'normalization');
}

// Only declarations and syntax can disambiguate a name without a database.
export function listSqlReferences(body: unknown, parameters: ReadonlySet<string>): Map<number, SqlReference> {
    const references = new Map<number, SqlReference>();
    function visitList(kind: string, nodes: unknown[], scope: RelationScope): void {
        if (kind !== 'fromClause' && kind !== 'usingClause') {
            for (const node of nodes) visit(kind, node, scope);
            return;
        }
        // A lateral subquery only sees FROM items before it.
        const visible = new Set(scope.outer);
        for (const node of nodes) {
            visit(kind, node, { outer: scope.outer, visible });
            addRelations(visible, node);
        }
    }
    function visitJoin(join: Record<string, unknown>, scope: RelationScope): void {
        const { larg, rarg, quals, jointype } = join;
        visit('larg', larg, scope);
        const visible = new Set(scope.visible);
        if (jointype !== 'JOIN_RIGHT' && jointype !== 'JOIN_FULL') addRelations(visible, larg);
        visit('rarg', rarg, { outer: scope.outer, visible });
        // ON sees both join inputs and correlated names, but no preceding comma-separated tables.
        const joined = new Set(scope.outer);
        addRelations(joined, larg);
        addRelations(joined, rarg);
        visit('quals', quals, { outer: scope.outer, visible: joined });
    }
    function visit(kind: string, value: unknown, scope: RelationScope): void {
        if (Array.isArray(value)) {
            visitList(kind, value, scope);
            return;
        }
        if (!isTable(value)) return;
        if (kind === 'JoinExpr') {
            visitJoin(value, scope);
            return;
        }
        const location = value['location'];
        if (kind === 'ColumnRef' && typeof location === 'number') {
            const role = classifyColumn(value, parameters, scope.visible);
            if (role !== undefined) references.set(location, role);
            return;
        }
        markSyntax(kind, value, references);
        const query = getQueryScope(value, scope);
        for (const [key, child] of Object.entries(value)) visit(key, child, getChildScope(key, child, query));
    }
    const empty = new Set<string>();
    visit('', body, { outer: empty, visible: empty });
    return references;
}
