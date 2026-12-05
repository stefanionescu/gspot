import { GENERATED_HEADER_TEXT } from '#cli/config/generation/builders.ts';

// detected configurations
export const GENERATED_WORKFLOW_FILES = {
    '.github/workflows/gspot.yml': `# ${GENERATED_HEADER_TEXT}
name: gspot
on: push
`,
};

// import rule weakenings
export const APP_RULE_FILES = { 'src/app/main.ts': 'export const main = 1;\n' } as const;
export const DOT_FOLDER_RULE_FILES = { 'src/app/.hidden/tool.ts': 'export const tool = 1;\n' } as const;
export const IMPORT_RULE_TABLES = `[[import_rule]]
name = "core"
paths = ["src/core/**"]

[[import_rule]]
name = "store"
paths = ["src/store/**"]
can_import = []

[[import_rule]]
name = "app"
paths = ["src/app/**"]
can_import = ["core"]
`;
export const DOT_FOLDER_RULE_TABLES = `${IMPORT_RULE_TABLES}
[[import_rule]]
name = "hidden"
paths = ["src/app/.hidden/**"]
`;
export const SHADOWED_IMPORT_RULE_TABLES = `${IMPORT_RULE_TABLES}
[[import_rule]]
name = "app entry"
paths = ["src/app/main.ts"]
`;
