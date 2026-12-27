import { ruleTester } from '#tests/setup/eslint/rule-tester.ts';
import { noTrivialFunctions } from '#eslint-plugin/rules/functions/no-trivial-functions.ts';

ruleTester.run('no-trivial-functions', noTrivialFunctions, {
    valid: [
        'class A { constructor(public value: number) {} }',
        'function parse(value: string): number;\nfunction parse(value: number): number;\nfunction parse(value: unknown) { return Number(value); }',
        'class Parser { parse(value: string): number;\nparse(value: unknown) { return Number(value); } }',
        'class Reader implements Source { read() { return fetchData(); } } interface Source { read(): string; }',
        'class Child extends Parent { override initialize() { super.initialize(); } }',
        'function eligible(n) { return n > 0 && n < 10; } check(eligible(1)); check(eligible(5));',
        { filename: '/project/src/pages/status.ts', code: 'export const GET = () => new Response("OK");' },
        'items.map((item) => item.value);',
        'items.map(((item) => item.value) as (item: Item) => unknown);',
        'handlers.onValue = (value) => write(value);',
        'const options = { format(value) { return String(value); } };',
        'function three() { first(); second(); third(); }',
        'function process(items) { return items.map((item) => { inspect(item); validate(item); return item; }); }',
    ],
    invalid: [
        ...[
            'class Reader implements Source { private forward() { return work(); } }',
            'function eligible(n) { return n > 0 && n < 10; } check(eligible(1));',
            'export function GET() { return new Response("OK"); }',
            'export function local() { return 1; }',
            'function format(count) { return String(count); } write(format(1)); write(format(2));',
            'class A { @decorate method() { return 1; } }',
            'class Panel { onClick = () => this.open(); }',
            'const make = () => () => release();',
            'let format;\nformat = (count) => String(count);',
            'export default () => 1;',
        ].map((code) => ({ code, errors: [{ messageId: 'trivial' as const }] })),
        {
            code: 'export function Greeting({ name }: { name: string }) { return <p>{name}</p>; }',
            filename: 'greeting.tsx',
            errors: [{ messageId: 'trivial', data: { name: "function 'Greeting'", statements: '1 statement' } }],
        },
        {
            code: 'const handler = ready ? () => first() : () => second();',
            errors: [
                { messageId: 'trivial', column: 25 },
                { messageId: 'trivial', column: 41 },
            ],
        },
        {
            code: 'function count(n) { const count = value => value; return count(n); }',
            errors: [
                {
                    messageId: 'trivial',
                    data: { name: "arrow function 'count'", statements: '1 statement' },
                    line: 1,
                    column: 35,
                },
            ],
        },
        {
            code: 'function empty() {}',
            errors: [{ messageId: 'trivial', data: { name: "function 'empty'", statements: '0 statements' } }],
        },
        {
            code: 'function three() { first(); second(); third(); }',
            options: [{ trivialFunctionStatements: 3 }],
            errors: [{ messageId: 'trivial', data: { name: "function 'three'", statements: '3 statements' } }],
        },
    ],
});
