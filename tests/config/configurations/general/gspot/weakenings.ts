import { IMPORT_RULE_TABLE } from '#tests/config/setup/configurations.ts';
import { GENERATED_HEADER_TEXT } from '#cli/config/generation/builders.ts';

// configuration conflicts
export const ESLINT_SCRIPT_PACKAGE = `{
  "private": true,
  "scripts": { "lint": "eslint ." }
}
`;

// detected configurations
export const GENERATED_WORKFLOW_FILES = {
    '.github/workflows/gspot.yml': `# ${GENERATED_HEADER_TEXT}
name: gspot
on: push
`,
};
export const REMOVED_BASH_SETTINGS =
    'removed_configurations = { bash = "Bash is deliberately excluded from this selection." }\n';

// import rule weakenings
export const DOT_FOLDER_RULE_FILES = { 'src/app/.hidden/tool.ts': 'export const tool = 1;\n' } as const;
export const DOT_FOLDER_RULE_TABLES = `${IMPORT_RULE_TABLE}
[[import_rule]]
name = "hidden"
paths = ["src/app/.hidden/**"]
`;
export const SHADOWED_IMPORT_RULE_TABLES = `${IMPORT_RULE_TABLE}
[[import_rule]]
name = "app entry"
paths = ["src/app/main.ts"]
`;
