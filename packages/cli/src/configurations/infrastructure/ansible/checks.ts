import { join } from 'node:path';
import { CheckStop } from '#cli/system/errors.ts';
import { RAN_STATUSES } from '#cli/config/engine.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { isGspotPath } from '#cli/repository/files/ownership.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { listSourcePaths } from '#cli/repository/files/selection.ts';
import { isInFolder, isInInstalledFolder } from '#cli/system/paths.ts';
import { findProjectFolder } from '#cli/repository/detection/scopes.ts';
import { listNestedScopes, isOutsideChildScopes } from '#cli/repository/scopes.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { ANSIBLE_CONFIG_FILE, ANSIBLE_CONFIG_EXTENSION } from '#cli/config/configurations/infrastructure.ts';

/**
Lint one Ansible project in its folder. ansible-lint also reads the projects nested in that folder, so the findings
keep the files of this project, and a finding that names no file.
*/
async function lintProject(
    session: CheckSession,
    planned: PlannedCheck,
    folder: string,
    folders: string[],
): Promise<CheckFinding[]> {
    const children = listNestedScopes(folders, folder);
    const files = planned.files.filter(
        ({ path }) =>
            isInFolder(path, folder) &&
            isOutsideChildScopes(path, children) &&
            !(isGspotPath(path) || isInInstalledFolder(path)) &&
            !path.endsWith(ANSIBLE_CONFIG_EXTENSION),
    );
    if (files.length === 0) return [];
    const result = await runCommandCheck(session, planned, { files, cwd: join(session.root, folder) });
    if (!RAN_STATUSES.has(result.status))
        throw new CheckStop(result.status === 'missing' ? 'missing' : 'error', result.note ?? '');
    const paths = new Set(files.map(({ path }) => path));
    return result.findings.filter(({ file }) => file === '' || paths.has(file));
}

async function checkAnsibleLint(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const folders = listSourcePaths(planned.files, [ANSIBLE_CONFIG_FILE])
        .map((path) => findProjectFolder(path, ANSIBLE_CONFIG_FILE))
        .filter((folder) => folder !== undefined);
    const projects = folders.length > 0 ? folders : [planned.scope.path];
    const findings: CheckFinding[] = [];
    for (const folder of projects) findings.push(...(await lintProject(session, planned, folder, projects)));
    return findings;
}

export const ANSIBLE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'ansible/ansible-lint': { check: checkAnsibleLint },
};
