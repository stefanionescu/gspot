import { join } from 'node:path';
import { GspotError } from '#cli/system/errors.ts';
import { stringify } from '@decimalturn/toml-patch';
import type { Level } from '#cli/types/settings.ts';
import { parseSettings } from '#cli/settings/parse.ts';
import { FAKE_TOOL } from '#tests/setup/system/programs.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';

// The check that stands in for `bash -n`: it reports each line of a shell script that holds `if then`, the text of the
// broken script samples, so a unit test checks shell syntax without starting Bash.
const BASH_SYNTAX_RECORD = {
    id: 'project/bash-syntax',
    command: [
        process.execPath,
        join(import.meta.dir, '../programs/checks/search.ts'),
        '--text',
        'if then',
        '--report',
        'line',
        '{file}',
    ],
    paths: ['**/*.sh'],
    stage: 'commit',
    output: { format: 'regex', pattern: String.raw`^.*:(?<line>\d+):(?<message>.*)$` },
};
export const BASH_SYNTAX_CHECK = stringify({ command_check: [BASH_SYNTAX_RECORD] });
export const BASH_SYNTAX_PUSH_CHECK = stringify({ command_check: [{ ...BASH_SYNTAX_RECORD, stage: 'push' }] });

export const REPORTING_CHECK = {
    command: [...FAKE_TOOL, '--line', '{file}', '--exit', '1'],
    stage: 'commit',
    output: { format: 'regex', pattern: '(?<message>.+)' },
};

export function buildSandboxSettings(
    configurations: readonly string[],
    options: {
        level?: Level;
        tables?: string;
        scopes?: ReadonlyArray<{ path: string; configurations?: readonly string[] }>;
        rules?: boolean;
        ignore?: { checks: readonly string[]; reason: string };
    } = {},
): string {
    const { level, tables = '', scopes, rules, ignore } = options;
    const offTables = (rules === true ? ['hooks'] : ['rule_files', 'hooks']).filter(
        (table) => !tables.includes(`[${table}]`),
    );
    const selection = stringify({
        ...(level !== undefined && { level }),
        configurations,
        ...(scopes !== undefined && { scope: scopes }),
    });
    const closing = stringify({
        ...(ignore !== undefined && { ignore: ignore.checks.map((check) => ({ check, reason: ignore.reason })) }),
        ...Object.fromEntries(offTables.map((table) => [table, { enabled: false }])),
    });
    return `${selection}${tables}\n${closing}`;
}

export function validateSettingsText(text: string, root?: string): string[] {
    using resources = new DisposableStack();
    try {
        parseSettings(text, root ?? resources.use(createTemporaryFolder()).path);
        return [];
    } catch (error) {
        if (error instanceof GspotError && error.code === 'settings') return error.message.split('\n').slice(0, -1);
        throw error;
    }
}
