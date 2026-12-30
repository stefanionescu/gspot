import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { LFS_ATTRIBUTES } from '#tests/config/setup/sandboxes.ts';

// bash
export const DIALECT_SOURCES = {
    'posix.sh': String.raw`#!/bin/sh
if [[ -n "$1" ]]; then
    printf "%s\n" "$1"
fi
`,
    'fallback.sh': String.raw`if [[ -n "$1" ]]; then
    printf "%s\n" "$1"
fi
`,
    'app/posix.sh': String.raw`#!/bin/sh
if [[ -n "$1" ]]; then
    printf "%s\n" "$1"
fi
`,
} as const;
export const DIALECT_FIXES = {
    ...DIALECT_SOURCES,
    'posix.sh': String.raw`#!/bin/sh
if [ -n "$1" ]; then
    printf "%s\n" "$1"
fi
`,
    'app/posix.sh': String.raw`#!/bin/sh
if [ -n "$1" ]; then
    printf "%s\n" "$1"
fi
`,
} as const;
export const SHELLCHECK_DIALECT_FINDINGS = [
    { file: 'app/posix.sh', rule: 'SC3010' },
    { file: 'posix.sh', rule: 'SC3010' },
] as const;
export const SYNTAX_FILES = {
    'script.sh': 'echo example\n',
    launcher: '#!/usr/bin/env -S bash -e\necho example\n',
    'script.zsh': 'repeat 2 do print example; done\n',
    zlauncher: '#!/usr/bin/env -S zsh -f\nrepeat 2 do print example; done\n',
    'script.bats': `@test "example" {
    true
}
`,
} as const;

// css
export const ALL_LEVEL_STYLELINT_TABLES = `[tools.stylelint.rules]
color-hex-length = "short"
number-max-precision = 0
[[scope]]
path = "app"

configurations = []
[scope.tools.stylelint.rules]
color-hex-length = "long"
`;
export const CORRECTED_STYLESHEETS = {
    'build/site.css': `a {
    color: #f00;
    width: 1px;
    text-size-adjust: 100%;
}
`,
    'app/site.css': `.example {
    color: #ff0000;
    width: 1px;
    backdrop-filter: blur(2px);
}
`,
} as const;
export const STYLELINT_COLOR_PLUGIN = `const ruleName = 'acme/no-red';
const rule = () => (root, result) => {
    root.walkDecls('color', (node) => {
        if (node.value === 'red') result.warn(\`Do not use red. (\${ruleName})\`, { node, rule: ruleName });
    });
};
rule.ruleName = ruleName;
rule.messages = {};
export default { ruleName, rule };
`;
export const STYLESHEETS = {
    'build/site.css': `a {
    color: #ff0000;
    width: 1.5px;
    -webkit-text-size-adjust: 100%;
}
`,
    'app/site.css': `.example {
    color: #f00;
    width: 1.5px;
    -webkit-backdrop-filter: blur(2px);
}
`,
} as const;
export const TAILWIND_FILES = {
    'package.json': '{"private":true,"dependencies":{"next":"16.3.5"}}\n',
    'build/site.css': `@tailwind utilities;

a {
    color: theme("colors.brand");
}
`,
    'app/package.json': '{"private":true,"devDependencies":{"tailwindcss":"4.1.13"}}\n',
    'app/site.css': `@tailwind utilities;

a {
    color: theme("colors.brand");
}
`,
    'other/package.json': '{"private":true}\n',
    'other/site.css': `@tailwind utilities;

a {
    color: theme("colors.brand");
}
`,
} as const;

// format
export const EDITORCONFIG_SAMPLES = [
    {
        file: 'line-endings.txt',
        broken: 'content\r\n',
        corrected: 'content\n',
        lines: [undefined, undefined],
    },
    {
        file: 'trailing-whitespace.txt',
        broken: 'content \n',
        corrected: 'content\n',
        lines: [1],
    },
] as const;
export const STAGED_FORMAT_PATHS = {
    source: 'app/value.js',
    scopeConfig: `${GSPOT_PATHS.configurations}/format/scopes/app/prettier.json`,
} as const;
export const STAGED_FORMAT_SOURCE = {
    staged: `export const value = {
  value: {
    active: false,
  },
};
`,
    working: `export const value = {
    value: {
        active: false,
    },
};
`,
} as const;
export const YAML_SCOPE_FILES = {
    'settings/project.yml': `parent:
  enabled: true
on:
  enabled: true
`,
    'app/settings/project.yml': `parent:
  enabled: false
on:
  enabled: false
`,
} as const;
export const YAML_SCOPE_TABLES = `[format]
indent_width = 4
[[format.override]]
paths = ["**/*.yml"]
indent_width = 2
[[scope]]
path = "app"
configurations = []
`;

// git hooks
export const HOOKS_OFF_SETTINGS = '[hooks]\nenabled = false\n';
export const LFS_TRACKED_FILES = { '.gitattributes': LFS_ATTRIBUTES, 'asset.bin': 'binary' };
export const UNQUOTED_FINDING_PREFIX = '  scripts/b.sh:2:6  SC2086  ';
export const UNQUOTED_SCRIPT = '#!/usr/bin/env bash\necho $1\n';
export const UNSTAGED_CORRECTION = 'corrected working tree\n';

// html
export const AUTOPLAY_PAGE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Example</title></head>
<body>
<main>
<h1>Example</h1>
<audio src="sound.ogg" autoplay controls></audio>
<video src="movie.mp4" autoplay controls></video>
</main>
</body>
</html>
`;
export const CONTROLLED_PLAYBACK_PAGE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Example</title></head>
<body>
<main>
<h1>Example</h1>
<audio src="sound.ogg" controls></audio>
<video src="movie.mp4" controls></video>
</main>
</body>
</html>
`;
export const HTML_SANDBOX = {
    configurations: ['html'],
    level: 'all',
    files: {},
} as const;

// json
export const UNCLOSED_SEQUENCE = 'invalid: [\n';

// markdown
export const GUIDE = `# The guide

The worker retries the request three times. Each retry waits one second.
`;
export const MARKDOWN_FILES = {
    'root.md': `# Root

## Notes

Root label.

![](diagram.png)
`,
    'app/guide.md': `# Guide

## Notes

Nested label.
`,
    'title.md': 'A document without a title.\n',
    'long.md': `# Long

Long prose stays with the formatter. Long prose stays with the formatter. Long prose stays with the formatter. Long prose stays with the formatter. Long prose stays with the formatter. Long prose stays with the formatter. Long prose stays with the formatter. Long prose stays with the formatter.

<span>Inline HTML stays permitted.</span>

| Name | Value |
| ---- | ----- |
| A    | B     |
`,
} as const;
export const MARKDOWNLINT_TABLES = `[format]
indent_width = 6
[tools.markdownlint.rules]
MD044 = { names = ["Root label"], code_blocks = false }
MD060 = { style = "aligned" }
[[scope]]
path = "app"

configurations = []
[scope.tools.markdownlint.rules]
MD044 = { names = ["Nested label"] }
`;
export const MDX_FILES = {
    'policy.mdx': `import { Notice } from './notice';
import Updated from './updated';

export const metadata = {
    description: 'How the shop keeps your data.',
};

# Privacy

The shop keeps your order history.
`,
    'untitled.mdx': `import { Notice } from './notice';

The page has no heading.
`,
} as const;
export const REQUEST_FLOW_IMAGE = '![Request flow]';
export const TITLED_DOCUMENT = `# Title

A document with a title.
`;
