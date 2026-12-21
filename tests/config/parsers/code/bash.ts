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
export const CONTINUED_TRAP_SOURCE = String.raw`tmp=$(mktemp -d)
trap "\
rm -rf -- \"\$tmp\"; \
false || :" EXIT
`;
export const FORWARDING_CALL_CASES = [
    { source: 'consume "$*"\n', count: 1, forwards: true },
    { source: 'consume one "$@"\n', count: 2, forwards: true },
    { source: "consume '$@'\n", count: 1, forwards: false },
] as const;
export const MKTEMP_CLEANUP_CASES = [
    {
        name: 'a global initialised before a function creates the file and registers cleanup with logging',
        source: `inventory=""
prepare() {
    inventory="$(mktemp)" || return 1
    trap 'rm -f -- "\${inventory}"; print_line "log: $log_file"' EXIT
}
`,
        expected: [{ name: 'inventory', line: 3, cleanupLines: [4] }],
    },
    {
        name: 'a later assignment clears the path before the trap runs',
        source: `tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
tmp=""
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a literal double-quoted cleanup with escaped quotes and a delayed variable',
        source: String.raw`tmp=$(mktemp)
trap "rm -f \"\$tmp\"" EXIT
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [2] }],
    },
    {
        name: 'a trap that changes the path before it removes it',
        source: `tmp=$(mktemp)
trap 'tmp=/etc; rm -rf "$tmp"' EXIT
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a trap with a second removal after it on its line',
        source: `tmp=$(mktemp)
trap 'rm -rf "$tmp"' EXIT; rm -rf /etc
`,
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
        source: `tmp=$(mktemp)
cleanup() { local tmp; trap 'rm -rf "$tmp"' RETURN; }
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a function trap that removes the path',
        source: `tmp=$(mktemp)
cleanup() { trap 'rm -rf "$tmp"' RETURN; }
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [2] }],
    },
    {
        name: 'a trap with -- before the path',
        source: `tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [2] }],
    },
    {
        name: 'a braced path in quotes',
        source: `tmp="$(mktemp -d)"
trap 'rm -rf "\${tmp}"' EXIT
`,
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
        source: `tmp=$(mktemp -d)
trap 'rm -rf "$tmp" /etc' EXIT
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a trap with a second command',
        source: `tmp=$(mktemp -d)
trap 'rm -rf "$tmp"; rm -rf /etc' EXIT
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a trap with an argument after the path',
        source: `tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp" -other' EXIT
`,
        expected: [{ name: 'tmp', line: 1, cleanupLines: [] }],
    },
    {
        name: 'a path with a prefix before mktemp',
        source: `tmp="prefix$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
`,
        expected: [],
    },
    {
        name: 'a substitution with a second command',
        source: `tmp=$(mktemp -d; printf /etc)
trap 'rm -rf "$tmp"' EXIT
`,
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
