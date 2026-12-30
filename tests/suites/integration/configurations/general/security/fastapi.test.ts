import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { test, expect, describe } from 'bun:test';
import { readConfigurations } from '#cli/manifests/read.ts';
import { parseRunResult } from '#tests/setup/cli/commands.ts';
import { FASTAPI_PROJECT } from '#tests/config/setup/languages.ts';
import { getTool, findMissingBuild } from '#cli/manifests/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SEMGREP_SANDBOX } from '#tests/config/integration/general.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { getManifestTarget } from '#tests/setup/cli/generated-files.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';

import {
    FASTAPI_SOURCE,
    FASTAPI_SCOPE_SETTINGS,
    FASTAPI_CONFIGURATION_CASES,
} from '#tests/config/integration/security.ts';

const hasSemgrepBuild = findMissingBuild(getTool(readConfigurations().values(), 'semgrep')) === undefined;

describe.skipIf(!hasSemgrepBuild)('semgrep', () => {
    const installedSandbox = createSharedSandbox(SEMGREP_SANDBOX);
    test('the FastAPI rules report exception text, a CORS wildcard with credentials, and debug mode, and accept their fixes', async () => {
        const sourceFiles = {
            'gspot.toml': buildSandboxSettings(['fastapi', 'security']),
            'pyproject.toml': FASTAPI_PROJECT,
            'service.py': FASTAPI_SOURCE,
            'neighbor.py':
                'from fastapi import HTTPException\nraise HTTPException(status_code=404, detail="User not found")\n',
        };
        const unsafe = FASTAPI_CONFIGURATION_CASES.map(({ rule, source }): [string, string] => [`${rule}.py`, source]);
        const repaired = FASTAPI_CONFIGURATION_CASES.map(({ rule, fixed }): [string, string] => [`${rule}.py`, fixed]);
        const files = { ...sourceFiles, ...Object.fromEntries(unsafe) };
        const findings = [
            ...FASTAPI_CONFIGURATION_CASES.map(({ rule }) => ({
                file: `${rule}.py`,
                line: 1,
                rule: `gspot.fastapi.${rule}`,
            })),
            { file: 'service.py', line: 7, rule: 'gspot.fastapi.exception-text-in-response' },
        ];
        const sample = {
            files,
            check: 'security/semgrep',
            apply: true,
            expected: findings[0]!,
            findings,
            corrected: {
                files: {
                    ...files,
                    ...Object.fromEntries(repaired),
                    'service.py': FASTAPI_SOURCE.replace('detail=str(error)', 'detail="Unable to load user"'),
                },
            },
        };
        await assertCheckSample(installedSandbox(), sample, runCheckOnChanges);
    });

    test('a broken rule file is an error in the scopes that read it', async () => {
        const { root, run } = installedSandbox();
        const sourceFiles = {
            'gspot.toml': buildSandboxSettings(['python', 'security'], { tables: FASTAPI_SCOPE_SETTINGS }),
            'app/pyproject.toml': FASTAPI_PROJECT,
            'app/service.py': FASTAPI_SOURCE,
            'app/child/service.py': FASTAPI_SOURCE,
            'sibling/service.py': 'PORT = 8080\n',
        };
        await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
            files: sourceFiles,
        });
        await writeFile(join(root, getManifestTarget('fastapi', 'semgrep.yml')), 'rules: [');
        const invalid = await run(root, ['check', '--only', 'security/semgrep', '--json']);
        expect(invalid.code, invalid.stdout + invalid.stderr).toBe(2);
        const { checks } = parseRunResult(invalid).report;
        const errorScopes = checks.filter(({ status }) => status === 'error').map(({ scope }) => scope);
        expect(errorScopes).toStrictEqual(['app', 'app/child']);
    });
});
