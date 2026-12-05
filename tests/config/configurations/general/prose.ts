import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { EMPTY_VALE_INI, VALE_INSTALLED_FILES } from '#tests/config/setup/configurations.ts';

export const SCHEDULE_RELEASE_MARKDOWN = `# Schedule

Release on 03/04/2026.
`;
export const VALE_ALERT = {
    Line: 1,
    Span: [3, 5],
    Check: 'gspot.Example',
    Message: 'Use a concrete example.',
} as const;
export const VALE_SANDBOX_FILES = {
    ...VALE_INSTALLED_FILES,
    [GSPOT_PATHS.valeConfig]: EMPTY_VALE_INI,
    'example.md': '# Documentation\n',
};
