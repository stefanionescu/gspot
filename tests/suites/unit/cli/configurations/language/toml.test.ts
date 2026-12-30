import { test, expect } from 'bun:test';
import { parse } from '@decimalturn/toml-patch';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';
import { TOML_FORMAT, TOML_INDENT_OVERRIDES } from '#tests/config/configurations/language/toml.ts';

test.each([...TOML_INDENT_OVERRIDES])('Taplo uses the indentation from $name', async ({ tables, indent }) => {
    const taplo: unknown = parse(
        await readGeneratedFile(
            buildSandboxSettings([], { tables: TOML_FORMAT + tables }),
            getManifestTarget('toml', 'taplo.toml'),
            {},
        ),
    );
    expect(taplo).toMatchObject({ formatting: { indent_string: indent } });
});
