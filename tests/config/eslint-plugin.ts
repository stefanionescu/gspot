export const CLIENT_KEY_SOURCE = `'use client';
function readKey() {
    return process.env.SECRET_KEY;
}
export const key = readKey();
`;
export const SINGLE_CALL_SOURCE = `function work() {
    first();
}
work();
`;
export const TWO_CALLS_SOURCE = `function work() {
    first();
    second();
}
work();
`;
export const UNTYPED_VIEW_SOURCE = `'use client';
const key = process.env.SECRET_KEY;
import { expect } from 'vitest';
const names = ['a'];
if ('a' in names) run();
if (names.indexOf('a') > 0) run();
names.map(String);
function log(value: unknown) {}
[1, 2].map(log);
function read(raw: string) { if (raw) return '1'; return 1; }
function save(draft: boolean) { if (draft) store(); else publish(); }
read(undefined);
class Store { constructor() { load(); } }
try { list.sort(); } catch {}
'title'.match('v1.2');
type Options = { size: number } & {};
function Badge(props: { label: string }) { return <b>{props.label}</b>; }
const script = document.createElement('script');
script.src = 'https://cdn.example.com/lib@1.2.3/lib.js';
window.postMessage({ ready: true }, '*');
expect(names.length).toBe(1);
export const view = <div>{names.length && <b />}</div>;`;
