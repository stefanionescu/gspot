// bash
export const BASH_FUNCTIONS = [
    {
        name: '_one',
        start: 2,
        end: 4,
        highestRead: 0,
        branches: 0,
        nesting: 0,
        assignments: 0,
    },
    {
        name: 'main',
        start: 6,
        end: 8,
        highestRead: Infinity,
        branches: 0,
        nesting: 0,
        assignments: 0,
    },
];
export const FORWARDING_CALL_CASES = [
    { source: 'consume "$*"\n', count: 1, forwards: true },
    { source: 'consume one "$@"\n', count: 2, forwards: true },
    { source: "consume '$@'\n", count: 1, forwards: false },
] as const;
export const MKTEMP_CLEANUP_CASES = [
    {
        name: 'a literal double-quoted cleanup with escaped quotes and a delayed variable',
        source: String.raw`tmp=$(mktemp)
trap "rm -f \"\$tmp\"" EXIT
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [2] }],
    },
    {
        name: 'a trap that changes the path before it removes it',
        source: 'tmp=$(mktemp)\ntrap \'tmp=/etc; rm -rf "$tmp"\' EXIT\n',
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a trap with a second removal after it on its line',
        source: 'tmp=$(mktemp)\ntrap \'rm -rf "$tmp"\' EXIT; rm -rf /etc\n',
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a function that changes the path',
        source: `tmp=$(mktemp)
change() { tmp=/etc; }
trap 'rm -rf "$tmp"' EXIT
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a function trap on a local variable of the same name',
        source: 'tmp=$(mktemp)\ncleanup() { local tmp; trap \'rm -rf "$tmp"\' RETURN; }\n',
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a function trap that removes the path',
        source: 'tmp=$(mktemp)\ncleanup() { trap \'rm -rf "$tmp"\' RETURN; }\n',
        expected: [{ name: 'tmp', line: 1, cleanupLines: [2] }],
    },
    {
        name: 'a trap with -- before the path',
        source: 'tmp=$(mktemp -d)\ntrap \'rm -rf -- "$tmp"\' EXIT\n',
        expected: [{ name: 'tmp', line: 1, cleanupLines: [2] }],
    },
    {
        name: 'a braced path in quotes',
        source: 'tmp="$(mktemp -d)"\ntrap \'rm -rf "${tmp}"\' EXIT\n',
        expected: [{ name: 'tmp', line: 1, cleanupLines: [2] }],
    },
    {
        name: 'a trap body over several lines',
        source: `tmp=$(mktemp -d)
trap '
rm -rf "$tmp"
' EXIT
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [3] }],
    },
    {
        name: 'a trap that removes another path too',
        source: 'tmp=$(mktemp -d)\ntrap \'rm -rf "$tmp" /etc\' EXIT\n',
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a trap with a second command',
        source: 'tmp=$(mktemp -d)\ntrap \'rm -rf "$tmp"; rm -rf /etc\' EXIT\n',
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a trap with an argument after the path',
        source: 'tmp=$(mktemp -d)\ntrap \'rm -rf -- "$tmp" -other\' EXIT\n',
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a path with a prefix before mktemp',
        source: 'tmp="prefix$(mktemp -d)"\ntrap \'rm -rf "$tmp"\' EXIT\n',
        expected: [],
    },
    {
        name: 'a substitution with a second command',
        source: 'tmp=$(mktemp -d; printf /etc)\ntrap \'rm -rf "$tmp"\' EXIT\n',
        expected: [],
    },
    {
        name: 'two functions with their own paths',
        source: `first() { local tmp=$(mktemp); trap 'rm -rf "$tmp"' RETURN; }
second() { local tmp=$(mktemp); trap 'rm -rf "$tmp"' RETURN; }
`,
        expected: [
            { name: 'tmp', line: 1, cleanupLines: [1] },
            { name: 'tmp', line: 2, cleanupLines: [2] },
        ],
    },
];
export const QUOTED_TRAP_CALLS = [
    { source: `trap 'cleanup one "two words"' EXIT\n`, counts: [2] },
    { source: 'trap "cleanup $value" EXIT', counts: [] },
] as const;
export const TRAP_CALLS = [
    { name: '_cleanup', count: 0, line: 1, forwards: false },
    { name: '_quoted', count: 0, line: 2, forwards: false },
] as const;

// plpgsql
export const PLPGSQL_FUNCTION_SQL = `CREATE FUNCTION app.sync_order(p_order_id uuid, p_note text DEFAULT NULL)
RETURNS SETOF uuid
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    c_limit CONSTANT integer := 50;
    v_total integer := 0;
    v_id uuid;
    r record;
BEGIN
    -- Count the orders first.
    SELECT count(*)
    INTO v_total
    FROM app.orders AS o
    WHERE o.id = p_order_id;
    INSERT INTO app.audit (order_id)
    VALUES (p_order_id)
    RETURNING id INTO v_id;
    PERFORM app.touch(v_id);
    FOR r IN
        SELECT o.id FROM app.orders AS o LIMIT c_limit
    LOOP
        IF r.id IS NULL THEN
            CONTINUE;
        END IF;
    END LOOP;
    RETURN QUERY SELECT o.id
        FROM app.orders AS o;
    BEGIN
        UPDATE app.orders SET note = p_note WHERE id = p_order_id;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE WARNING 'update failed: %', SQLERRM;
    END;
END
$$;
`;
// What the body places as SQL: its queries, and each expression behind a SELECT that takes the columns before it. A
// trailing INTO ends its query, so that query leaves no blank. The loop over the generic record `r` reads its columns by
// name, so its query does not fill by position.
export const PLPGSQL_PLACED_QUERIES = [
    { line: 7, column: 26, text: 'SELECT 50;', source: '50', fills: true, blanked: [] },
    { line: 8, column: 17, text: 'SELECT 0;', source: '0', fills: true, blanked: [] },
    { line: 13, column: 5, text: 'SELECT count(*)', source: 'SELECT count(*)', fills: true, blanked: ['INTO v_total'] },
    {
        line: 17,
        column: 5,
        text: 'INSERT INTO app.audit (order_id)',
        source: 'INSERT INTO app.audit (order_id)',
        fills: true,
        blanked: [],
    },
    {
        line: 20,
        column: 6,
        text: 'SELECT app.touch(v_id);',
        source: 'ERFORM app.touch(v_id)',
        fills: true,
        blanked: [],
    },
    {
        line: 22,
        column: 9,
        text: 'SELECT o.id FROM app.orders AS o LIMIT c_limit;',
        source: 'SELECT o.id FROM app.orders AS o LIMIT c_limit',
        fills: false,
        blanked: [],
    },
    { line: 24, column: 5, text: 'SELECT r.id IS NULL;', source: 'r.id IS NULL', fills: true, blanked: [] },
    { line: 28, column: 18, text: 'SELECT o.id', source: 'SELECT o.id', fills: true, blanked: [] },
    {
        line: 31,
        column: 9,
        text: 'UPDATE app.orders SET note = p_note WHERE id = p_order_id;',
        source: 'UPDATE app.orders SET note = p_note WHERE id = p_order_id',
        fills: false,
        blanked: [],
    },
    { line: 34, column: 40, text: 'SELECT SQLERRM;', source: 'SQLERRM', fills: true, blanked: [] },
] as const;
export const PLPGSQL_CODE_LINES = 25;
// PL/pgSQL counts lines from the line where the body opens, which is line 5 of the file.
export const PLPGSQL_VARIABLES = [
    { name: 'c_limit', line: 3, constant: true, initial: '50', cursor: undefined },
    { name: 'v_total', line: 4, constant: false, initial: '0', cursor: undefined },
    { name: 'v_id', line: 5, constant: false, initial: undefined, cursor: undefined },
    { name: 'r', line: 6, constant: false, initial: undefined, cursor: undefined },
] as const;
export const PLPGSQL_TOP_STATEMENTS = ['execsql', 'execsql', 'perform', 'fors', 'return_query', 'block'] as const;
export const UNDECLARED_LOOP_SQL =
    'CREATE FUNCTION app.broken() RETURNS void LANGUAGE plpgsql AS $$ BEGIN FOR r IN SELECT 1 LOOP END LOOP; END $$;\n';
export const SQL_LANGUAGE_FUNCTION = 'CREATE FUNCTION app.one() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\n';

// sql masks
export const MASKED_SQL = "SELECT 'a (b' AS t -- c (d\nFROM f($$ (e $$);";
export const MASKED_SQL_RESULT = 'SELECT        AS t        \nFROM f(        );';

// swift tags
export const SWIFT_TAG_CASES = [
    {
        name: 'XCTest import',
        path: 'Examples/Checks.swift',
        source: 'import XCTest\n',
        tag: 'swift-test',
        tagged: true,
    },
    {
        name: 'qualified Testing attribute',
        path: 'Examples/Checks.swift',
        source: '@Testing.Test func checks() {}\n',
        tag: 'swift-test',
        tagged: true,
    },
    {
        name: 'comment and string examples',
        path: 'Examples/Checks.swift',
        source: '// import Testing\nlet example = "@Test"\n',
        tag: 'swift-test',
        tagged: false,
    },
    {
        name: 'TestingSupport import',
        path: 'Examples/Checks.swift',
        source: 'import TestingSupport\n',
        tag: 'swift-test',
        tagged: false,
    },
    {
        name: 'an executable test target',
        path: 'Package.swift',
        source: 'import PackageDescription\nlet package = Package(name: "App", targets: [.testTarget(name: "Checks")])\n',
        tag: 'swift-test-target',
        tagged: true,
    },
    {
        name: 'a comment and a string',
        path: 'Package.swift',
        source: '// .testTarget(name: "Checks")\nlet example = ".testTarget"\n',
        tag: 'swift-test-target',
        tagged: false,
    },
    {
        name: 'SwiftUI import',
        path: 'View.swift',
        source: 'import SwiftUI\n',
        tag: 'swift-import:SwiftUI',
        tagged: true,
    },
    {
        name: 'import of one UIKit class',
        path: 'View.swift',
        source: 'import class UIKit.UIView\n',
        tag: 'swift-import:UIKit',
        tagged: true,
    },
    {
        name: 'UIKit import in a comment',
        path: 'View.swift',
        source: '// import UIKit\n',
        tag: 'swift-import:UIKit',
        tagged: false,
    },
    {
        name: 'SwiftUI import in a string',
        path: 'View.swift',
        source: 'let text = "import SwiftUI"\n',
        tag: 'swift-import:SwiftUI',
        tagged: false,
    },
] as const;
