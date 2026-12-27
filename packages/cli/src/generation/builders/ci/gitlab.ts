import { stringify } from 'yaml';
import { hash } from 'node:crypto';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import type { GeneratedFile } from '#cli/types/tools.ts';
import { YAML_FORMAT } from '#cli/config/parsers/formats.ts';
import { formatCommandLine } from '#cli/system/text/messages.ts';
import { formatHeader } from '#cli/generation/builders/header.ts';
import type { Pipeline, GitlabJob } from '#cli/types/generation.ts';
import { STRICT_MODE } from '#cli/config/configurations/bash/scripts.ts';
import { listCheckLines, buildGspotTools } from '#cli/generation/builders/ci/jobs.ts';

import {
    GITLAB_CACHE,
    GITLAB_RULES,
    CI_DIFF_LINES,
    GITLAB_WORKFLOW,
    GITLAB_BASE_LINE,
    GITLAB_VARIABLES,
    GITLAB_MISE_IMAGE,
    CI_TIMEOUT_MINUTES,
} from '#cli/config/generation/builders.ts';

/**
Write a GitLab job that installs the tools, runs the install lines, then runs the checks. The line that sets the base
joins the first check, which compares with the base.
*/
export function formatGitlabJob({ tools, install, checks, stage, cache }: GitlabJob): string {
    const [lint, ...tests] = checks;
    const miseInstall = formatCommandLine(['mise', 'install', ...tools]);
    const binPaths = formatCommandLine(['mise', 'bin-paths', ...tools]);
    const script = [
        STRICT_MODE,
        miseInstall,
        `PATH="$(${binPaths} | paste -sd : -):\${PATH}"`,
        'export PATH',
        ...install,
        [GITLAB_BASE_LINE, lint].join('\n'),
        ...tests,
    ];
    const job = {
        image: GITLAB_MISE_IMAGE,
        stage,
        timeout: `${String(CI_TIMEOUT_MINUTES)}m`,
        variables: GITLAB_VARIABLES,
        cache,
        rules: GITLAB_RULES,
        script,
    };
    return stringify({ gspot: job }, YAML_FORMAT);
}

export function buildGitlabWorkflow(pipeline: Pipeline): GeneratedFile {
    const tools = buildGspotTools(pipeline);
    const setup =
        pipeline.setupCommand === undefined ? pipeline.projectInstall : [formatCommandLine(pipeline.setupCommand)];
    const checks = listCheckLines(pipeline, tools).map(([, { command }]) => command);
    const install = [...setup, GSPOT_INSTALL, ...CI_DIFF_LINES.gitlab];
    const prefix = hash('sha256', JSON.stringify([GITLAB_MISE_IMAGE, ...tools]));
    const cache = { ...GITLAB_CACHE, key: { ...GITLAB_CACHE.key, prefix } };
    const content = formatGitlabJob({ tools, install, checks, stage: '.pre', cache });
    return { path: GITLAB_WORKFLOW, content: `${formatHeader(GITLAB_WORKFLOW)}${content}` };
}
