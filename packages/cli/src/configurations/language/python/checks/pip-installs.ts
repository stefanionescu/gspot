import { CheckStop } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { REQUIREMENTS_FILE } from '#cli/config/repository/projects.ts';
import type { CheckCode, CheckFinding, PlannedCheck } from '#cli/types/engine.ts';

import {
    PIP_INSTALL,
    PYTHON_RULES,
    NO_LOCKFILE_NOTE,
    INSTALL_FILE_TAGS,
    PIP_INSTALL_MESSAGE,
    REQUIREMENTS_FOLDER_FILE,
    PIP_INSTALL_EXPLANATIONS,
    REQUIREMENTS_FILE_MESSAGE,
} from '#cli/config/configurations/python.ts';

function checkPipInstalls(session: Session, planned: PlannedCheck): CheckFinding[] {
    if (
        (planned.check.files?.filenames ?? []).every((file) =>
            planned.files.every(
                ({ path }) => path !== (planned.scope.path === '' ? file : `${planned.scope.path}/${file}`),
            ),
        )
    )
        throw new CheckStop('skipped', NO_LOCKFILE_NOTE);
    const files = planned.files.filter((file) => file.kind === 'source');
    const requirements = files
        .filter((file) => REQUIREMENTS_FILE.test(file.path) || REQUIREMENTS_FOLDER_FILE.test(file.path))
        .map((file) => ({
            file: file.path,
            line: 1,
            rule: PYTHON_RULES.requirementsFile,
            message: REQUIREMENTS_FILE_MESSAGE,
        }));
    const installs = files
        .filter((file) => INSTALL_FILE_TAGS.some((tag) => file.tags.includes(tag)))
        .flatMap((file) =>
            readTrackedText(session.cache, file.path)
                .split('\n')
                .flatMap((text, index) =>
                    PIP_INSTALL.test(text) && !text.trimStart().startsWith('#') ? [index + 1] : [],
                )
                .map((line) => ({
                    file: file.path,
                    line,
                    rule: PYTHON_RULES.pipInstall,
                    message: PIP_INSTALL_MESSAGE,
                })),
        );
    return [...requirements, ...installs];
}

export const PYTHON_PIP_INSTALLS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'python/pip-installs': { check: checkPipInstalls, explanations: PIP_INSTALL_EXPLANATIONS },
};
