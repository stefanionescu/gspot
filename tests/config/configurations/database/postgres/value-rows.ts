export const VALUE_ROW_CASES = [
    {
        name: 'one row beside its INSERT',
        sql: "INSERT INTO app.items (id, name) VALUES (1, 'one');\n",
        rules: ['values-layout'],
        fixed: "INSERT INTO app.items (id, name)\nVALUES (1, 'one');\n",
    },
    {
        name: 'packed rows',
        sql: "INSERT INTO app.items (id, name) VALUES (1, 'one'), (2, 'two');\n",
        rules: ['values-layout'],
        fixed: `INSERT INTO app.items (id, name)
VALUES
(1, 'one'),
(2, 'two');
`,
    },
    {
        name: 'indented rows',
        sql: `INSERT INTO app.items (id, name)
VALUES
    (1, 'one'),
    (2, 'two');
`,
        rules: ['values-layout'],
        fixed: `INSERT INTO app.items (id, name)
VALUES
(1, 'one'),
(2, 'two');
`,
    },
    {
        name: 'one row past the print width',
        sql: "INSERT INTO app.items (id, name, note) VALUES (1, 'one', 'a note that is long enough to pass the print width of the file');\n",
        rules: ['values-layout'],
        fixed: `INSERT INTO app.items (id, name, note)
VALUES (
    1,
    'one',
    'a note that is long enough to pass the print width of the file'
);
`,
    },
    {
        name: 'one row past the print width, whose ARRAY keeps its commas',
        sql: "INSERT INTO app.items (id, tags, note) VALUES (1, ARRAY['alpha', 'beta', 'gamma', 'delta'], 'a note long enough to push this row past the width of the file');\n",
        rules: ['values-layout'],
        fixed: `INSERT INTO app.items (id, tags, note)
VALUES (
    1,
    ARRAY['alpha', 'beta', 'gamma', 'delta'],
    'a note long enough to push this row past the width of the file'
);
`,
    },
    {
        name: 'a long row among short ones, before ON CONFLICT',
        sql: "INSERT INTO app.items (id, name, note) VALUES (1, 'one', 'short'), (2, 'two', 'a note that is long enough to pass the print width of the migration file'), (3, 'three', 'short') ON CONFLICT (id) DO NOTHING;\n",
        rules: ['values-layout'],
        fixed: `INSERT INTO app.items (id, name, note)
VALUES
(1, 'one', 'short'),
(
    2,
    'two',
    'a note that is long enough to pass the print width of the migration file'
),
(3, 'three', 'short') ON CONFLICT (id) DO NOTHING;
`,
    },
] as const;
export const VALUE_ROW_PASSES = [
    {
        name: 'rows flush left',
        sql: `INSERT INTO app.items (id, name)
VALUES
(1, 'one'),
(2, 'two');
`,
    },
    {
        name: 'a value that spans lines',
        sql: `INSERT INTO app.patterns (pattern)
VALUES ('^[a-z]+' ||
    '[0-9]+$');
`,
    },
] as const;
