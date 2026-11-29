export const COMMENT_LAYOUT_CASES = [
    {
        name: 'a comment past the width',
        sql: '-- This comment is long enough to pass the comment width of forty.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: '-- This comment is long enough to pass\n-- the comment width of forty.\nSELECT 1;\n',
    },
    {
        name: 'a list item past the width, whose lines hang under its text',
        sql: '-- - A list item that is long enough to pass the width.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: '-- - A list item that is long enough to\n--   pass the width.\nSELECT 1;\n',
    },
    {
        name: 'a paragraph past the width before a lowercase label line',
        sql: '-- A first paragraph that runs past the comment width.\n-- note: kept on its own line.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: '-- A first paragraph that runs past the\n-- comment width.\n-- note: kept on its own line.\nSELECT 1;\n',
    },
    {
        name: 'a paragraph past the width with characters of two code units',
        sql: '-- The points 𝑥, 𝑦, 𝑧, and 𝑤 lie in the box of each item.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: '-- The points 𝑥, 𝑦, 𝑧, and 𝑤 lie in the\n-- box of each item.\nSELECT 1;\n',
    },
    {
        name: 'a comment that starts right after its marker',
        sql: '--One.\nSELECT 1;\n',
        rules: ['comment-space'],
        fixed: '-- One.\nSELECT 1;\n',
    },
    {
        name: 'a comment that starts after a tab',
        sql: '--\tOne.\nSELECT 1;\n',
        rules: ['comment-space'],
        fixed: '-- One.\nSELECT 1;\n',
    },
    {
        name: 'a comment past the width that starts right after its marker',
        sql: '--This comment is long enough to pass the comment width of forty.\nSELECT 1;\n',
        rules: ['comment-space', 'comment-width'],
        fixed: '-- This comment is long enough to pass\n-- the comment width of forty.\nSELECT 1;\n',
    },
    {
        name: 'a bare comment line between two comment lines',
        sql: '-- One.\n--\n-- Two.\nSELECT 1;\n',
        rules: ['empty-comment-line'],
        fixed: '-- One.\n-- Two.\nSELECT 1;\n',
    },
    {
        name: 'a comment right after a line of code',
        sql: 'SELECT 1;\n-- Two.\nSELECT 2;\n',
        rules: ['comment-spacing'],
        fixed: 'SELECT 1;\n\n-- Two.\nSELECT 2;\n',
    },
    {
        // The parse tree keeps the offsets of an ARRAY, which the guard leaves out.
        name: 'a comment after code, above an ARRAY',
        sql: 'SELECT 1;\n-- Two.\nSELECT ARRAY[1, 2];\n',
        rules: ['comment-spacing'],
        fixed: 'SELECT 1;\n\n-- Two.\nSELECT ARRAY[1, 2];\n',
    },
    {
        name: 'a comment in a function body, which needs no blank line before it',
        sql: 'CREATE FUNCTION app.f() RETURNS integer LANGUAGE plpgsql AS $$\nBEGIN\n    PERFORM 1;\n    -- A body comment that runs past the comment width.\n    RETURN 1;\nEND $$;\n',
        rules: ['comment-width'],
        fixed: 'CREATE FUNCTION app.f() RETURNS integer LANGUAGE plpgsql AS $$\nBEGIN\n    PERFORM 1;\n    -- A body comment that runs past the\n    -- comment width.\n    RETURN 1;\nEND $$;\n',
    },
    {
        name: 'a comment in a DO block',
        sql: 'DO $$\nBEGIN\n    PERFORM 1;\n    -- A body comment that runs past the comment width.\n    PERFORM 2;\nEND $$;\n',
        rules: ['comment-width'],
        fixed: 'DO $$\nBEGIN\n    PERFORM 1;\n    -- A body comment that runs past the\n    -- comment width.\n    PERFORM 2;\nEND $$;\n',
    },
] as const;
export const COMMENT_LAYOUT_PASSES = [
    {
        name: 'a banner wider than the width',
        sql: '-- ============================================================================\n-- Tables\n-- ============================================================================\n\nSELECT 1;\n',
    },
    {
        name: 'a comment after a line that opens a bracket',
        sql: 'CREATE TABLE app.items (\n    -- The key.\n    id bigint\n);\n',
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
        sql: '--==========\n-- Tables\n--==========\n\nSELECT 1;\n',
    },
    {
        name: 'a comment after the last line of a block comment',
        sql: '/* A block\n   comment. */\n-- A line comment.\nSELECT 1;\n',
    },
    {
        name: 'the text of COMMENT ON in a dollar quote',
        sql: 'COMMENT ON TABLE app.items IS $$\n-- One.\n--\n-- This stored line is long enough to pass the comment width.\n$$;\n',
    },
    {
        name: 'the command of a cron job in a dollar quote',
        sql: "SELECT cron.schedule('sweep', '* * * * *', $$\n-- One.\n--\n-- This command line is long enough to pass the comment width.\nSELECT 1;\n$$);\n",
    },
    {
        name: 'a string that spans lines in a function body',
        sql: "CREATE FUNCTION app.note() RETURNS text LANGUAGE plpgsql AS $$\nBEGIN\n    RETURN '\n-- One.\n--\n-- This returned line is long enough to pass the comment width.\n';\nEND $$;\n",
    },
    {
        name: 'a dollar quote inside a function body',
        sql: 'CREATE FUNCTION app.sweep() RETURNS void LANGUAGE plpgsql AS $$\nBEGIN\n    EXECUTE $q$\n-- One.\n--\n-- This query line is long enough to pass the comment width.\nSELECT 1\n$q$;\nEND $$;\n',
    },
] as const;
