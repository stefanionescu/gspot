import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { executableLayout } from '#cli/system/processes/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getSandboxConfigPath } from '#tests/setup/cli/generated-files.ts';
import { getBuiltInCheck, planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables, buildPythonToolFiles } from '#tests/setup/cli/tools.ts';

test('each Ansible project lints its own files and not those of a nested project', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['ansible']),
        'infra/ansible.cfg': '[defaults]\n',
        'infra/site.yml': '',
        'infra/edge/ansible.cfg': '[defaults]\n',
        'infra/edge/site.yml': '',
    });
    using resources = new DisposableStack();
    const session = resources.use(await openSession(sandbox.path));
    resources.use(fakeToolExecutables(['ansible-lint']));
    await createFileTree(sandbox.path, {
        [join(
            GSPOT_PATHS.pythonEnvironment,
            executableLayout.environmentFolder,
            `ansible-lint${executableLayout.environmentSuffix}`,
        )]: 'stub',
        [getSandboxConfigPath(session, 'ansible-lint')]: '',
        ...buildPythonToolFiles('ansible-lint'),
    });
    const planned = planSandboxCheck(session, 'ansible/ansible-lint');
    resources.use(
        fakeCommands().mockImplementation(() =>
            Promise.resolve({
                code: 2,
                stdout: [
                    'site.yml:1: command-instead-of-module: Use an Ansible module.',
                    'edge/site.yml:1: command-instead-of-module: Use an Ansible module.',
                ].join('\n'),
                stderr: '',
                end: 'exited',
                duration: 1,
            }),
        ),
    );
    const findings = await getBuiltInCheck('ansible/ansible-lint')(session, planned);
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'infra/site.yml', rule: 'command-instead-of-module' },
        { file: 'infra/edge/site.yml', rule: 'command-instead-of-module' },
    ]);
});
