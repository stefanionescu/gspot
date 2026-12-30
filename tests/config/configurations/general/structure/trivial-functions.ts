// accessors
export const ACCESSOR_DECLARATIONS = `class A {
    init() {}
    var value: Int {
        get { return 1 }
        set { save(newValue) }
    }
    @MainActor func method() { return }
    func outer() {
        func inner() { one(); two(); three() }
        let f = { x in x + 1 }
    }
}`;
const TWO_STATEMENT_ADVICE = 'The threshold is 2. Inline a wrapper. Keep shared decisions and required entry points.';
export const ACCESSOR_FINDINGS = [
    { line: 4, message: `getter of value has 1 statement. ${TWO_STATEMENT_ADVICE}` },
    { line: 5, message: `setter of value has 1 statement. ${TWO_STATEMENT_ADVICE}` },
    { line: 7, message: `method has 1 statement. ${TWO_STATEMENT_ADVICE}` },
] as const;
const SWIFT_ACCESSORS = `struct A {
    var x: Int { 1 }
    var y = 0 {
        willSet { save(newValue) }
        didSet { save(oldValue) }
    }
    subscript(i: Int) -> Int {
        get { 1 }
        set { save(newValue) }
    }
}`;
const TOTAL_MESSAGE = `total has 1 statement. ${TWO_STATEMENT_ADVICE}`;

// python functions
export const NESTED_PYTHON_FUNCTIONS = `class A:
    @decorator
    def method(self):
        return 1
def outer():
    def inner():
        one()
        two()
        three()
    return lambda x: x
def flow(x):
    if x:
        one()
        two()
HANDLERS = {"one": lambda: 1, "two": lambda: 2}
`;
export const PYTHON_ENTRY_POINTS = `import typing

class Reader(typing.Protocol):
    def read(self) -> str: ...

class Store:
    def __init__(self, name): self.name = name
    def _forward(self): return load()

class TestStore:
    def test_reads(self): assert load()

def test_total(): assert total() == 1
def _private(): return total()
`;
export const PYTHON_INTERFACES = `from abc import ABC, abstractmethod
from typing import Protocol, overload

class Reader(Protocol):
    def read(self) -> bytes: ...

class Store(ABC):
    @abstractmethod
    def save(self) -> None:
        pass

class Sized:
    @property
    def size(self) -> int:
        return self._size
    @size.setter
    def size(self, value: int) -> None:
        self._size = value
    def hook(self) -> None:
        """Subclasses run their own code here."""
@overload
def parse(value: str) -> str: ...
@overload
def parse(value: int) -> int: ...
def parse(value):
    return value
`;
export const SAME_NAME_FORWARDER = `def is_allowed(value):
    return value is not None and value > 0

class Gate:
    def is_allowed(self, value):
        return policy.check(value)

left = is_allowed(1)
right = is_allowed(2)
`;
export const SHARED_PYTHON_DECISION = `def is_allowed(value):
    return value is not None and value > 0

def _load(value):
    return read(value)

left = is_allowed(1)
right = is_allowed(_load(2))
`;

// trivial functions
export const BASH_MAIN_CASES = [
    [
        'a main of two statements beside a helper of two',
        'greet() { echo hello; echo world; }\nmain() { greet; greet; }\n',
    ],
    ['a main of two statements as the only function', 'main() { echo hello; echo world; }\n'],
] as const;
export const CALLER_CASES = [
    {
        language: 'python',
        definition: 'shared.py',
        source: 'def total():\n    return 1\n',
        callers: {
            'first.py': `from shared import total

VALUE = total()
`,
            'second.py': `from shared import total

OTHER = total() + 1
`,
        },
        message: TOTAL_MESSAGE,
    },
    {
        language: 'swift',
        definition: 'Shared.swift',
        source: `func total() -> Int {
    return 1
}
`,
        callers: { 'First.swift': 'let value = total()\n', 'Second.swift': 'let other = total() + 1\n' },
        message: TOTAL_MESSAGE,
    },
    {
        language: 'bash',
        definition: 'shared.sh',
        source: `total() {
  echo 1
}
`,
        callers: {
            'run.sh': `. ./shared.sh
total
trap total EXIT
`,
        },
        message: TOTAL_MESSAGE,
    },
] as const;
export const STATEMENT_COUNT_CASES = [
    [
        'python',
        `def example():
    """Contract."""
    work()
    work()
`,
    ],
    ['swift', 'func example() { /* comment */ work(); work() }'],
    [
        'bash',
        `example() { # comment
echo value; echo value
}`,
    ],
] as const;
export const TRIVIAL_FILES = [
    {
        name: 'a Python file of imports and aliases',
        language: 'python',
        file: 'example.py',
        source: `from other import value
alias = value
__all__ = ["alias"]
`,
        expected: ['trivial-file'],
    },
    {
        name: 'a Python file with a wrapper function',
        language: 'python',
        file: 'example.py',
        source: `from other import alias
def wrapper():
    return alias()
`,
        expected: ['trivial-function'],
    },
    {
        name: 'a Swift file of an import and a type alias',
        language: 'swift',
        file: 'example.swift',
        source: 'import Foundation\ntypealias Name = String\n',
        expected: ['trivial-file'],
    },
    {
        name: 'a Swift file with a wrapper function',
        language: 'swift',
        file: 'example.swift',
        source: 'struct Wrapper { func value() { return original() } }',
        expected: ['trivial-function'],
    },
    {
        name: 'a Bash file that only sources another script',
        language: 'bash',
        file: 'example.sh',
        source: 'source ./other.sh\n',
        expected: ['trivial-file'],
    },
    {
        name: 'a Bash file with a wrapper function',
        language: 'bash',
        file: 'example.sh',
        source: 'source ./other.sh\nwrapper() { original; }',
        expected: ['trivial-function'],
    },
    {
        name: 'a Python package with a marker comment and a docstring',
        language: 'python',
        file: '__init__.py',
        source: '# Package marker\n"""Package documentation."""\n',
        expected: [],
    },
    {
        name: 'a Python package docstring before an import',
        language: 'python',
        file: '__init__.py',
        source: '"""Package documentation."""\nfrom other import alias\n',
        expected: ['trivial-file'],
    },
] as const;
export const TRIVIAL_FUNCTION_CASES = [
    {
        name: 'switch expression',
        source: `import Foundation

private func label(_ count: Int) -> String {
    switch count {
    case 0:
        "none"
    case 1:
        "one"
    default:
        "many"
    }
}

/// The label of a pair.
func pairLabel() -> String {
    let text = label(2)
    return text + "!"
}
`,
        lines: [15],
    },
    {
        name: 'negated call',
        source: `import Foundation

/// Whether a name is new.
func isNew(_ name: String) -> Bool {
    !["a", "b"].contains(name)
}
`,
        lines: [4],
    },
    {
        name: 'implicit getters, property readers, and subscript accessors',
        source: SWIFT_ACCESSORS,
        lines: [2, 4, 5, 8, 9],
    },
    {
        name: 'closures in a dictionary literal',
        source: `import Foundation

let handlers: [String: () -> Int] = [
    "one": { 1 },
    "two": { 2 },
]
`,
        lines: [],
    },
] as const;
