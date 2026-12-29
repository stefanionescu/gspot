import { WRITE_EVENTS, RELATION_NODES, TYPE_NODES, CALL_NODES, RANGE_CHILDREN } from '#cli/config/parsers/sql.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';

import type {
    SqlUse,
    SqlWrite,
    QueryNode,
    SqlStatement,
    SqlReference,
    QueryVisitor,
    SqlNodeFields,
    RelationScope,
} from '#cli/types/parsers/sql.ts';

// A join alias hides its inputs. Otherwise both inputs are visible.
function addRelations(names: Set<string>, value: unknown, aliases?: Map<string, SqlNodeFields['RangeVar']>): void {
    if (Array.isArray(value)) {
        for (const relation of value) addRelations(names, relation, aliases);
        return;
    }
    if (!isTable(value)) return;
    const name = findValueAt(value, ['alias', 'aliasname']) ?? value['relname'];
    if (typeof name === 'string') {
        names.add(name);
        if (typeof value['relname'] === 'string') aliases?.set(name, value);
        return;
    }
    const children = Object.entries(value).filter(
        ([key]) => key.startsWith('Range') || RANGE_CHILDREN.has(key),
    );
    for (const [, child] of children) addRelations(names, child, aliases);
}

function getQueryScope(node: Record<string, unknown>, scope: RelationScope): RelationScope {
    const { fromClause, usingClause, relation, withClause } = node;
    if (fromClause === undefined && usingClause === undefined && relation === undefined && withClause === undefined)
        return scope;
    const visible = new Set(scope.visible);
    const aliases = new Map(scope.aliases);
    const tables = new Set(scope.tables);
    const ctes = findValueAt(withClause, ['ctes']);
    if (Array.isArray(ctes)) {
        for (const entry of ctes) {
            const name = findValueAt(entry, ['CommonTableExpr', 'ctename']);
            if (typeof name === 'string') tables.add(name);
        }
    }
    addRelations(visible, fromClause, aliases);
    addRelations(visible, usingClause, aliases);
    addRelations(visible, relation, aliases);
    return { outer: scope.visible, visible, aliases, tables };
}

/**
A CTE cannot see its query's FROM clause. An INSERT target is visible in ON CONFLICT but hidden
from the source SELECT. A non-lateral subquery can still see the enclosing query's outer aliases.
*/
function getChildScope(key: string, child: unknown, scope: RelationScope): RelationScope {
    const { outer, visible } = scope;
    if (key === 'onConflictClause') return { ...scope, outer, visible: new Set([...visible, 'excluded']) };
    if (key === 'withClause' || key === 'selectStmt') return { ...scope, outer, visible: outer };
    if (key === 'RangeSubselect' && findValueAt(child, ['lateral']) !== true)
        return { ...scope, outer, visible: outer };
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

function walkQueryScopes(body: unknown, inspect: QueryVisitor): void {
    function visitList(kind: string, nodes: unknown[], scope: RelationScope, parent?: QueryNode): void {
        if (kind !== 'fromClause' && kind !== 'usingClause') {
            for (const node of nodes) visit(kind, node, scope, parent);
            return;
        }
        // A lateral subquery only sees FROM items before it.
        const visible = new Set(scope.outer);
        for (const node of nodes) {
            visit(kind, node, { ...scope, visible }, parent);
            addRelations(visible, node);
        }
    }
    function visitJoin(join: Record<string, unknown>, scope: RelationScope): void {
        const { larg, rarg, quals, jointype } = join;
        visit('larg', larg, scope);
        const visible = new Set(scope.visible);
        if (jointype !== 'JOIN_RIGHT' && jointype !== 'JOIN_FULL') addRelations(visible, larg);
        visit('rarg', rarg, { ...scope, visible });
        // ON sees both join inputs and correlated names, but no preceding comma-separated tables.
        const joined = new Set(scope.outer);
        addRelations(joined, larg);
        addRelations(joined, rarg);
        visit('quals', quals, { ...scope, visible: joined });
    }
    function visitCtes(entries:unknown[],scope:RelationScope,parent:QueryNode):void{
        const tables=new Set(scope.tables);
        for (const entry of entries){
            visit('ctes',entry,{...scope,tables:new Set(tables)},parent);
            const name=findValueAt(entry,['CommonTableExpr','ctename']);
            if(typeof name==='string')tables.add(name);
        }
    }
    function visit(kind: string, value: unknown, scope: RelationScope, parent?: QueryNode): void {
        if (Array.isArray(value)) {
            visitList(kind, value, scope, parent);
            return;
        }
        if (!isTable(value)) return;
        if(kind==='relations' && parent?.kind==='TruncateStmt'){
            visit('RangeVar',value['RangeVar'],scope,parent);
            return;
        }
        if (kind === 'JoinExpr') {
            visitJoin(value, scope);
            return;
        }
        const node = { kind, fields: value };
        inspect(node, scope, parent);
        const query = getQueryScope(value, scope);
        const children=Object.entries(value);
        for(const [key,child] of children){
            const entries=key==='withClause'?findValueAt(child,['ctes']):undefined;
            if(Array.isArray(entries)&&findValueAt(child,['recursive'])!==true)visitCtes(entries,scope,node);
            else visit(key,child,getChildScope(key,child,query),node);
        }
    }
    const empty = new Set<string>();
    visit('', body, { outer: empty, visible: empty, tables: empty, aliases: new Map() });
}

function keepsColumn(target:SqlNodeFields['ResTarget'],relation:SqlNodeFields['RangeVar']|undefined):boolean{
    const {val,name}=target;
    if (val === undefined || !('ColumnRef' in val)) return false;
    const identifiers = listNodeFields(val.ColumnRef.fields,'String').map(({sval})=>sval);
    if(identifiers.at(-1)!==name)return false;
    const owner=identifiers.slice(0,-1).at(-1);
    return owner===undefined || owner===(relation?.alias?.aliasname ?? relation?.relname);
}

function getWrite(parent:QueryNode):SqlWrite|undefined{
    const event = WRITE_EVENTS[parent.kind];
    if (event === undefined) return undefined;
    const fields = parent.fields as SqlNodeFields['UpdateStmt'] & SqlNodeFields['InsertStmt'];
    const targets = listNodeFields(fields.targetList ?? fields.cols, 'ResTarget');
    const columns:string[]=[],unchanged:string[]=[];
    for(const target of targets){
        if(target.name===undefined)continue;
        columns.push(target.name);
        if(keepsColumn(target,fields.relation))unchanged.push(target.name);
    }
    const predicate = findValueAt(fields.whereClause,['A_Const','boolval']);
    return {event, columns, unchanged, empty:isTable(predicate)&&predicate['boolval']!==true};
}

function isDefinition(kind:string,parent:string):boolean{
    if(kind==='relation') return parent==='CreateStmt';
    if(kind==='sequence') return parent==='CreateSeqStmt';
    return parent==='IntoClause'||parent==='into'||parent==='GrantStmt';
}

function getRelationUse(node:QueryNode, parent:QueryNode,scope:RelationScope):SqlUse|undefined {
    const relation:SqlNodeFields['RangeVar']=node.fields;
    const {location,relname,schemaname}=relation;
    if(location===undefined||relname===undefined)return undefined;
    if(isDefinition(node.kind,parent.kind))return undefined;
    const write = getWrite(parent);
    if(write===undefined && schemaname===undefined && scope.tables.has(relname))return undefined;
    return {kind:'relation',relation,location,scope,write};
}

function getParameterField({arg,indirection}:SqlNodeFields['A_Indirection'],scope:RelationScope):SqlUse|undefined{
    if(arg===undefined || !('ParamRef' in arg))return undefined;
    const {location,number}=arg.ParamRef;
    const names = listNodeFields(indirection,'String').map(({sval=''})=>sval);
    if(location===undefined||names.length===0)return undefined;
    return {kind:'field',location,names:[`$${String(number)}`,...names],scope};
}

function getColumnUse({fields,location}:SqlNodeFields['ColumnRef'],scope:RelationScope):SqlUse|undefined{
    if(location===undefined || findValueAt(fields,[1,'A_Star'])!==undefined)return undefined;
    const names = listNodeFields(fields,'String').map(({sval=''})=>sval);
    return {kind:'field',location,names,scope};
}

function getSqlUse(node:QueryNode,scope:RelationScope,parent:QueryNode):SqlUse|undefined{
    const {kind,fields}=node;
    if(kind==='A_Indirection')return getParameterField(fields,scope);
    const location=fields['location'];
    if(typeof location!=='number'||location<0)return undefined;
    if(RELATION_NODES.has(kind))return getRelationUse(node,parent,scope);
    if(TYPE_NODES.has(kind))return {kind:'type',location,type:fields,scope};
    if(kind==='ColumnRef') return getColumnUse(fields,scope);
    if(kind==='A_Expr')return {kind:'expression',location,expression:fields,scope};
    const call=CALL_NODES[kind];
    if(call===undefined)return undefined;
    return {kind:call,location,call:fields,scope};
}

// A relation in a target list is still a write when its name is followed by a column list.
export function listSqlUses(statement:SqlStatement):SqlUse[]{
    const uses:SqlUse[]=[];
    walkQueryScopes({[statement.kind]:statement.fields},(node,scope,parent)=>{
        if (parent===undefined)return;
        const use=getSqlUse(node,scope,parent);
        if(use!==undefined)uses.push(use);
    });
    return uses.toSorted((left,right)=>left.location-right.location);
}

// Only declarations and syntax can disambiguate a name without a database.
export function listSqlReferences(body: unknown, parameters: ReadonlySet<string>): Map<number, SqlReference> {
    const references = new Map<number, SqlReference>();
    walkQueryScopes(body, ({ kind, fields }, scope) => {
        const location = fields['location'];
        if (kind === 'ColumnRef' && typeof location === 'number') {
            const role = classifyColumn(fields, parameters, scope.visible);
            if (role !== undefined) references.set(location, role);
        } else markSyntax(kind, fields, references);
    });
    return references;
}
