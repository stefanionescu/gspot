import { test, expect } from 'bun:test';
import { quoteArgument } from '#cli/system/text/messages.ts';
import { blankText, getLineIndent } from '#cli/system/text/positions.ts';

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

test('blanking a range keeps line breaks, UTF-16 offsets and the text on either side', () => {
    const text = 'a😀\r\n\téb';
    expect(blankText(text)).toBe('   \r\n   ');
    expect(blankText(text, [{ start: 1, end: 6 }])).toBe('a  \r\n éb');
    expect(blankText(text, [])).toBe(text);
});

test('the indent ends at the first word on the current line or at the supplied offset', () => {
    const text = '  first\r\n\t  second word';
    expect(getLineIndent(text)).toBe('\t  ');
    expect(getLineIndent(text, 10)).toBe('\t');
    expect(getLineIndent(text, 5)).toBe('  ');
    expect(getLineIndent(text, 0)).toBe('');
});
