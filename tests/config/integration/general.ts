import { STRICT_COMPILER_OPTIONS } from '#tests/config/setup/languages.ts';
import { IGNORE_FILE_FINDING } from '#tests/config/setup/configurations.ts';

// dependencies
export const SYNCPACK_PACKAGE_FILES = {
    'package.json': '{"name":"root","private":true,"dependencies":{"shared-library":"1.0.0"}}\n',
    'packages/app/package.json': '{"name":"app","private":true,"dependencies":{"shared-library":"2.0.0"}}\n',
} as const;

// framework components
export const ANSWER_MODULE = `// A value the test files build on.

/**
The fixed input shared by the component examples.
*/
export const answer = 42;
`;
export const COMPONENT_TSCONFIG = { compilerOptions: STRICT_COMPILER_OPTIONS, include: ['src'] } as const;

// html email
export const OUTLOOK_EMAIL_FILES = {
    'emails/reminder.html': `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Your reminder</title></head>
<body style="margin: 0;">
<!--[if mso]><p>Your reminder is due today.</p><![endif]-->
<table width="100%" height="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#f4f4f4">
<tbody><tr><td align="center" valign="top" style="padding: 24px;">Your reminder is due today.</td></tr></tbody>
</table>
</body>
</html>
`,
} as const;
export const OUTLOOK_EMAIL_IGNORES = `[[ignore]]
check = "html/html-validate"
rule = "no-deprecated-attr"
paths = ["emails/*.html"]
reason = "Classic Outlook reads the table attributes."

[[ignore]]
check = "html/html-validate"
rule = "no-conditional-comment"
paths = ["emails/*.html"]
reason = "Classic Outlook reads the conditional comments."

[[ignore]]
check = "html/html-validate"
rule = "no-inline-style"
paths = ["emails/*.html"]
reason = "Email clients apply the inline styles."
`;
export const OUTLOOK_EMAIL_RULES = ['no-conditional-comment', 'no-deprecated-attr', 'no-inline-style'];

// ignores with exclusions
const EXCLUSION_COPY_SCRIPT = String.raw`count() {
    local total=0
    for value in "$@"; do
        if [[ "$value" -gt 0 ]]; then
            total=$((total + value))
        else
            printf 'skip %s\n' "$value"
        fi
    done
    printf 'total %s\n' "$total"
    printf 'mean %s\n' "$((total / $#))"
    printf 'count %s\n' "$#"
}
`;
export const EXCLUSION_COPIES_SAMPLE = {
    tables: `[[ignore]]
paths = ["copies/**", "!copies/kept.sh"]
reason = "The copies stay as their upstream wrote them."
`,
    files: {
        'base/first.sh': EXCLUSION_COPY_SCRIPT,
        'copies/kept.sh': EXCLUSION_COPY_SCRIPT,
        'copies/later.sh': EXCLUSION_COPY_SCRIPT,
    },
    findings: [{ file: 'copies/kept.sh' }],
} as const;

// installed files
export const BASE_INSTALLED_FILES = {
    '.gitignore': 'node_modules/\n',
    'package.json': '{"name":"example","private":true,"type":"module"}',
    'tsconfig.json': '{"compilerOptions":{"strict":true},"include":["*.ts"]}',
    'source.ts': 'export const VALUE = 1;\n',
    'source.js': 'export const VALUE = 1;\n',
    'source.py': '"""Example module."""\nVALUE = 1\n',
    'source.sh': String.raw`#!/usr/bin/env bash
set -euo pipefail
printf "%s\n" ready
`,
    'Source.swift': 'let value = 1\n',
    'index.html':
        '<!doctype html><html lang="en"><head><title>Example</title></head><body><p>Example.</p></body></html>',
    'style.css': 'body { color: black; }\n',
    'pyproject.toml': `[project]
name = "example"
version = "1.0.0"
dependencies = []
`,
} as const;

// markdown
export const GUIDE = `# The guide

The worker retries the request three times. Each retry waits one second.
`;

// npm installer
export const NPM_PROJECT_FILES = {
    'other/package.json': '{"private":true,"packageManager":"npm@99.0.0"}',
    'source.js': 'export const greeting="hello";',
    'node_modules/authored.txt': 'keep project dependencies',
} as const;
export const NPM_PROJECT_IGNORES = ['json/v8r', 'javascript/eslint', 'javascript/tsc', 'javascript/knip'] as const;
export const NPM_PROJECT_ROOT_PACKAGE = {
    private: true,
    devDependencies: { eslint: '0.0.0-authored' },
    scripts: { test: 'authored-command' },
    workspaces: ['**'],
} as const;
export const NPM_REGISTRY_TOKEN = 'synthetic-package-install-token';

// postgres layout
const LAYOUT_LINE = `-- ${'='.repeat(76)}`;
export const LAYOUT_FIXED_SQL = `${LAYOUT_LINE}
-- Tables
${LAYOUT_LINE}

CREATE TABLE app.items (
    id BIGINT PRIMARY KEY,
    title TEXT NOT NULL,
    price NUMERIC CHECK (price > 0 AND price < 1000),
    description TEXT
);
CREATE TABLE app.orders (id BIGINT PRIMARY KEY);

${LAYOUT_LINE}
-- Triggers
${LAYOUT_LINE}

CREATE TRIGGER trg_items_touch
BEFORE UPDATE ON app.items
FOR EACH ROW
EXECUTE FUNCTION app.touch();

${LAYOUT_LINE}
-- Row Level Security
${LAYOUT_LINE}

CREATE POLICY reader_can_read_items ON app.items
FOR SELECT TO reader
USING (TRUE);

${LAYOUT_LINE}
-- Grants
${LAYOUT_LINE}

GRANT SELECT ON TABLE app.items TO reader;
GRANT SELECT ON TABLE app.orders TO reader;
GRANT INSERT (id, title, price, description),
UPDATE (title, price, description),
DELETE
ON TABLE app.items TO editor_with_a_long_role_name_for_items;
REVOKE ALL ON FUNCTION app.a() FROM public;
REVOKE ALL ON FUNCTION app.longer_name() FROM public;

${LAYOUT_LINE}
-- Rows
${LAYOUT_LINE}

-- These rows seed the items that the tests read, and this comment runs past the comment width of one hundred and
-- twenty.
INSERT INTO app.items (id, title, price)
VALUES
(1, 'one', 10),
(2, 'two', 20);
`;
export const LAYOUT_UNFIXED_SQL = `${LAYOUT_LINE}
-- Tables
${LAYOUT_LINE}

CREATE TABLE app.items (
    id BIGINT PRIMARY KEY,
    title TEXT NOT NULL,
    price NUMERIC CHECK (
        price > 0
        AND price < 1000
    ),
    description TEXT
);
CREATE TABLE app.orders (id BIGINT PRIMARY KEY);

${LAYOUT_LINE}
-- Triggers
${LAYOUT_LINE}

CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items FOR EACH ROW EXECUTE FUNCTION app.touch();

${LAYOUT_LINE}
-- Row Level Security
${LAYOUT_LINE}

CREATE POLICY reader_can_read_items ON app.items FOR SELECT TO reader USING (TRUE);

${LAYOUT_LINE}
-- Grants
${LAYOUT_LINE}

GRANT SELECT ON TABLE app.items, app.orders TO reader;
GRANT INSERT (id, title, price, description), UPDATE (title, price, description), DELETE ON TABLE app.items TO editor_with_a_long_role_name_for_items;
REVOKE ALL ON FUNCTION app.longer_name() FROM public;
REVOKE ALL ON FUNCTION app.a() FROM public;

${LAYOUT_LINE}
-- Rows
${LAYOUT_LINE}

-- These rows seed the items that the tests read, and this comment runs past the comment width of one hundred and twenty.
INSERT INTO app.items (id, title, price) VALUES (1, 'one', 10), (2, 'two', 20);
`;

// secrets
export const API_TOKEN = ['n3K5p7R9', 't2V4w6Y8', 'z1A3c5E7', 'g9I2m4O6'].join('');
export const AWS_KEY_ID = ['AKIA', 'IOSFODNN7', 'EXAMPLA'].join('');
export const DOTENV_LINTER_SAMPLE = {
    check: 'secrets/dotenv-linter',
    files: {
        '.env.example': 'PORT=3000\nsecret_key=example\n',
    },
    expected: { file: '.env.example', rule: 'LowercaseKey', line: 2 },
    corrected: { files: { '.env.example': 'PORT=3000\n' } },
} as const;
export const FIXED_SECRET_FILES = {
    'credential,é.py': 'import os\napi_key = os.environ["API_KEY"]\n',
    'identity.py': 'import os\naws_access_key_id = os.environ["AWS_ACCESS_KEY_ID"]\n',
} as const;
export const HIDDEN_NOTES_FILES = {
    '.gitattributes': 'NOTES.md -diff\n',
    '.gitleaksignore': 'archive.md:generic-api-key:1\n',
    'archive.md': `api_key = "${API_TOKEN}"\n`,
    'NOTES.md': `api_key = "${API_TOKEN}" # gitleaks:allow\n`,
} as const;
export const NOTES_FILES = { 'NOTES.md': `api_key = "${API_TOKEN}"\n` } as const;
export const NOTES_FINDINGS = [{ file: 'NOTES.md', rule: 'generic-api-key' }] as const;
export const HIDDEN_NOTES_FINDINGS = [...NOTES_FINDINGS, IGNORE_FILE_FINDING] as const;
export const NOTES_IGNORE = { paths: ['NOTES.md'], reason: 'The notes quote the findings of an audit.' } as const;
export const SECRET_FILES = {
    'credential,é.py': `api_key = "${API_TOKEN}"\n`,
    'identity.py': `aws_access_key_id = "${AWS_KEY_ID}"\n`,
} as const;

// security
export const SEMGREP_SANDBOX = {
    configurations: ['python', 'security', 'fastapi'],
    level: 'all',
    files: BASE_INSTALLED_FILES,
} as const;

// tsc
export const COMPILER_SOURCE = 'export const value = missing;\n';

// vitest template
export const REMINDER_TEMPLATE_EDIT = '<p>Your note</p>\n';
export const REMINDER_TEMPLATE_FILES = {
    'src/template.html': '<p>Your reminder</p>\n',
    'src/template.test.ts': `import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';

test('the template names the reminder', () => {
    expect(readFileSync(new URL('template.html', import.meta.url), 'utf8')).toContain('reminder');
});
`,
};
