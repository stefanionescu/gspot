import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { LEVELS } from '#cli/config/manifests.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { changeSandbox } from '#tests/setup/sandboxes/changes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { APP_SCOPE_SETTINGS } from '#tests/config/setup/sandboxes.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';

import {
    KEPT_DECLARATION_FILES,
    TYPESCRIPT_SCOPES_SANDBOX,
    STANDALONE_TYPESCRIPT_FILES,
    STANDALONE_TYPESCRIPT_FINDINGS,
} from '#tests/config/integration/typescript.ts';

const installedSandbox = createSharedSandbox(TYPESCRIPT_SCOPES_SANDBOX);

test.each([...LEVELS])(
    "typescript/tsc at level %s checks each scope alone and keeps the authored declarations, without gspot's own @types",
    async (level) => {
        const { root } = installedSandbox();
        await using _sourceChange = await changeSandbox(installedSandbox(), {
            files: {
                ...STANDALONE_TYPESCRIPT_FILES,
                '.gitignore': `${GSPOT_FOLDER}/\nnode_modules/\n`,
                'gspot.toml': buildSandboxSettings(['typescript'], {
                    level,
                    tables: APP_SCOPE_SETTINGS,
                }),
            },
        });
        const brokenOutput = await spawnCommand(
            [process.execPath, CLI_BIN, 'check', '--only', 'typescript/tsc', '--json'],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        const broken = { ...brokenOutput, report: runReportSchema.parse(JSON.parse(brokenOutput.stdout)) };
        expect(broken.code, broken.stdout + broken.stderr).toBe(1);
        expect(broken.report.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual([
            { scope: '', status: 'passed' },
            { scope: 'app', status: 'failed' },
        ]);
        expect(broken.report.checks.flatMap(({ findings }) => findings)).toStrictEqual(
            STANDALONE_TYPESCRIPT_FINDINGS[level].map((finding) => matchFields(finding)),
        );
        await writeFile(
            join(root, 'app/source.ts'),
            `export const value = 1;
export const project = acceptedNumber;
export function select(flag: boolean) { return flag ? 1 : 0; }
`,
        );
        const correctedOutput = await spawnCommand(
            [process.execPath, CLI_BIN, 'check', '--only', 'typescript/tsc', '--json'],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        const corrected = { ...correctedOutput, report: runReportSchema.parse(JSON.parse(correctedOutput.stdout)) };
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
        expect(corrected.report.checks).toStrictEqual([
            matchFields({ scope: '', status: 'passed', findings: [] }),
            matchFields({ scope: 'app', status: 'passed', findings: [] }),
        ]);
        for (const path of KEPT_DECLARATION_FILES)
            expect(await readFile(join(root, path), 'utf8')).toBe(STANDALONE_TYPESCRIPT_FILES[path]);
    },
);
