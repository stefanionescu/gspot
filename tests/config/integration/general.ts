import { STRICT_COMPILER_OPTIONS } from '#tests/config/setup/languages.ts';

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
export const IGNORE_FILE_FINDING = { file: '', rule: undefined } as const;
export const NOTES_FINDINGS = [{ file: 'NOTES.md', rule: 'generic-api-key' }] as const;
export const HIDDEN_NOTES_FINDINGS = [...NOTES_FINDINGS, IGNORE_FILE_FINDING] as const;
export const NOTES_FILES = { 'NOTES.md': `api_key = "${API_TOKEN}"\n` } as const;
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

// sql function bodies
export const BODY_QUERY_FINDINGS = [{ line: 3, column: 18, rule: 'CP01', fixable: false }] as const;
export const BODY_QUERY_SOURCE = `CREATE FUNCTION app.owner_items(p_name TEXT) RETURNS SETOF UUID LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY select i.id
        FROM app.items AS i
        INNER JOIN app.owners AS o ON i.owner_id = o.id
        WHERE o.name = p_name;
END $$;
`;

// sql expressions
// The condition of line 10 holds a keyword and a literal in lower case. The rest of the body is clean: two arguments of
// one RAISE, an assignment, and a NOT before a bracket.
export const BODY_EXPRESSIONS_SQL = `CREATE FUNCTION app.walk(p_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_count INTEGER := 0;
BEGIN
    IF p_id is null THEN
        RETURN v_count;
    END IF;
    RAISE NOTICE '% %', lower(p_id::TEXT), upper(p_id::TEXT);
    v_count := v_count + 1;
    IF NOT (v_count > 0 OR p_id IS NULL) THEN
        RETURN 0;
    END IF;
    RETURN v_count;
END
$$;
`;
export const BODY_EXPRESSION_FINDINGS = [
    { file: 'walk.sql', line: 10, rule: 'CP01' },
    { file: 'walk.sql', line: 10, rule: 'CP04' },
] as const;

// sql misreads
export const SPECIAL_NAMES_SQL = `CREATE FUNCTION app.touch()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    UPDATE app.items SET seen = TRUE WHERE id = NEW.id AND kind = TG_TABLE_NAME;
    UPDATE app.items SET seen = FALSE WHERE id = old.id;
    RETURN NEW;
END
$$;

CREATE TRIGGER trg_items_touch
AFTER UPDATE ON app.items
FOR EACH ROW
WHEN (OLD.id IS DISTINCT FROM new.id)
EXECUTE FUNCTION app.touch();
`;
export const FILLING_QUERIES_SQL = `CREATE FUNCTION app.load(p_now TIMESTAMPTZ)
RETURNS TABLE (a TIMESTAMPTZ, b TIMESTAMPTZ)
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_config app.config;
    v_count INTEGER;
    v_max INTEGER;
BEGIN
    SELECT c.*
    INTO v_config
    FROM app.config AS c;
    SELECT
        count(*),
        max(x.n)
    INTO v_count, v_max
    FROM app.items AS x;
    RETURN QUERY SELECT
        p_now,
        p_now;
END
$$;
`;
export const INTO_GAP_SQL = `CREATE FUNCTION app.find(p_id UUID)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_id UUID;
BEGIN
    SELECT x.id INTO v_id FROM app.items AS x WHERE x.id = p_id;
    RETURN v_id;
END
$$;
`;
export const ROWS_FROM_SQL = `SELECT
    o.id,
    r.variant_id,
    r.n
FROM app.orders AS o
LEFT JOIN ROWS FROM (jsonb_to_recordset(o.variants) AS (variant_id UUID)) WITH ORDINALITY AS r (variant_id, n) ON TRUE;
`;
export const CORRELATED_LATERAL_SQL = `SELECT
    o.id,
    l.n
FROM app.orders AS o
LEFT JOIN LATERAL (
    WITH picks AS (
        SELECT k.n
        FROM app.pick(o.id) AS k
    )

    SELECT picks.n
    FROM picks
) AS l ON TRUE;
`;
export const KEYWORD_CALLS_SQL = `SELECT t.id
FROM app.items AS t
WHERE
    t.id = ANY (ARRAY[1, 2])
    AND EXISTS (
        SELECT 1
        FROM app.items AS u
        WHERE u.id = t.id
    );
`;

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
