import { GOOGLE_PYPROJECT } from '#tests/config/setup/languages.ts';

// deptry
export const DEPTRY_SCOPE_PATHS = {
    '': {
        excluded: ['.gspot/tool.py', 'app/main.py', 'app/nested/main.py', 'other/main.py'],
        kept: ['main.py', 'application/main.py'],
    },
    app: { excluded: ['.gspot/tool.py', 'nested/main.py'], kept: ['main.py', 'nestedness/main.py'] },
    'app/nested': { excluded: ['.gspot/tool.py'], kept: ['main.py'] },
    other: { excluded: ['.gspot/tool.py'], kept: ['main.py'] },
} as const;

// function size
// The docstrings of the inner function and class leave outer with five code lines.
export const NESTED_DOCSTRING_FUNCTION = `def outer():
    def inner():
        """Describe the inner function.

        Say more about it.
        """
        return 1

    class Holder:
        """Describe the holder."""

    return inner() + 1
`;
export const PYTHON_FUNCTION_BODIES = `def short():
    """Describe the operation.

    This is documentation.
    """
    return 1

def long():
    text = """first
# this is string content
last"""
    return text
`;

// ignores of every check
export const EVERY_CHECK_IGNORE_TABLES = `[[ignore]]
paths = ["legacy/**", "legacy.md"]
reason = "The legacy code stays as it is."
`;

// ignores with exclusions
export const EXCLUSION_IGNORE_KINDS_TABLES = `[[ignore]]
paths = ["exclusions/lib/**", "!exclusions/lib/keep.py"]
reason = "The library copies an upstream package."

[[ignore]]
check = "python/ruff"
paths = ["exclusions/tools/**", "!exclusions/tools/keep.py"]
reason = "The tools are generated."

[[ignore]]
check = "python/ruff"
rule = "F401"
paths = ["exclusions/src/**", "!exclusions/src/keep.py"]
reason = "The sources import modules for their side effects."
`;

// pip installs
export const REQUIREMENTS_FILE_FINDINGS = [
    { file: 'locked/requirements.txt', line: 1, rule: 'requirements-file' },
    { file: 'locked/requirements/dev.txt', line: 1, rule: 'requirements-file' },
] as const;

// placeholder docstrings
const CLEAN_PYTHON_MODULE = `"""Prices."""


def _rounded(amount: float) -> float:
    """Round to cents, half up."""
    shifted = amount * 100
    whole = int(shifted + 0.5)
    return whole / 100


def total(prices: list[float]) -> float:
    """Add prices and round the sum."""
    summed = sum(prices)
    checked = max(summed, 0.0)
    return _rounded(checked) + _rounded(0.0)


__all__ = ["total"]
`;
export const PLACEHOLDER_DOCSTRING_CASES = [
    {
        check: 'python/placeholder-docstrings',
        files: {
            'example/users.py': `class UserStore:
    """User store."""
    pass
`,
        },
        expected: { file: 'example/users.py', rule: 'placeholder-docstring', line: 1 },
    },
    {
        check: 'python/placeholder-docstrings',
        files: {
            'example/empty.py': `"""A test module."""


def load_orders() -> None:
    """Load orders."""
    first = 1
    second = first
    third = second
    print(third)
`,
        },
        expected: { file: 'example/empty.py', rule: 'placeholder-docstring', line: 4 },
    },
] as const;
export const PYTHON_MODULE_SANDBOX = {
    configurations: ['python'],
    cleanSource: CLEAN_PYTHON_MODULE,
    files: {
        'pyproject.toml': GOOGLE_PYPROJECT,
        'example/__init__.py': '"""The test package."""\n',
        'example/prices.py': CLEAN_PYTHON_MODULE,
    },
} as const;

// pydoclint
export const GOOGLE_DOCSTRING_MODULE = `def double(value: int) -> int:
    """Double it.

    Args:
        wrong: A number.
    """
    return value * 2
`;
export const GOOGLE_RETURNS_SOURCE = `def read_value() -> int:
    """Read the value.

    Returns:
        The value.
    """
    return 1
`;
export const NUMPY_DOCSTRING_MODULE = `def double(value: int) -> int:
    """Double it.

    Parameters
    ----------
    value
        A number.
    """
    return value * 2
`;
export const PYDOCLINT_PROJECT_CASES = [
    {
        name: 'uses the Google setting without project configuration',
        project: '',
        setting: 'google',
        expected: 'google',
    },
    {
        name: 'uses the project Google convention before a NumPy setting',
        project: '[tool.ruff.lint.pydocstyle]\nconvention = "google"\n',
        setting: 'numpy',
        expected: 'google',
    },
    {
        name: 'preserves explicit pydoclint style before either convention',
        project: `[tool.ruff.lint.pydocstyle]
convention = "google"
[tool.pydoclint]
style = "sphinx"
`,
        setting: 'numpy',
        expected: 'sphinx',
    },
    {
        name: 'survives an unrelated pydoclint option',
        project: `[tool.ruff.lint.pydocstyle]
convention = "numpy"
[tool.pydoclint]
skip-checking-raises = true
`,
        setting: 'google',
        expected: 'numpy',
    },
] as const;

// pytest coverage
export const COVERAGE_FLAG = '--cov-config=';
export const COVERAGE_OMISSION_CASES = [
    {
        name: 'omits only Python test patterns',
        tables: 'test_files = ["tests/test_*.py", "**/*.test.*"]\n',
        scopePath: '',
        omitted: ['    tests/test_*.py', ''],
    },
    {
        name: 'of a scope names its test files from the scope folder, where pytest runs',
        tables: `test_files = ["tests/test_*.py", "**/conftest.py"]
[[scope]]
path = "app"
test_files = ["e2e/**"]
`,
        scopePath: 'app',
        omitted: ['    **/conftest.py', '    e2e/**', ''],
    },
    {
        name: 'of a scope whose folder name holds brackets starts each pattern with that folder, a ? for each bracket',
        tables: `test_files = ["**/conftest.py"]
[[scope]]
path = "sites/[brand]"
test_files = ["e2e/**"]
`,
        scopePath: 'sites/[brand]',
        omitted: ['    **/conftest.py', '    **/sites/?brand?/e2e/**', ''],
    },
    {
        name: 'writes a ? for each escaped bracket of a pattern',
        tables: String.raw`test_files = ['sites/\[brand\]/e2e/**']
`,
        scopePath: '',
        omitted: ['    sites/?brand?/e2e/**', ''],
    },
    {
        name: 'drops the backslash of an escape, which coverage reads as a folder separator',
        tables: String.raw`test_files = ['\(app\)/tests/**']
`,
        scopePath: '',
        omitted: ['    (app)/tests/**', ''],
    },
    {
        name: 'writes one line for each choice of a brace list, which coverage does not expand',
        tables: 'test_files = ["tests/{unit,integration}/**", "{a,b}/{c,d}.py"]\n',
        scopePath: '',
        omitted: [
            '    tests/unit/**',
            '    tests/integration/**',
            '    a/c.py',
            '    a/d.py',
            '    b/c.py',
            '    b/d.py',
            '',
        ],
    },
    {
        name: 'omits just the selected test when a negative pattern puts a helper back among source files',
        tables: 'test_files = ["tests/**", "!tests/helpers.py"]\n',
        scopePath: '',
        omitted: ['    tests/test_case.py', ''],
    },
] as const;
export const COVERAGE_PROJECT_FILES = [
    { name: 'generated defaults', files: {}, generated: true },
    { name: '.coveragerc', files: { '.coveragerc': '[run]\nomit = custom/**\n' }, generated: false },
    {
        name: 'pyproject coverage',
        files: { 'pyproject.toml': '[tool.coverage.run]\nomit = ["custom/**"]\n' },
        generated: false,
    },
    { name: 'setup.cfg coverage', files: { 'setup.cfg': '[coverage:run]\nomit = custom/**\n' }, generated: false },
] as const;

// ruff
export const RUFF_RULE_IGNORES = `[[ignore]]
check = "python/ruff"
rule = "D102"
paths = ["**/test_*.py"]
reason = "Samples are documented by their names."
[[ignore]]
check = "python/ruff"
rule = "D103"
paths = ["**/test_*.py"]
reason = "Samples are documented by their names."
`;

// vulture
export const VULTURE_OUTPUT = [
    "app/main.py:1: unused import 'os' (90% confidence)",
    "app/nodes.py:1: unused function 'helper' (60% confidence)",
    "app/nodes.py:3: unreachable code after 'return' (100% confidence)",
    "app/nodes.py:4: unused variable 'value' (60% confidence)",
] as const;
export const VULTURE_SPACED_PATH = {
    files: { 'app/node list.py': 'def helper():\n    return 1\n' },
    output: "app/node list.py:1: unused function 'helper' (60% confidence)",
    command: `gspot ignore python/vulture --paths 'app/node list.py' --reason "<why>"`,
} as const;
