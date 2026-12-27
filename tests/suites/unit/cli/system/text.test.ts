import { test, expect } from 'bun:test';
import { quoteArgument } from '#cli/system/text/messages.ts';

test.each([
    ['a/b.js', 'a/b.js'],
    ['@tool/cli@1.0', '@tool/cli@1.0'],
    ['', "''"],
    ["it's a test", `'it'"'"'s a test'`],
    ['$(pwd) $HOME *', "'$(pwd) $HOME *'"],
    ['line\nbreak', "'line\nbreak'"],
])('the shell receives %j as one literal argument', (text, quoted) => {
    expect(quoteArgument(text)).toBe(quoted);
});
