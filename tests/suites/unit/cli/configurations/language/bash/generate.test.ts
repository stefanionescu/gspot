import { test, expect } from 'bun:test';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';

test('shellcheckrc disables an ignored rule and enables nothing at basic', async () => {
    const text = await readGeneratedFile(
        buildSandboxSettings(['bash'], {
            tables: `[[ignore]]
check = "bash/shellcheck"
rule = "SC2086"
reason = "The words split on purpose."
`,
        }),
        getManifestTarget('bash', 'shellcheckrc'),
        {},
    );
    expect(text.split('\n').filter((line) => /^(?:disable|enable)=/u.test(line))).toStrictEqual([
        expect.stringMatching(/^disable=(?:.+,)?SC2086(?:,|$)/u) as string,
    ]);
});
