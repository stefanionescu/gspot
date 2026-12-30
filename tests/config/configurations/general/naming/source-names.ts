// naming identifiers
export const ACTION_METHODS_SWIFT = `final class Screen {
    @objc func handleTap(_ sender: UIButton) {}
    func handleTap() {}
    @objc private func handleKeyboardWillShow(_ note: Notification) {}
}
`;
export const ALLOWED_PROPERTY_NAME = `[[naming.exception]]
paths = ["source.ts"]
categories = ["properties"]
allowed_names = ["external_key"]
reason = "The remote API fixes this exact property key."
`;
export const COMPOUND_NAMES_TS = `export const customerId = 1;
export const newsFeed = 1;
export const supportedLocales = [];
export const finalScore = 1;
export const objectStore = {};
`;
export const FUNCTION_NAMES_TS = `export function run(): void {}
export function handleRequest(): void {}
export function runMigrations(): void {}
export function runPackageManager(): void {}
export class Command {
    run(): void {}
}
`;
export const NODE_SCRIPT_IDENTIFIERS = {
    files: { 'bin/report': '#!/usr/bin/env node\nconst userHelper = 1;\n' },
    findings: [{ file: 'bin/report', line: 2, rule: 'banned-word' }],
} as const;
export const PROPERTY_NAMES_TS = `export class Template {
    external_key = '';
    user_name = '';
    USER_COUNT = 0;
}
`;
export const PYTHON_TYPE_SOURCE = [
    'from typing import Literal, Optional, TypeAlias',
    'Mode = Literal["read", "write"]',
    'ModeChoice = Optional[Mode] | None',
    'Reading: TypeAlias = "Reader"',
    '_Private = dict[str, int]',
    'READ_FLAG = 1',
    'ACCESS_FLAGS = READ_FLAG | 2',
    'class Reader:',
    '    def __init_subclass__(cls):',
    '        pass',
    '    def __rich_repr__(self):',
    '        pass',
    'badAlias = Literal["x"]',
    '',
] as const;
export const REACT_COMPONENT_SOURCE = [
    "import { createContext, memo } from 'react';",
    "import styled from 'styled-components';",
    'export const CartContext = createContext(null);',
    'export const Row = memo(() => null);',
    'export const Title = styled.h1`font-weight: bold;`;',
    'export const BadValue = readValue();',
    'const { user_name, account: bad_account } = payload;',
    'export const names = [user_name, bad_account];',
    '',
] as const;
export const READONLY_NAMES_BASH = `#!/usr/bin/env bash
SCRIPT_DIR="$(pwd)"
readonly SCRIPT_DIR
readonly CACHE_DIR="$(pwd)"
readonly LOG_DIR
`;
export const SQLITE_SCOPE = `[[scope]]
path = "store"
[scope.sql]
dialect = "sqlite"
`;
export const TEST_FILE_EXEMPTIONS = {
    files: {
        'gspot.toml': `level = "all"
configurations = ["javascript", "swift", "naming"]
test_files = ["qa/**"]
[[scope]]
path = "apps/web"
test_files = ["verification/**"]
[[scope]]
path = "apps/api"
`,
        'qa/entry.js': 'export const testcaseCount = 1;\n',
        '__tests__/default.js': 'export const testcaseCount = 1;\n',
        'Tests/Service.swift': 'let testcaseCount = 1\n',
        'Sources/ServiceTests.swift': 'let testcaseCount = 1\n',
        'apps/web/verification/entry.js': 'export const testcaseCount = 1;\n',
        'apps/web/qa/entry.js': 'export const testcaseCount = 1;\n',
        'apps/api/verification/entry.js': 'export const testcaseCount = 1;\n',
    },
    findings: [
        { file: 'Sources/ServiceTests.swift', line: 1, rule: 'banned-word' },
        { file: 'Tests/Service.swift', line: 1, rule: 'banned-word' },
        { file: '__tests__/default.js', line: 1, rule: 'banned-word' },
        { file: 'apps/api/verification/entry.js', line: 1, rule: 'banned-word' },
        { file: 'apps/web/qa/entry.js', line: 1, rule: 'banned-word' },
    ],
} as const;

// naming source names
export const BASH_SOURCE_NAMES = [
    'variables:ROOT',
    'variables:count',
    'functions:build_all',
    'variables:TARGET',
] as const;
const EXPECTED_PYTHON_NAMES = {
    constants: ['MAX_ITEMS'],
    variables: ['default_name', 'local_total'],
    type_aliases: ['OrderId'],
    exceptions: ['OrderError'],
    classes: ['Order_Book'],
    attributes: ['limit'],
    methods: ['__init__', 'addItem'],
    functions: ['make_order'],
    parameters: ['owner', 'verbatim', 'flags', 'item_name', 'count', 'name', 'size'],
} as const;
const EXPECTED_SWIFT_NAMES = {
    types: ['Greeter', 'Mood', 'UserTemplate', 'Handler'],
    methods: ['greet', 'greet'],
    functions: ['top_level'],
    parameters: ['name', 'userName', 'id', 'value', 'label'],
    properties: ['maxCount', 'display_name', 'short'],
    variables: ['local_value'],
    constants: ['globalConstant'],
    enum_cases: ['happy', 'sad', 'veryAngry'],
} as const;
const EXPECTED_TYPESCRIPT_NAMES = {
    functions: ['parseHttpUrl'],
    parameters: ['rawInput', 'rest', 'first', 'second', 'event', 'baseUrl', 'body'],
    variables: ['enhancedHandler', 'payload', 'table'],
    classes: ['HttpClient'],
    properties: ['secret', 'DEFAULT_PORT', 'baseUrl'],
    methods: ['send'],
    types: ['Options', 'Verdict', 'Mode'],
    enum_cases: ['Fast', 'Slow'],
} as const;
const PYTHON_EXTRACTOR_SOURCE = `"""Orders."""

MAX_ITEMS = 3
default_name = "x"

type OrderId = int


class OrderError(ValueError):
    """Raised for a bad order."""


class Order_Book:
    """Holds orders."""

    limit = 10

    def __init__(self, owner: str, *verbatim: int, **flags: bool) -> None:
        self.owner = owner

    def addItem(self, item_name: str = "a", count=1) -> None:
        local_total = count


def make_order(name, /, size: int) -> None:
    """Make one."""
`;
const SWIFT_EXTRACTOR_SOURCE = String.raw`import Foundation

protocol Greeter { func greet(name: String) -> String }
enum Mood { case happy, sad; case veryAngry(level: Int) }
struct UserTemplate: Greeter {
    static let maxCount = 3
    var display_name: String
    func greet(name userName: String) -> String { let local_value = 1; return "\(local_value)" }
    init(id: Int) { self.display_name = "" }
}
typealias Handler = () -> Void
extension UserTemplate { var short: String { "" } }
func top_level(_ value: Int, with label: String) {}
let globalConstant = 1
`;
const TYPESCRIPT_EXTRACTOR_SOURCE = `
export function parseHttpUrl(rawInput: string, { retries = 3, ...rest }: Options, [first, second]: string[]): void {}
const enhancedHandler = (event) => {};
let { data: payload } = source;
class HttpClient extends Base {
    #secret = 1;
    static readonly DEFAULT_PORT = 80;
    constructor(private readonly baseUrl: string) {}
    async send(body: Body): Promise<void> {}
}
interface Options { retries?: number; 'Content-Type': string; reset_all(): void }
type Verdict = 'ok';
enum Mode { Fast, Slow = 2 }
const table = { keyOne: 1 };
`;
export const DECLARATION_CASES = [
    {
        language: 'typescript',
        path: 'src/a.ts',
        source: TYPESCRIPT_EXTRACTOR_SOURCE,
        expected: EXPECTED_TYPESCRIPT_NAMES,
        absent: ['keyOne'],
    },
    {
        language: 'python',
        path: 'shop/orders.py',
        source: PYTHON_EXTRACTOR_SOURCE,
        expected: EXPECTED_PYTHON_NAMES,
        absent: ['self'],
    },
    {
        language: 'swift',
        path: 'Sources/User.swift',
        source: SWIFT_EXTRACTOR_SOURCE,
        expected: EXPECTED_SWIFT_NAMES,
        absent: [],
    },
] as const;
export const IMPORT_NAME_LINES = [
    "const { existsSync } = require('node:fs');",
    "const { default: lazyWidget } = await import('./widget.js');",
    'const loadedRecord = await loadRecord();',
    'const eagerTotal = computeTotal();',
] as const;
export const JAVASCRIPT_PARAMETER_NAMES = [
    { name: 'loadValue', category: 'functions' },
    { name: 'localAccount', category: 'parameters' },
    { name: 'firstValue', category: 'parameters' },
    { name: 'remainingValues', category: 'parameters' },
    { name: 'readValue', category: 'variables' },
    { name: 'inputValue', category: 'parameters' },
] as const;
export const NAME_POSITION_CASES = [
    {
        file: 'source.py',
        language: 'python',
        source: '_ = 1\nvalue_name = 2\n',
        expected: [{ name: 'value_name', category: 'variables', line: 2, column: 1 }],
    },
    {
        file: 'source.sh',
        language: 'bash',
        source: '_=1\nvalue_name=2\n',
        expected: [{ name: 'value_name', category: 'variables', line: 2, column: 1 }],
    },
    {
        file: 'source.ts',
        language: 'typescript',
        source: 'const _ = 1;\nclass Book { #value = 1; ["computed"] = 2; }\n',
        expected: [
            { name: 'Book', category: 'classes', line: 2, column: 7 },
            { name: 'value', category: 'properties', line: 2, column: 14 },
        ],
    },
    {
        file: 'source.swift',
        language: 'swift',
        source: `let \`class\` = 1
let _ = 2
func \`repeat\`(\`default\`: Int) {}
`,
        expected: [
            { name: 'class', category: 'constants', line: 1, column: 5 },
            { name: 'repeat', category: 'functions', line: 3, column: 6 },
            { name: 'default', category: 'parameters', line: 3, column: 15 },
        ],
    },
] as const;
