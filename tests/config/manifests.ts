export const ABSOLUTE_URL = /https?:\/\/[^\s"'<>)\]]+/gu;
export const CONFIGURATION_TABLE = `
[configuration]
title = "Local"
description = "A local configuration used by manifest loading."
`;
export const EXAMPLE_MANIFEST_FOLDER = 'src/configurations/language/example';
export const MANIFEST_INVARIANT_CASES = [
    {
        name: 'a PyPI installer without a version',
        tables: `[[tool]]
name = "probe"
pypi = "probe"
`,
        field: 'tool.0.pypi',
    },
    {
        name: 'check help that names the ignore command',
        tables: `[[check]]
name = "sample"
stage = "commit"
level = "basic"
runs = "files"
summary = "A sample."
example = "A sample."
why = "A sample."
help = "Run \`gspot ignore example/sample\`."
`,
        field: 'check.0.help',
    },
    {
        name: 'a root config file written per scope',
        tables: `[[config_file]]
per_scope = true
root = true
target = "probe.json"
`,
        field: 'config_file.0.per_scope',
    },
] as const;
