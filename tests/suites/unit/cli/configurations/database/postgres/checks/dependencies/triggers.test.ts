import { test, expect } from 'bun:test';
import { runMigrationCheck } from '#tests/setup/cli/checks.ts';
import { DEPENDENCY_SQL } from '#tests/config/configurations/database/postgres/dependencies.ts';

import {
    GUARD_FIELDS,
    MEDIA_FIELDS,
    SKU_FUNCTION,
    STOCK_TRIGGER,
    FIELD_TRIGGERS,
    TRANSITION_FIELD,
    CONDITIONAL_FIELDS,
} from '#tests/config/configurations/database/postgres/triggers.ts';

test('each attachment checks JSON and dynamic SQL against its own row', async () => {
    expect(await runMigrationCheck(FIELD_TRIGGERS)).toStrictEqual([]);
    const sql = FIELD_TRIGGERS.replace("'id'", "'branch_id'");
    const findings = await runMigrationCheck(sql);
    expect(findings).toMatchObject([
        {
            rule: 'invalid-field',
            file: DEPENDENCY_SQL,
            line: 11,
            column: sql.split('\n', 11)[10]!.indexOf('branch_id') + 1,
        },
    ]);
    expect(findings[0]!.message).toContain('shops_key');
    expect(findings[0]!.message).toContain('public.shops.branch_id');
});

test('checks literal keys on a known row but requests evidence for arbitrary JSON', async () => {
    const sql = FIELD_TRIGGERS.replace('doc ->> tg_argv[0]', "doc ->> 'missing', new.content ->> 'unverified'");
    const findings = await runMigrationCheck(sql);
    expect(findings.filter((finding) => finding.rule === 'invalid-field')).toHaveLength(2);
    expect(findings.filter((finding) => finding.rule === 'needs-evidence')).toHaveLength(2);
    expect(findings).toHaveLength(4);
});

test('an event or an earlier return rules out unavailable fields while a reachable read still fails', async () => {
    expect(await runMigrationCheck(CONDITIONAL_FIELDS)).toStrictEqual([]);
    const sql = CONDITIONAL_FIELDS.replace("tg_op = 'INSERT' OR", "tg_op = 'UPDATE' OR");
    const findings = await runMigrationCheck(sql);
    expect(findings).toMatchObject([{ line: 12, rule: 'invalid-field' }]);
    expect(findings[0]!.message).toContain('stock_key');
    expect(findings[0]!.message).toContain('OLD');
});

test('an event guard limits the available row images on each branch', async () => {
    expect(await runMigrationCheck(GUARD_FIELDS)).toStrictEqual([]);
    const findings = await runMigrationCheck(GUARD_FIELDS.replace('PERFORM new.id;', 'PERFORM old.id;'));
    expect(findings).toMatchObject([{ line: 5, rule: 'invalid-field' }]);
    expect(findings[0]!.message).toContain('INSERT');
    expect(findings[0]!.message).toContain('OLD');
    expect(
        await runMigrationCheck(
            GUARD_FIELDS.replace('INSERT OR DELETE OR UPDATE', 'INSERT').replace('EACH ROW', 'EACH STATEMENT'),
        ),
    ).toMatchObject([{ rule: 'invalid-field' }]);
});

test('resolves repeated media columns, template keys and a second relation at their arguments', async () => {
    expect(await runMigrationCheck(MEDIA_FIELDS)).toStrictEqual([]);
    for (const field of ['max_count', 'avatar', 'video', '{id}']) {
        const sql = MEDIA_FIELDS.replace(`'${field}'`, () => (field === '{id}' ? "'{missing}'" : "'missing'"));
        const findings = await runMigrationCheck(sql);
        expect(findings).toMatchObject([
            { rule: 'invalid-field', line: 12, column: sql.split('\n', 12)[11]!.indexOf('missing') + 1 },
        ]);
        expect(findings[0]!.message).toContain(
            field === 'max_count' ? 'public.config.missing' : 'public.files.missing',
        );
    }
});

test('a replacement reads the current row and a savepoint restores the previous trigger body', async () => {
    const replace = SKU_FUNCTION.replace('CREATE', 'CREATE OR REPLACE');
    const fixed = replace.replace('new.sku', 'new.code');
    const write = 'UPDATE stock SET price=price+1;';
    const rename = 'ALTER TABLE stock RENAME COLUMN sku TO code;';
    const add = 'ALTER TABLE stock ADD COLUMN code int;';
    for (const change of [rename, add]) {
        expect(await runMigrationCheck(`${STOCK_TRIGGER}\n${change}\n${fixed}\n${write}`)).toStrictEqual([]);
    }
    const reverted = `${STOCK_TRIGGER}\nSAVEPOINT s; ${rename}\n${fixed}\nROLLBACK TO s; ${write}`;
    expect(await runMigrationCheck(reverted)).toStrictEqual([]);
    const findings = await runMigrationCheck(`${STOCK_TRIGGER}\n${rename}\n${replace}`);
    expect(findings).toMatchObject([{ rule: 'invalid-field', line: 12, column: 17 }]);
    expect(findings[0]!.message).toContain('public.stock.sku');
});

test('a renamed trigger column follows assignments and its predicate while the body reads field names', async () => {
    const dropped = `${STOCK_TRIGGER}\nALTER TABLE stock DROP COLUMN sku;`;
    const renamed = `${dropped}\nSAVEPOINT s; ALTER TABLE stock RENAME COLUMN price TO cost;`;
    for (const assignment of ['cost=cost', 'quantity=quantity+1']) {
        expect(await runMigrationCheck(`${renamed} UPDATE stock SET ${assignment};`)).toStrictEqual([]);
    }
    for (const write of [
        'RELEASE s; UPDATE stock SET cost=cost+1;',
        'ROLLBACK TO s; UPDATE stock SET price=price+1;',
    ]) {
        const findings = await runMigrationCheck(`${renamed} ${write}`);
        expect(findings).toMatchObject([{ rule: 'invalid-field', file: DEPENDENCY_SQL, line: 4, column: 17 }]);
        expect(findings[0]!.message).toContain('public.stock.sku');
    }
});

test('a template key still names the original field after a rename', async () => {
    const sql = `${MEDIA_FIELDS}\nALTER TABLE files RENAME COLUMN id TO code; UPDATE files SET video=NULL;`;
    const findings = await runMigrationCheck(sql);
    expect(findings).toMatchObject([{ rule: 'invalid-field', line: 12, column: 62 }]);
    expect(findings[0]!.message).toContain('public.files.id');
});

test('a parent field belongs to the transition table named at that attachment', async () => {
    expect(await runMigrationCheck(TRANSITION_FIELD)).toStrictEqual([]);
    expect(await runMigrationCheck(TRANSITION_FIELD.replace("'parent_id'", "'bad'"))).toMatchObject([
        { line: 9, rule: 'invalid-field' },
    ]);
    const findings = await runMigrationCheck(TRANSITION_FIELD.replace('AS after_rows', 'AS renamed'));
    expect(findings).toMatchObject([{ line: 5, rule: 'missing-object' }]);
    expect(findings[0]!.message).toContain('after_rows');
});

test('recreating a trigger and table inside a savepoint cannot change the original binding', async () => {
    const sql = `${FIELD_TRIGGERS}
SAVEPOINT s;
DROP TRIGGER shops_key ON shops;
DROP TABLE shops;
CREATE TABLE shops(branch_id int);
CREATE TRIGGER shops_key BEFORE INSERT ON shops FOR EACH ROW EXECUTE FUNCTION check_key('id');
ROLLBACK TO s;
${FIELD_TRIGGERS.slice(FIELD_TRIGGERS.indexOf('CREATE FUNCTION'), FIELD_TRIGGERS.indexOf('CREATE TRIGGER')).replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION')}`;
    expect(await runMigrationCheck(sql)).toMatchObject([{ rule: 'invalid-field', line: 16 }]);
});
