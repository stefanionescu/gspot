import { CLI_REFERENCE } from '@gspothq/cli/reference';
import { GITHUB_BASE_LABELS, GITLAB_BASE_LABELS } from '#docs/config/reference.ts';

const { bases } = CLI_REFERENCE.ci;

/**
List the base of each GitHub and GitLab event as a workflow writes it.
*/
export function listCiBaseRows(): Array<{ label: string; base: string }> {
    return [
        ...GITHUB_BASE_LABELS.map(([event, label]) => ({ label, base: `\${{ ${bases.github[event]} }}` })),
        ...GITLAB_BASE_LABELS.map(([event, label]) => ({ label, base: `$${bases.gitlab[event]}` })),
    ];
}
