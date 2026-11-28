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
    'source.sh': '#!/usr/bin/env bash\nset -euo pipefail\nprintf "%s\\n" ready\n',
    'Source.swift': 'let value = 1\n',
    'index.html':
        '<!doctype html><html lang="en"><head><title>Example</title></head><body><p>Example.</p></body></html>',
    'style.css': 'body { color: black; }\n',
    'pyproject.toml': '[project]\nname = "example"\nversion = "1.0.0"\ndependencies = []\n',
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
const LAYOUT_BANNER = `-- ${'='.repeat(76)}\n-- Grants\n-- ${'='.repeat(76)}\n\n`;
export const LAYOUT_FIXED_SQL = `${LAYOUT_BANNER}GRANT INSERT (
    id,
    name,
    price,
    created_at,
    updated_at
) ON TABLE app.items TO editor;

REVOKE ALL ON FUNCTION app.a() FROM public;
REVOKE ALL ON FUNCTION app.longer_name() FROM public;
`;
export const LAYOUT_UNFIXED_SQL = `${LAYOUT_BANNER}GRANT INSERT (id, name, price, created_at, updated_at) ON TABLE app.items TO editor;

REVOKE ALL ON FUNCTION app.longer_name() FROM public;
REVOKE ALL ON FUNCTION app.a() FROM public;
`;

// secrets
export const API_TOKEN = ['n3K5p7R9', 't2V4w6Y8', 'z1A3c5E7', 'g9I2m4O6'].join('');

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

// sql misreads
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
