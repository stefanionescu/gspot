import { test, expect } from 'bun:test';
import { SHIPPED_RUN } from '#tests/setup/cli/checks.ts';
import { formatExplainCommand } from '#cli/engine/rules.ts';
import { getShippedCheck } from '#tests/setup/cli/manifests.ts';

test.each([
    ['bash/shellcheck', 'SC2086', 'gspot explain bash/shellcheck SC2086'],
    ['repository/encoding', 'path-encoding', 'gspot explain repository/encoding path-encoding'],
    ['repository/encoding', 'unlisted', 'gspot explain repository/encoding'],
    ['typescript/tsc', 'TS2322', 'gspot explain typescript/tsc'],
    ['javascript/eslint', 'import-lite/no-default-export', 'gspot explain javascript/eslint'],
] as const)(
    'the explain command of %s for %s names the rule only when the check has it listed',
    (checkId, rule, command) => {
        const check = getShippedCheck(checkId);
        expect(formatExplainCommand({ rule }, check, SHIPPED_RUN.selectCheckCode(check))).toBe(command);
    },
);
