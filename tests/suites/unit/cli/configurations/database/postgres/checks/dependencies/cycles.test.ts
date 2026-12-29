import { test, expect } from 'bun:test';
import { compareText } from '#cli/system/text/order.ts';
import { runMigrationCheck } from '#tests/setup/cli/checks.ts';
import { DEPENDENCY_SQL } from '#tests/config/configurations/database/postgres/dependencies.ts';

import {
    REFRESH,
    RECURSION,
    CALL_CYCLE,
    CYCLE_PATHS,
    NESTED_WRITE,
    DELETE_ACTION,
    COLUMN_TRIGGER,
    DEFERRED_WRITE,
    FOREIGN_WRITES,
    PRICE_ROUTINES,
    DEFERRED_TRIGGER,
} from '#tests/config/configurations/database/postgres/triggers.ts';

test('a late call remains visible when its target closes a routine cycle', async () => {
    const findings = await runMigrationCheck(CALL_CYCLE);
    expect(findings.map((finding) => finding.rule ?? '').toSorted(compareText)).toStrictEqual([
        'dependency-cycle',
        'late-object',
    ]);
    const cycle = findings.find((finding) => finding.rule === 'dependency-cycle')!;
    expect(cycle.message).toContain('public.first_call() → public.second_call() → public.first_call()');
    expect(cycle.message).toContain(`${DEPENDENCY_SQL}:1:`);
    expect(cycle.message).toContain(`${DEPENDENCY_SQL}:2:`);
});

test('replacement or drop can end a lifetime before the return, but rollback keeps earlier findings', async () => {
    const [first, second] = CALL_CYCLE.split('\n', 2) as [string, string];
    const replacement = 'CREATE OR REPLACE FUNCTION first_call() RETURNS int LANGUAGE sql RETURN 1;';
    expect(await runMigrationCheck(`${first} ${replacement} ${second}`)).toMatchObject([{ rule: 'late-object' }]);
    const dropped = await runMigrationCheck(`${first} DROP FUNCTION first_call(); ${second}`);
    expect(dropped).toMatchObject([{ rule: 'late-object' }, { rule: 'missing-object' }]);
    const rolledBack = await runMigrationCheck(`SAVEPOINT s; ${CALL_CYCLE} ROLLBACK TO s; ${replacement}`);
    expect(rolledBack.map((finding) => finding.rule ?? '').toSorted(compareText)).toStrictEqual([
        'dependency-cycle',
        'late-object',
    ]);
});

test('the shortest proven path wins over a conditional shortcut and a later tie', async () => {
    const findings = await runMigrationCheck(CYCLE_PATHS);
    const cycles = findings.filter((finding) => finding.rule === 'dependency-cycle');
    expect(cycles).toHaveLength(1);
    expect(cycles[0]!.message).toContain('public.a() → public.c() → public.e() → public.a()');
    expect(cycles[0]!.message).not.toContain('public.b()');
});

test('an acyclic chain can share its tail, and a short return at the end has its own witness', async () => {
    const chain = Array.from({ length: 180 }, (_, index) => {
        const target = index === 0 ? '1' : `f${String(index - 1)}()`;
        return `CREATE FUNCTION f${String(index)}() RETURNS int LANGUAGE sql RETURN ${target};`;
    });
    chain.push('CREATE FUNCTION other() RETURNS int LANGUAGE sql RETURN f179()+f1();');
    expect(await runMigrationCheck(chain.join('\n'))).toStrictEqual([]);
    chain.push('CREATE OR REPLACE FUNCTION f0() RETURNS int LANGUAGE sql RETURN other();');
    const findings = await runMigrationCheck(chain.join('\n'));
    expect(findings).toMatchObject([{ rule: 'dependency-cycle' }]);
    expect(findings[0]!.message).toContain('public.f0() → public.other() → public.f1() → public.f0()');
});

test.each([
    { sql: RECURSION, expected: ['increasing argument', 'final decrement', 'stopping branch'] },
    {
        sql: RECURSION.replace('offer+1', 'offer'),
        expected: ['position advances', 'final decrement', 'stopping branch'],
    },
    {
        sql: RECURSION.replace('copies-1', 'copies'),
        expected: ['increasing argument', 'decreasing bound', 'stopping branch'],
    },
    {
        sql: RECURSION.replace('RETURN copies;', 'PERFORM copies;'),
        expected: ['increasing argument', 'final decrement', 'stopping case'],
    },
])('direct recursion asks for evidence of each bound in $sql', async ({ sql, expected }) => {
    const findings = await runMigrationCheck(sql);
    expect(findings).toMatchObject([{ rule: 'needs-evidence', line: 4 }]);
    for (const detail of expected) expect(findings[0]!.message).toContain(detail);
});

test('UPDATE OF tests assignments, but WHEN can exclude unchanged values', async () => {
    expect(await runMigrationCheck(COLUMN_TRIGGER)).toMatchObject([{ rule: 'dependency-cycle' }]);
    expect(await runMigrationCheck(COLUMN_TRIGGER.replace('price=price', 'quantity=quantity'))).toStrictEqual([]);
    for (const guard of ['false', 'old.price IS DISTINCT FROM new.price']) {
        expect(
            await runMigrationCheck(COLUMN_TRIGGER.replace('ROW EXECUTE', () => `ROW WHEN (${guard}) EXECUTE`)),
        ).toStrictEqual([]);
    }
    const guarded = COLUMN_TRIGGER.replace('ROW EXECUTE', 'ROW WHEN (new.price>0) EXECUTE');
    expect(await runMigrationCheck(guarded)).toMatchObject([{ rule: 'needs-evidence' }]);
});

test('a cascading update can fire the child trigger, while a restrictive key and a self reference cannot write alone', async () => {
    const findings = await runMigrationCheck(FOREIGN_WRITES);
    expect(findings).toMatchObject([{ rule: 'dependency-cycle', line: 5 }]);
    expect(findings[0]!.message).toContain(`${DEPENDENCY_SQL}:2:`);
    expect(await runMigrationCheck(FOREIGN_WRITES.replace('CASCADE', 'RESTRICT'))).toStrictEqual([]);
    expect(await runMigrationCheck(FOREIGN_WRITES.replace('id=id+1', 'id=id'))).toStrictEqual([]);
    expect(
        await runMigrationCheck(
            'CREATE TABLE folders(id int PRIMARY KEY,parent int REFERENCES folders(id) ON DELETE CASCADE);',
        ),
    ).toStrictEqual([]);
});

test('deferred events run at the first applicable boundary and leave the queue on rollback', async () => {
    for (const change of ['', `SAVEPOINT s; ${DEFERRED_WRITE} ROLLBACK TO s;`, `${DEFERRED_WRITE} ROLLBACK;`]) {
        expect(await runMigrationCheck(`${DEFERRED_TRIGGER}\n${change}`)).toStrictEqual([]);
    }
    for (const end of [
        'COMMIT;',
        'SET CONSTRAINTS later IMMEDIATE; ROLLBACK;',
        'SET CONSTRAINTS ALL IMMEDIATE; ROLLBACK;',
    ]) {
        expect(await runMigrationCheck(`${DEFERRED_TRIGGER}\n${DEFERRED_WRITE}\n${end}`)).toMatchObject([
            { rule: 'dependency-cycle', line: 4 },
        ]);
    }
});

test('a delete follows a renamed foreign key and its selected columns until the constraint drops', async () => {
    const write = 'DELETE FROM sellers;';
    const findings = await runMigrationCheck(`${DELETE_ACTION}\n${write}`);
    expect(findings).toMatchObject([{ rule: 'invalid-field', line: 6, column: 17 }]);
    expect(findings[0]!.message).toContain('public.items.sku');
    expect(
        await runMigrationCheck(`${DELETE_ACTION}\nALTER TABLE items DROP CONSTRAINT current_owner; ${write}`),
    ).toStrictEqual([]);
});

test('a call through a second routine queues the deferred update only when executed', async () => {
    expect(await runMigrationCheck(PRICE_ROUTINES)).toStrictEqual([]);
    const call = 'SELECT refresh_price();';
    const findings = await runMigrationCheck(`${PRICE_ROUTINES}\n${call}`);
    expect(findings).toMatchObject([{ rule: 'dependency-cycle', line: 4, column: 12 }]);
    expect(findings[0]!.message).toContain('trigger later on public.prices for UPDATE');
    expect(await runMigrationCheck(`${PRICE_ROUTINES}\nSAVEPOINT s; ${call} ROLLBACK TO s;`)).toStrictEqual([]);
});

test('a write from one deferred trigger waits for the second trigger to fire', async () => {
    const partial = `${NESTED_WRITE}\nSET CONSTRAINTS later IMMEDIATE;`;
    expect(await runMigrationCheck(`${partial} ROLLBACK;`)).toStrictEqual([]);
    for (const end of ['COMMIT;', 'SET CONSTRAINTS ALL IMMEDIATE; ROLLBACK;']) {
        const findings = await runMigrationCheck(`${NESTED_WRITE}\n${end}`);
        expect(findings).toMatchObject([{ rule: 'invalid-field', line: 4, column: 17 }]);
        expect(findings[0]!.message).toContain('public.stock.sku');
    }
});

test('a refresh can fire again without selecting any changed IDs', async () => {
    expect(await runMigrationCheck(REFRESH)).toStrictEqual([]);
    const repeat = REFRESH.replace("IF ids <> '{}'", 'IF true');
    const findings = await runMigrationCheck(repeat);
    expect(findings).toMatchObject([{ rule: 'dependency-cycle' }]);
    expect(findings[0]!.message).toContain('trigger changes');
    const uncertain = REFRESH.replace('SET price=1', 'SET low=1');
    expect(await runMigrationCheck(uncertain)).toMatchObject([{ rule: 'needs-evidence' }]);
});
