import { GOOGLE_PYPROJECT } from '#tests/config/setup/languages.ts';

// arithmetic module
export const ARITHMETIC_MODULE = `"""Arithmetic examples used by these tests."""

def double(value: int) -> int:
    """Double a number.

    Args:
        value: The number.

    Returns:
        Twice the number.

    """
    return value * 2

def triple(value: int) -> int:
    """Triple a number.

    Args:
        value: The number.

    Returns:
        Three times the number.

    """
    return value * 3
`;

// ruff
export const HARDCODED_PYTHON_SECRET = `"""Application settings."""

SECRET_KEY = "development"
`;
export const PYTEST_SAMPLE = `"""Sample declarations."""

import pytest


@pytest.fixture()
def example() -> int:
    """Provide a reusable value."""
    return 1
`;
export const PYTHON_ASSERTION = `"""An assertion example."""

assert True
`;
export const RUFF_FORMAT_CASES = [
    { scope: '', path: 'sample.py', source: 'VALUE = "example"\n', formatted: "VALUE = 'example'\n" },
    { scope: 'app', path: 'app/sample.py', source: "VALUE = 'example'\n", formatted: 'VALUE = "example"\n' },
] as const;
export const RUFF_FORMAT_SETTINGS = {
    scopes: [{ path: 'app' }],
    tables: `[format]
quotes = "single"

[scope.format]
quotes = "double"
`,
} as const;
export const RUFF_PARAMETER_LIMIT_CASE = {
    language: 'python',
    file: 'example.py',
    source: `"""Parameter-limit samples."""


def _seven(value0: int, value1: int, value2: int, value3: int, value4: int, value5: int, value6: int) -> int:
    return value0 + value1 + value2 + value3 + value4 + value5 + value6


def _eight(
    value0: int,
    value1: int,
    value2: int,
    value3: int,
    value4: int,
    value5: int,
    value6: int,
    value7: int,
) -> int:
    return value0 + value1 + value2 + value3 + value4 + value5 + value6 + value7
`,
    finding: { line: 8, rule: 'PLR0913' },
} as const;
export const RUFF_SANDBOX = {
    configurations: ['python', 'pytest'],
    level: 'all',
    files: {},
} as const;
export const RUFF_SUPPRESSIONS = [
    { source: 'import os # noqa: F401\n', suppressed: true, directive: true },
    { source: 'import os # NOQA: F401\n', suppressed: true, directive: true },
    { source: 'import os # Example noqa: F401\n', suppressed: false, directive: false },
    { source: 'import os # Example # noqa: F401\n', suppressed: true, directive: true },
    { source: 'import os # noqa-unknown: F401\n', suppressed: false, directive: false },
    { source: 'import os # noqa: F401 # reason: External import.\n', suppressed: true, directive: true },
    { source: '# ruff: noqa: F401\nimport os\n', suppressed: true, directive: true },
    { source: '# ruff: NoQa: F401\nimport os\n', suppressed: true, directive: true },
    { source: '# flake8: noqa: F401\nimport os\n', suppressed: true, directive: true },
    { source: '# Example # ruff: noqa: F401\nimport os\n', suppressed: true, directive: true },
    { source: 'import os # ruff: noqa: F401\n', suppressed: false, directive: false },
    { source: '# RUFF: NOQA: F401\nimport os\n', suppressed: false, directive: false },
    { source: '# noqa: F401\nimport os\n', suppressed: false, directive: true },
    { source: 'import os # noqa: F821\n', suppressed: false, directive: true },
] as const;
export const VERSION_SOURCE = `"""Annotation examples."""

from typing import List, Optional


def retain(values: Optional[List[int]]) -> Optional[List[int]]:
    """Keep the supplied values."""
    return values
`;
export const RUFF_VERSION_CASES = [
    { scope: '', requires: '>=3.8,<4', rules: ['FA100', 'FA100', 'FA100', 'FA100'], fixed: VERSION_SOURCE },
    {
        scope: 'legacy',
        requires: '==3.9.*',
        rules: ['UP035', 'FA100', 'UP006', 'FA100', 'UP006'],
        fixed: VERSION_SOURCE,
    },
    {
        scope: 'modern',
        requires: '~=3.10',
        rules: ['UP035', 'UP045', 'UP006', 'UP045', 'UP006'],
        fixed: VERSION_SOURCE.replaceAll('Optional[List[int]]', 'list[int] | None'),
    },
] as const;
export const SUPPRESSED_SIDE_EFFECT_IMPORT = `import readline

VALUE = 1  # noqa: E501
`;
export const TEST_FILE_ASSERTION = `"""Check a value."""

assert 1 + 1 == 2
`;
export const UNUSED_IMPORT_SOURCE = `"""An example module."""

import math

TOTAL: int = "one"
`;

// ignores with exclusions
export const EXCLUSION_IGNORE_SAMPLE = {
    tables: `[[ignore]]
paths = ["lib/**", "!lib/keep.py"]
reason = "The library copies an upstream package."

[[ignore]]
check = "python/ruff"
rule = "F401"
paths = ["src/**", "!src/keep.py"]
reason = "The sources import modules for their side effects."
`,
    files: {
        'lib/drop.py': UNUSED_IMPORT_SOURCE,
        'lib/keep.py': UNUSED_IMPORT_SOURCE,
        'src/drop.py': UNUSED_IMPORT_SOURCE,
        'src/keep.py': UNUSED_IMPORT_SOURCE,
    },
    findings: [
        { check: 'python/ruff', file: 'lib/keep.py', line: 3, rule: 'F401' },
        { check: 'python/ruff', file: 'src/keep.py', line: 3, rule: 'F401' },
        { check: 'python/basedpyright', file: 'lib/keep.py', line: 5, rule: 'reportAssignmentType' },
        { check: 'python/basedpyright', file: 'src/drop.py', line: 5, rule: 'reportAssignmentType' },
        { check: 'python/basedpyright', file: 'src/keep.py', line: 5, rule: 'reportAssignmentType' },
    ],
} as const;

// pydoclint
export const ARITHMETIC_MODULE_PATH = 'example/math.py';
export const DOCSTRING_MODULES = {
    'google.py': `def double(value: int) -> int:
    """Double a number.

    Args:
        amount: The number.

    Returns:
        Twice the number.
    """
    return value * 2
`,
    'numpy.py': `EXAMPLE = """
Args:
"""

def double(value: int) -> int:
    """Double a number.

    Parameters
    ----------
    amount
        The number.

    Returns
    -------
    The doubled number.
    """
    return value * 2
`,
} as const;
export const PYTHON_SANDBOX = {
    configurations: ['python'],
    files: {
        'pyproject.toml': GOOGLE_PYPROJECT,
        'example/__init__.py': '"""The test package."""\n',
        [ARITHMETIC_MODULE_PATH]: ARITHMETIC_MODULE,
    },
} as const;

// pytest
export const ARITHMETIC_TESTS = `"""Tests of the arithmetic."""

from example.math import double, triple

def test_multiplication() -> None:
    """Both functions multiply."""
    assert double(2) == 4
    assert triple(2) == 6
`;
// The support module holds a line that no test runs, so the coverage minimum of 100 passes only when it is omitted.
export const BRACKET_SCOPE_FILES = {
    'sites/[brand]/support/values.py': 'def unused():\n    return 1\n',
    'sites/[brand]/test_brand.py': `from support.values import unused


def test_brand():
    assert unused is not None
`,
} as const;
export const PRICING_TESTS = `from pricing import gross, net


def test_net():
    assert net(2) == 2
`;
export const PYTEST_COVERAGE_LIMIT_CASES = [
    {
        limit: 80,
        coverage: '[coverage]\nmin_line_percent = 80\n',
        code: 2,
        result: { status: 'missing', coverage: undefined },
    },
    {
        limit: 0,
        coverage:
            '[coverage]\nmin_line_percent = { value = 0, reason = "This test checks execution without coverage collection." }\n',
        code: 0,
        result: { status: 'passed', coverage: false },
    },
] as const;
export const PYTEST_PYPROJECT = `[project]
name = "example"
version = "1.0.0"
requires-python = ">=3.12"
dependencies = ["pytest==9.1.1", "pytest-cov==7.1.0"]

[tool.pytest.ini_options]
pythonpath = ["."]
`;
export const PYTEST_SANDBOX = {
    configurations: ['python', 'pytest', 'naming'],
    files: {
        'pyproject.toml': PYTEST_PYPROJECT,
        'example/__init__.py': '"""The package."""\n',
        'example/math.py': ARITHMETIC_MODULE,
        'tests/__init__.py': '"""Arithmetic tests."""\n',
        'tests/test_math.py': ARITHMETIC_TESTS,
    },
} as const;

// python index
export const PYTHON_INDEX_CREDENTIALS = { user: 'gspot', password: 'synthetic-uv-password' } as const;
export const UV_RELEASE_CUTOFF_LINE = /^exclude-newer = .*$/mu;
export const ZIP_FILE_OPTIONS = {
    regular: { os: 3, attrs: 0o10_0644 * 0x1_00_00 },
    executable: { os: 3, attrs: 0o10_0755 * 0x1_00_00 },
} as const;

// python installer
export const AUTHORED_PYTHON_PROJECT = `[project]
name = "authored"
version = "1.0.0"
requires-python = ">=3.10"
dependencies = []

[project.optional-dependencies]
local = ["local-extra"]

[tool.uv]
package = false

[tool.uv.sources]
local-extra = { path = "wheels/local_extra-1.0.0-py3-none-any.whl" }
`;
export const UV_LOCK_PROJECT = `[project]
name = "example"
version = "1.0.0"
requires-python = ">=3.10"
dependencies = []
`;

// vulture
export const UNUSED_FUNCTION = `

def never_called(value: int) -> int:
    """Triple a number."""
    return value * 3
`;
export const USED_SOURCE = `"""Totals."""


def double(value: int) -> int:
    """Double a number."""
    return value * 2


print(double(2))
`;
