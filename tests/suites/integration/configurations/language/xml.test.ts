import { test } from 'bun:test';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';

const installedSandbox = createSharedSandbox({ configurations: ['xml'], files: {} });

test('xml/xmllint reports a malformed XML file and passes after the fix', async () => {
    const path = 'settings/feed.xml';
    await assertCheckSample(
        installedSandbox(),
        {
            check: 'xml/xmllint',
            files: { [path]: '<feed>&missing;</feed>\n' },
            expected: { file: path, line: 1 },
            corrected: { files: { [path]: '<feed>&amp;</feed>\n' } },
        },
        runCheckOnChanges,
    );
});
