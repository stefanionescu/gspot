import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { getTool } from '#cli/manifests/tools.ts';
import { test, expect, describe } from 'bun:test';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { listFindingRows } from '#tests/setup/cli/commands.ts';
import { host, findMissingBuild } from '#cli/tools/host-builds.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { COMMAND_PLAYBOOK } from '#tests/config/setup/configurations.ts';
import { ANSIBLE_CONFIG, ANSIBLE_SANDBOX, ANSIBLE_PLAYBOOK } from '#tests/config/integration/infrastructure.ts';

const hasAnsibleLintBuild =
    findMissingBuild(getTool(readConfigurations().values(), 'ansible-lint'), host) === undefined;

const ANSIBLE_LINT_CHECK = ['check', '--only', 'ansible/ansible-lint', '--json'] as const;

const SHORT_ACTION_PLAYBOOK = ANSIBLE_PLAYBOOK.replace('ansible.builtin.systemd:', 'systemd:');

describe.skipIf(!hasAnsibleLintBuild)('ansible-lint', () => {
    const installedSandbox = createSharedSandbox(ANSIBLE_SANDBOX);

    test('reports command-instead-of-module in the root and in a scope without ansible.cfg, and passes after the fix', async () => {
        const { root, run } = installedSandbox();
        const sourceFiles = {
            'gspot.toml': buildSandboxSettings(['ansible'], {
                level: 'all',
                scopes: [{ path: 'app', configurations: ['ansible'] }],
            }),
            'requirements.yml': 'collections: []\n',
            'site.yml': COMMAND_PLAYBOOK,
            'app/requirements.yml': 'collections: []\n',
            'app/site.yml': COMMAND_PLAYBOOK,
        };
        await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
            files: sourceFiles,
            removed: Object.keys(ANSIBLE_SANDBOX.files),
        });

        const failedOutput = await run(root, ANSIBLE_LINT_CHECK);
        const failed = runReportSchema.parse(JSON.parse(failedOutput.stdout));
        expect(failed.exitCode, JSON.stringify(failed)).toBe(1);
        expect(failed.checks.map(({ scope }) => scope)).toStrictEqual(['', 'app']);
        expect(listFindingRows(failed)).toStrictEqual([
            { file: 'site.yml', line: 5, rule: 'command-instead-of-module' },
            { file: 'app/site.yml', line: 5, rule: 'command-instead-of-module' },
        ]);
        await writeFile(join(root, 'site.yml'), ANSIBLE_PLAYBOOK);
        await writeFile(join(root, 'app/site.yml'), ANSIBLE_PLAYBOOK);
        const correctedOutput = await run(root, ANSIBLE_LINT_CHECK);
        const corrected = runReportSchema.parse(JSON.parse(correctedOutput.stdout));
        expect(corrected.exitCode, JSON.stringify(corrected)).toBe(0);
    });

    test('uses the profile of level all next to the root and scope ansible.cfg files', async () => {
        const { root, run } = installedSandbox();
        await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
            files: {
                'gspot.toml': buildSandboxSettings(['ansible'], {
                    level: 'all',
                    scopes: [{ path: 'app', configurations: ['ansible'] }],
                }),
                'deploy/ansible.cfg': ANSIBLE_CONFIG,
                'deploy/site.yml': SHORT_ACTION_PLAYBOOK,
                'app/deploy/ansible.cfg': ANSIBLE_CONFIG,
                'app/deploy/site.yml': SHORT_ACTION_PLAYBOOK,
            },
        });

        const checkedOutput = await run(root, ANSIBLE_LINT_CHECK);
        const checked = runReportSchema.parse(JSON.parse(checkedOutput.stdout));
        expect(checked.exitCode, JSON.stringify(checked)).toBe(1);
        expect(listFindingRows(checked)).toStrictEqual([
            { file: 'deploy/site.yml', line: 6, rule: 'fqcn[action-core]' },
            { file: 'app/deploy/site.yml', line: 6, rule: 'fqcn[action-core]' },
        ]);
        await writeFile(join(root, 'deploy/site.yml'), ANSIBLE_PLAYBOOK);
        await writeFile(join(root, 'app/deploy/site.yml'), ANSIBLE_PLAYBOOK);
        const fixedOutput = await run(root, ANSIBLE_LINT_CHECK);
        const fixed = runReportSchema.parse(JSON.parse(fixedOutput.stdout));
        expect(fixed.exitCode, JSON.stringify(fixed)).toBe(0);
    });
});
