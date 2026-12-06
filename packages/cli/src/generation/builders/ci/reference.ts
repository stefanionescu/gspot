import type { CiReference } from '#cli/types/generation.ts';
import type { SetupReference } from '#cli/types/repository.ts';
import { buildJobCommands } from '#cli/generation/builders/ci/jobs.ts';
import { formatGitlabJob } from '#cli/generation/builders/ci/gitlab.ts';
import { GSPOT_PATHS, MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import { buildGithubWorkflowExample } from '#cli/generation/builders/ci/github.ts';

import {
    GITLAB_CACHE,
    CI_DIFF_LINES,
    CI_BASE_VARIABLE,
    CI_TIMEOUT_MINUTES,
    GITHUB_EVENT_BASES,
    GITLAB_EVENT_BASES,
    CI_EXAMPLE_TEST_CHECKS,
} from '#cli/config/generation/builders.ts';

/**
Build what the CI page shows for each package manager: the steps of a pipeline of the user's own, and the GitHub
workflow and the GitLab job that run them. The steps end with the checks against the base, then the tests, each started
the way the package manager of the setup starts gspot.
*/
export function buildCiReference(setups: readonly SetupReference[]): CiReference {
    const pipelines = setups.map((setup) => {
        const commands = Object.values(buildJobCommands(CI_EXAMPLE_TEST_CHECKS, `${setup.start} check`));
        // The lines of the clone setup that install, without its last line, which runs gspot check without a base, then
        // the check that gspot install changed no file.
        const install = [...setup.clone.slice(0, -1), ...CI_DIFF_LINES.gitlab];
        const checks = commands.map(({ command }) => command);
        // GitLab keys a cache on two files at most, so the key holds the file in .gspot/ that pins the tools and the
        // file that pins gspot.
        const cache = {
            ...GITLAB_CACHE,
            key: { files: [GSPOT_PATHS.miseProject, setup.lockfile ?? MISE_CONFIG_FILE] },
        };
        const gitlab = formatGitlabJob({ tools: [], install, checks, cache });
        const github = buildGithubWorkflowExample(setup, commands);
        return { label: setup.label, steps: [...install, ...checks].join('\n'), github, gitlab };
    });
    return {
        baseVariable: CI_BASE_VARIABLE,
        timeoutMinutes: CI_TIMEOUT_MINUTES,
        bases: { github: GITHUB_EVENT_BASES, gitlab: GITLAB_EVENT_BASES },
        exampleTestChecks: CI_EXAMPLE_TEST_CHECKS,
        pipelines,
    };
}
