import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { outputSchema } from '#cli/schemas/manifests/checks.ts';
import { OUTPUT_FORMATS, buildToolOutput, normalizeToolFindings } from '#cli/engine/outputs/formats.ts';

test('a grouped finding for a file link that leaves the root reports nothing', () => {
    const output = outputSchema.parse({
        format: 'grouped',
        file_pattern: '^Errors in (?<file>.+)$',
        pattern: String.raw`^\[(?<rule>[A-Z0-9]+)\] (?<message>\S+ \| .*)$`,
    });
    const root = resolve('/repo');
    const stdout = [
        'Errors in docs/a.md',
        `[ERROR] ${pathToFileURL(join(root, 'docs/gone.md')).href} | Cannot find file`,
        `[ERROR] ${pathToFileURL(resolve('/v0.1.0/README.md')).href} | Cannot find file`,
    ].join('\n');
    const check = { runs: 'files' as const, id: 'docs/lychee', output };
    const folders = { root, cwd: root };
    const toolOutput = buildToolOutput(check, stdout, '', folders);
    const findings = normalizeToolFindings(check, OUTPUT_FORMATS[check.output.format].parse(toolOutput), folders);
    expect(findings.map(({ file }) => file)).toStrictEqual(['docs/a.md']);
});
