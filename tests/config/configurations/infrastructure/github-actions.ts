export const ACTIONLINT_EXITS = [
    { code: 0, status: 'passed', findings: [] },
    {
        code: 1,
        status: 'failed',
        findings: [{ file: '.github/workflows/caller.yml', rule: 'workflow-call' }],
    },
    { code: 3, status: 'error', findings: [] },
] as const;
export const ACTIONLINT_TOOLS = ['actionlint', 'shellcheck'];
const CALLED_WORKFLOW = '.github/workflows/called.yml';
const CALLED_WORKFLOW_REFERENCES = [
    [`$/${CALLED_WORKFLOW}`, `./${CALLED_WORKFLOW}`],
    [String.raw`"\x24/${CALLED_WORKFLOW}"`, String.raw`"\x2e/${CALLED_WORKFLOW}"`],
    [
        `|- # $comment
          $/${CALLED_WORKFLOW}`,
        `|- # $comment
          ./${CALLED_WORKFLOW}`,
    ],
    ['$/.github/workflows/$called.yml', './.github/workflows/$called.yml'],
] as const;
export const WORKFLOW_SHAPE_CASES = [
    {
        name: 'a literal cancel in a workflow that also runs on push',
        workflow: `on: [push, pull_request]
concurrency:
    group: \${{ github.ref }}
    cancel-in-progress: true
jobs:
    test:
        runs-on: ubuntu-24.04
        timeout-minutes: 10
        steps:
            - run: make test
`,
        findings: [[4, 'cancel-outside-pull-requests']],
    },
    {
        name: 'a cancel limited to pull requests by an expression',
        workflow: `on: [push, pull_request]
concurrency:
    group: \${{ github.ref }}
    cancel-in-progress: \${{ github.event_name == 'pull_request' }}
jobs:
    test:
        runs-on: ubuntu-24.04
        timeout-minutes: 10
        steps:
            - run: make test
`,
        findings: [],
    },
    {
        name: 'a literal cancel in a pull request workflow',
        workflow: `on: pull_request
concurrency:
    group: \${{ github.ref }}
    cancel-in-progress: true
jobs:
    test:
        runs-on: ubuntu-24.04
        timeout-minutes: 10
        steps:
            - run: make test
`,
        findings: [],
    },
    {
        name: 'a literal cancel in a job of a push workflow',
        workflow: `on: push
jobs:
    test:
        runs-on: ubuntu-24.04
        timeout-minutes: 10
        concurrency:
            group: test
            cancel-in-progress: true
        steps:
            - run: make test
`,
        findings: [[8, 'cancel-outside-pull-requests']],
    },
    {
        name: 'test runners with a retry flag and a retry action',
        workflow: `on: push
jobs:
    test:
        runs-on: ubuntu-24.04
        timeout-minutes: 10
        steps:
            - run: npx vitest run --retry 2
            - run: bun test --retry=1
            - run: |
                  uv sync
                  uv run pytest --reruns 3
            - uses: nick-fields/retry@ce71cc2ab81d554ebbe88c79ab5975992d79ba08
              with:
                  command: make test
`,
        findings: [
            [12, 'test-retry'],
            [7, 'test-retry'],
            [8, 'test-retry'],
            [11, 'test-retry'],
        ],
    },
    {
        name: 'commands that retry no test',
        workflow: `on: push
jobs:
    build:
        runs-on: ubuntu-24.04
        timeout-minutes: 10
        steps:
            - run: curl --retry 3 --output tool.tar.gz https://example.com/tool.tar.gz
            - run: bun install
            - run: uv run pytest -q
`,
        findings: [],
    },
];
export const WORKFLOW_TEXT_CASES = [
    ...CALLED_WORKFLOW_REFERENCES.map(([reference, expected]) => ({
        name: `uses ${reference}`,
        path: '.github/workflows/caller.yml',
        before: `on: workflow_dispatch
jobs:
  caller:
    uses: ${reference}
`,
        expected: `on: workflow_dispatch
jobs:
  caller:
    uses: ${expected}
`,
    })),
    {
        name: 'a YAML alias',
        path: '.github/workflows/caller.yml',
        before: `on: workflow_dispatch
env:
  WORKFLOW: &workflow $/${CALLED_WORKFLOW}
jobs:
  caller:
    uses: *workflow
`,
        expected: `on: workflow_dispatch
env:
  WORKFLOW: &workflow ./${CALLED_WORKFLOW}
jobs:
  caller:
    uses: *workflow
`,
    },
    {
        name: 'an unclosed flow sequence',
        path: '.github/workflows/caller.yml',
        before: 'uses: [$/unclosed\n',
        expected: 'uses: [$/unclosed\n',
    },
];
