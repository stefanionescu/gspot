import type { RunOptions } from '#cli/types/engine.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { selectCheckCode } from '#cli/configurations/registry.ts';
import { buildProgramCommand } from '#tests/setup/system/programs.ts';

export function buildRunOptions(overrides: Partial<RunOptions>): RunOptions {
    return { selectCheckCode, generation: CHECK_GENERATION, ...overrides };
}

export function buildFixerSettings(paths: string[] = ['source.txt']): string {
    return `configurations = []
[[command_check]]
id = "sandbox/fixer"
command = ${JSON.stringify(buildProgramCommand('fakes/tool'))}
fix = ${JSON.stringify(buildProgramCommand('fakes/tool', '--exit', '3'))}
paths = ${JSON.stringify(paths)}
stage = "commit"
`;
}
