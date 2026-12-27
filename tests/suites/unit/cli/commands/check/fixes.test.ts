import { test, expect } from 'bun:test';
import { stripVTControlCharacters } from 'node:util';
import { FIXER_FAILURE } from '#tests/config/commands/check.ts';
import { captureTerminal } from '#tests/setup/system/terminal.ts';
import { formatFixes, printFailedFixers } from '#cli/commands/check/fixes.ts';

test('the fix report names the conflicted and the broken files', () => {
    expect(formatFixes({ results: [], changed: [], broken: ['broken.ts'], conflicted: ['merge.ts'] })).toStrictEqual([
        'gspot kept broken.ts unchanged because the fix would introduce a syntax error.',
        'The fixers skipped merge.ts, because it holds merge-conflict markers.',
    ]);
});

test.each([
    { name: 'concise', verbose: false, detail: '' },
    {
        name: 'verbose',
        verbose: true,
        detail: `
  the formatter loaded a fallback
  TypeError [ERR_BAD_CONFIG]: Invalid option.
  at readConfig`,
    },
])('the $name fixer warning selects the tool error after a warning', ({ verbose, detail }) => {
    using output = captureTerminal();
    printFailedFixers(
        {
            results: [
                { check: 'example/correct', status: 'unchanged', changed: [] },
                { check: 'example/broken', status: 'failed', changed: [], note: FIXER_FAILURE },
            ],
            broken: [],
            conflicted: [],
            changed: [],
        },
        { verbose },
    );
    expect(output.stdout).toStrictEqual([]);
    expect(stripVTControlCharacters(output.stderr.join(''))).toBe(
        `[warn] The example/broken fixer failed: Invalid option.${detail}\n`,
    );
});
