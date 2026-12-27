import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { getShippedCheck } from '#tests/setup/cli/manifests.ts';
import { OUTPUT_FORMATS, buildToolOutput, normalizeToolFindings } from '#cli/engine/outputs/formats.ts';

test('grouped duplicate exports retain every symbol position and namespace', async () => {
    const check = getShippedCheck('javascript/knip');
    await using sandbox = await testdir();
    const stdout =
        '{"issues":[{"file":"src/a.ts","duplicates":[[{"name":"a","namespace":"ns","line":2,"col":3},{"name":"b","namespace":"ns","line":4,"col":5}]]}]}';
    const folders = { root: sandbox.path, cwd: sandbox.path };
    const toolOutput = buildToolOutput(check, stdout, '', folders);
    const findings = normalizeToolFindings(check, OUTPUT_FORMATS[check.output.format].parse(toolOutput), folders);
    expect(findings.map(({ message, line, column }) => ({ message, line, column }))).toStrictEqual([
        { message: 'Duplicate export: a, b (ns)', line: 2, column: 3 },
        { message: 'Duplicate export: a, b (ns)', line: 4, column: 5 },
    ]);
});
