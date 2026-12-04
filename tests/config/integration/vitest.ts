import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';

// vitest projects
export const COVERAGE_ZERO_LIMITS = `[coverage]
min_line_percent = { value = 0, reason = "This test checks execution without coverage collection." }
min_branch_percent = { value = 0, reason = "This test checks execution without coverage collection." }
min_function_percent = { value = 0, reason = "This test checks execution without coverage collection." }
min_statement_percent = { value = 0, reason = "This test checks execution without coverage collection." }
`;
const VITEST_SOURCE = `// Arithmetic the test tests call.

/**
Adds positive values.
@param values the values to total
@returns the positive total
*/
export function positiveTotal(values: number[]): number {
    let total = 0;
    for (const value of values) {
        if (value > 0) total += value;
    }
    return total;
}
`;
export const UNTESTED_SOURCE = `${VITEST_SOURCE}
/**
Triples a number.
@param value the number.
@returns three times the number.
*/
export function triple(value: number): number {
    return value * 3;
}
`;
export const VITEST_CONFIG_FILES = {
    '.gitignore': 'node_modules\ncoverage\n',
    'vitest.config.mjs': "export default { test: { include: ['src/*.test.ts'] } };\n",
    'package.json': `${JSON.stringify({
        name: 'example',
        version: '1.0.0',
        private: true,
        type: 'module',
        devDependencies: { vitest: SANDBOX_PACKAGES.vitest },
    })}\n`,
};
const VITEST_MATH_TEST = `import { test, expect } from 'vitest';
import { positiveTotal } from './public.js';

test('adds only positive values', () => {
    expect(positiveTotal([2, 3])).toBe(5);
    expect(positiveTotal([-2, 3])).toBe(3);
    expect(positiveTotal([])).toBe(0);
});
`;
export const VITEST_PROJECT_FILES = {
    ...VITEST_CONFIG_FILES,
    'src/public.ts': VITEST_SOURCE,
    'src/math.test.ts': VITEST_MATH_TEST,
};

// vitest template
export const REMINDER_TEMPLATE_EDIT = '<p>Your note</p>\n';
export const REMINDER_TEMPLATE_FILES = {
    'src/template.html': '<p>Your reminder</p>\n',
    'src/template.test.ts': `import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';

test('the template names the reminder', () => {
    expect(readFileSync(new URL('template.html', import.meta.url), 'utf8')).toContain('reminder');
});
`,
};
