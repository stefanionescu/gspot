import { join } from 'node:path';
import { listPackagePins } from '#cli/tools/pins.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { GRAMMAR_NAMES } from '#cli/config/parsers/code.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { NPM_TOOL_PROJECT } from '#cli/config/tools/installers.ts';
import { rootSettingSchemas } from '#cli/schemas/settings/file.ts';
import { downloadGrammar } from '#cli/tools/installers/grammars.ts';
import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';
import { BUN_LOCKFILE, PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import eslintPluginPackage from '#eslint-plugin-package' with { type: 'json' };

const pins = Object.entries(listPackagePins(readConfigurations().values().toArray()).npm).filter(
    ([name]) => name !== eslintPluginPackage.name,
);
const folder = join(import.meta.dir, '../../../node_modules/.test-tools');

mkdirSync(folder, { recursive: true });
writeFileSync(
    join(folder, PACKAGE_JSON),
    `${JSON.stringify({ ...NPM_TOOL_PROJECT, devDependencies: { ...Object.fromEntries(pins), ...SANDBOX_PACKAGES } }, null, JSON_INDENT)}\n`,
);
copyFileSync(join(import.meta.dir, 'test-tools.lock'), join(folder, BUN_LOCKFILE));

const session = { settings: { tool_timeout_seconds: rootSettingSchemas.tool_timeout_seconds.parse(undefined) } };
for (const grammar of GRAMMAR_NAMES) await downloadGrammar(grammar, session, GSPOT_INSTALL);
