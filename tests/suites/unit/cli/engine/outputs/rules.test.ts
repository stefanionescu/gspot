import { test, expect } from 'bun:test';
import { getShippedCheck } from '#tests/setup/cli/manifests.ts';
import { selectCheckCode } from '#cli/configurations/registry.ts';
import { formatExplainCommand } from '#cli/engine/outputs/rules.ts';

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
        expect(formatExplainCommand({ rule }, check, selectCheckCode(check))).toBe(command);
    },
);
