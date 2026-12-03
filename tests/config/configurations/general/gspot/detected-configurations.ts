import { GENERATED_HEADER_TEXT } from '#cli/config/generation/builders.ts';

export const GENERATED_WORKFLOW_FILES = {
    '.github/workflows/gspot.yml': `# ${GENERATED_HEADER_TEXT}
name: gspot
on: push
`,
};
