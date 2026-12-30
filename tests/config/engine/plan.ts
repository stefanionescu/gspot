import { APP_PYPROJECT } from '#tests/config/setup/languages.ts';
import { NPM_CHECK_IGNORES } from '#tests/config/setup/configurations.ts';

// check plan
export const EVERY_PATH_IGNORE_TABLES = `[[ignore]]
paths = ["**"]
reason = "The repository holds copied notes only."
`;
export const NOTES_IGNORE_TABLES = `[[ignore]]
paths = ["notes.md"]
reason = "The notes quote audit findings."
`;
export const SCOPE_WIDE_IGNORE_CASES = [
    { paths: ['api/**'], ignored: true },
    { paths: ['api'], ignored: true },
    { paths: ['api/**', '!api/app/**'], ignored: false },
] as const;

// check skips
const NEXT_INTL_PACKAGE = '{"dependencies":{"next-intl":"4.8.3"}}';
export const NEXT_INTL_PROJECTS = [
    {
        name: 'root project',
        scope: '',
        files: { 'package.json': NEXT_INTL_PACKAGE },
        selected: true,
    },
    {
        name: 'unrelated child project',
        scope: '',
        files: { 'app/package.json': NEXT_INTL_PACKAGE },
        selected: false,
    },
] as const;
export const SEMGREP_SETTINGS = '[security]\nsemgrep_rules = ["rules.yml"]\n';

// check tools
const PYTHON_APP_FILES = {
    'app.py': 'value = 1\n',
    'pyproject.toml': APP_PYPROJECT,
} as const;
export const NODE_REQUIREMENTS = [
    {
        name: 'Python with npm schema peers under mise',
        tables: '',
        configurations: ['python'],
        files: PYTHON_APP_FILES,
        needs: ['node', 'ruff'],
        skips: [],
    },
    {
        name: 'Python with only mise tools',
        tables: `${NPM_CHECK_IGNORES}[[ignore]]
check = "python/basedpyright"
reason = "This sandbox exercises Python without the npm type checker."
[[ignore]]
check = "licenses/allowed"
reason = "This sandbox exercises native tools without the license scanner."
`,
        configurations: ['python'],
        files: PYTHON_APP_FILES,
        needs: ['ruff'],
        skips: ['node', 'eslint', 'typescript'],
    },
] as const;

// file selection
export const COVERED_PUT_BACK_SAMPLE = {
    tables: `[[ignore]]
check = "structure/long-files"
paths = ["src/**", "!src/kept.py"]
reason = "The generator writes these modules."

[[ignore]]
check = "structure/long-files"
paths = ["src/kept.py"]
reason = "The kept module copies an upstream file."
`,
    files: { 'src/generated.py': 'VALUE = 1\n', 'src/kept.py': 'VALUE = 1\n' },
    plannedChecks: [{ files: [], skip: 'ignore' }],
} as const;
export const OPENAPI_GENERATOR_SETTINGS = `configurations = []
[[scope]]
path = "api"
configurations = ["openapi"]
[scope.openapi]
document = "openapi.json"
generate_command = ["bun", "generate.ts"]
`;
export const PROJECT_PATH_IGNORES = [
    {
        name: 'a deleted ignored input',
        changed: ['api/ignored.ts'],
        present: false,
        check: 'typescript/tsc',
        rule: undefined,
        files: [],
    },
    {
        name: 'a changed ignored input',
        changed: ['api/ignored.ts'],
        present: true,
        check: 'typescript/tsc',
        rule: undefined,
        files: [],
    },
    {
        name: 'an ignored and an owned input',
        changed: ['api/ignored.ts', 'api/kept.ts'],
        present: true,
        check: 'typescript/tsc',
        rule: undefined,
        files: ['api/kept.ts'],
    },
    {
        name: 'a rule-specific ignore',
        changed: ['api/ignored.ts'],
        present: true,
        check: 'typescript/tsc',
        rule: 'sample',
        files: ['api/ignored.ts', 'api/kept.ts'],
    },
    {
        name: 'another check\u{2019}s path ignore',
        changed: ['api/ignored.ts'],
        present: true,
        check: 'json/v8r',
        rule: undefined,
        files: ['api/ignored.ts', 'api/kept.ts'],
    },
] as const;

// file triggers
export const DOCS_SCOPE_SETTINGS = `configurations = ["docs"]
[[scope]]
path = "api"

configurations = ["docs"]
[[ignore]]
check = "docs/lychee"
paths = ["api/ignored/**"]
reason = "These pages are evaluated only after the documentation build."
`;
export const LAST_FILE_CHANGES = [
    ['delete', 'staged'],
    ['rename', 'changed'],
];

// test scopes
export const VITEST_SCOPES = `configurations = ["vitest"]

[[scope]]
path = "a"
configurations = ["vitest"]

[[scope]]
path = "b"
configurations = ["vitest"]
`;

// typescript scopes
export const TSC_PUSH_OPTIONS = { stage: 'push' as const, only: ['typescript/tsc'] };
export const TWO_SCOPES_SETTINGS = `configurations = []
[[scope]]
path = "api"
configurations = []
[[scope]]
path = "web"
configurations = []
`;
export const TYPESCRIPT_SCOPES_SETTINGS = TWO_SCOPES_SETTINGS.replace(
    'configurations = []',
    'configurations = ["typescript"]',
);
