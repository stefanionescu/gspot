import { test, expect } from 'bun:test';
import { parse } from '@decimalturn/toml-patch';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { TOML_INDENT_OVERRIDES } from '#tests/config/configurations/language/toml.ts';
import { getManifestTarget, buildGeneratedFile } from '#tests/setup/cli/generated-files.ts';

test.each([...TOML_INDENT_OVERRIDES])('taplo takes the indent of $name', async ({ tables, indent }) => {
    const taplo: unknown = parse(
        await buildGeneratedFile(buildSandboxSettings([], { tables }), getManifestTarget('toml', 'taplo.toml'), {}),
    );
    expect(taplo).toMatchObject({ formatting: { indent_string: indent } });
});
