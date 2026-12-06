export const COMMENT_LAYOUT_CASES = [
    {
        name: 'a comment past the width',
        sql: '-- This comment is long enough to pass the comment width of forty.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: `-- This comment is long enough to pass
-- the comment width of forty.
SELECT 1;
`,
    },
    {
        name: 'a list item past the width, whose lines hang under its text',
        sql: '-- - A list item that is long enough to pass the width.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: `-- - A list item that is long enough to
--   pass the width.
SELECT 1;
`,
    },
    {
        name: 'a paragraph past the width before a lowercase label line',
        sql: `-- A first paragraph that runs past the comment width.
-- note: kept on its own line.
SELECT 1;
`,
        rules: ['comment-width'],
        fixed: `-- A first paragraph that runs past the
-- comment width.
-- note: kept on its own line.
SELECT 1;
`,
    },
    {
        name: 'a paragraph past the width with characters of two code units',
        sql: '-- The points 𝑥, 𝑦, 𝑧, and 𝑤 lie in the box of each item.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: `-- The points 𝑥, 𝑦, 𝑧, and 𝑤 lie in the
-- box of each item.
SELECT 1;
`,
    },
    {
        name: 'a comment that starts right after its marker',
        sql: '--One.\nSELECT 1;\n',
        rules: ['comment-space'],
        fixed: '-- One.\nSELECT 1;\n',
    },
    {
        name: 'a comment that starts after a tab',
        sql: `--\tOne.
SELECT 1;
`,
        rules: ['comment-space'],
        fixed: '-- One.\nSELECT 1;\n',
    },
    {
        name: 'a comment past the width that starts right after its marker',
        sql: '--This comment is long enough to pass the comment width of forty.\nSELECT 1;\n',
        rules: ['comment-space', 'comment-width'],
        fixed: `-- This comment is long enough to pass
-- the comment width of forty.
SELECT 1;
`,
    },
    {
        name: 'a bare comment line between two comment lines',
        sql: `-- One.
--
-- Two.
SELECT 1;
`,
        rules: ['empty-comment-line'],
        fixed: `-- One.
-- Two.
SELECT 1;
`,
    },
    {
        name: 'a comment right after a line of code',
        sql: `SELECT 1;
-- Two.
SELECT 2;
`,
        rules: ['comment-spacing'],
        fixed: `SELECT 1;

-- Two.
SELECT 2;
`,
    },
    {
        // The parse tree keeps the offsets of an ARRAY, which the guard leaves out.
        name: 'a comment after code, above an ARRAY',
        sql: `SELECT 1;
-- Two.
SELECT ARRAY[1, 2];
`,
        rules: ['comment-spacing'],
        fixed: `SELECT 1;

-- Two.
SELECT ARRAY[1, 2];
`,
    },
    {
        name: 'a comment in a function body, which needs no blank line before it',
        sql: `CREATE FUNCTION app.f() RETURNS integer LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1;
    -- A body comment that runs past the comment width.
    RETURN 1;
END $$;
`,
        rules: ['comment-width'],
        fixed: `CREATE FUNCTION app.f() RETURNS integer LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1;
    -- A body comment that runs past the
    -- comment width.
    RETURN 1;
END $$;
`,
    },
    {
        name: 'a comment in a DO block',
        sql: `DO $$
BEGIN
    PERFORM 1;
    -- A body comment that runs past the comment width.
    PERFORM 2;
END $$;
`,
        rules: ['comment-width'],
        fixed: `DO $$
BEGIN
    PERFORM 1;
    -- A body comment that runs past the
    -- comment width.
    PERFORM 2;
END $$;
`,
    },
    {
        // The fix keeps the CRLF line ends of the file.
        name: 'a comment past the width in a file with CRLF line ends',
        sql: '-- This comment is long enough to pass the comment width of forty.\r\nSELECT 1;\r\n',
        rules: ['comment-width'],
        fixed: `-- This comment is long enough to pass
-- the comment width of forty.
SELECT 1;
`.replaceAll('\n', '\r\n'),
    },
] as const;
export const COMMENT_LAYOUT_PASSES = [
    {
        name: 'a banner wider than the width',
        sql: `-- ============================================================================
-- Tables
-- ============================================================================

SELECT 1;
`,
    },
    {
        name: 'a comment between the columns of a table and between the rows of VALUES',
        sql: `CREATE TABLE app.items (
    id bigint,
    -- The price in cents.
    price integer
);
INSERT INTO app.items (id, price)
VALUES
(1, 100),
-- The free one.
(2, 0);
`,
    },
    {
        name: 'a comment after a line that opens a bracket',
        sql: `CREATE TABLE app.items (
    -- The key.
    id bigint
);
`,
    },
    {
        name: 'a rule of dashes wider than the width, between two comment lines',
        sql: `-- One.
${'-'.repeat(60)}
-- Two.
SELECT 1;
`,
    },
    { name: 'a word longer than the width', sql: '-- https://example.com/a/long/path/that/cannot/wrap\nSELECT 1;\n' },
    { name: 'a trailing comment past the width', sql: 'SELECT 1; -- A trailing comment that runs past the width.\n' },
    { name: 'a comment whose text two spaces indent', sql: '--  Two spaces indent this text.\nSELECT 1;\n' },
    {
        name: 'a banner line that starts right after its marker',
        sql: `--==========
-- Tables
--==========

SELECT 1;
`,
    },
    {
        name: 'a comment after the last line of a block comment',
        sql: `/* A block
   comment. */
-- A line comment.
SELECT 1;
`,
    },
    {
        name: 'the text of COMMENT ON in a dollar quote',
        sql: `COMMENT ON TABLE app.items IS $$
-- One.
--
-- This stored line is long enough to pass the comment width.
$$;
`,
    },
    {
        name: 'the command of a cron job in a dollar quote',
        sql: `SELECT cron.schedule('sweep', '* * * * *', $$
-- One.
--
-- This command line is long enough to pass the comment width.
SELECT 1;
$$);
`,
    },
    {
        name: 'a string that spans lines in a function body',
        sql: `CREATE FUNCTION app.note() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN '
-- One.
--
-- This returned line is long enough to pass the comment width.
';
END $$;
`,
    },
    {
        name: 'a dollar quote inside a function body',
        sql: `CREATE FUNCTION app.sweep() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE $q$
-- One.
--
-- This query line is long enough to pass the comment width.
SELECT 1
$q$;
END $$;
`,
    },
    {
        // The carriage return of a line end counts in no width.
        name: 'a comment at the width in a file with CRLF line ends',
        sql: '-- This comment is forty characters long\r\nSELECT 1;\r\n',
    },
] as const;
