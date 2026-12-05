import type { RuleExplanations } from '#cli/types/tools.ts';
import { BASH_FORM_MESSAGES } from '#cli/config/configurations/bash/safety.ts';

export const ACTION_FILES = ['action.yml', 'action.yaml'];
export const ENCODED_DOLLAR_SUFFIX = /24$/u;
export const FLOATING_RUNNER = /-latest$/u;
export const GITHUB_FOLDER = '.github/';
export const PULL_REQUEST_TRIGGERS: ReadonlySet<string> = new Set(['pull_request', 'pull_request_target']);
export const SECRET_EXPRESSION = /\$\{\{[^}]*\bsecrets\./u;
export const SELF_REFERENCE_PREFIX = '$/';
export const SELF_REPOSITORY_MARKER = /^(\s*["']?)(\$|\\x24|\\u0024|\\U00000024)/u;
export const TEST_RETRY_ACTIONS = ['nick-fields/retry', 'Wandalen/wretry.action'];
export const TEST_RETRY_FLAGS = {
    bun: ['--retry'],
    gotestsum: ['--rerun-fails'],
    mocha: ['--retries'],
    nextest: ['--retries'],
    playwright: ['--retries'],
    pytest: ['--reruns'],
    vitest: ['--retry'],
} as const;
export const UPLOAD_ARTIFACT_ACTION = 'actions/upload-artifact@';
export const WORKFLOW_EXPRESSION = '${{';
export const WORKFLOW_SHAPE_MESSAGES = {
    timeout: 'This job has no `timeout-minutes`.',
    latestRunner: 'Pin a runner image, such as `ubuntu-24.04`.',
    continueOnError: 'Put a reason comment above this `continue-on-error`.',
    runExpression: 'Pass this expression through the `env` of the step, and read it as a quoted shell variable.',
    pullRequestConcurrency: 'This workflow runs for pull requests. Add a `concurrency` group keyed by the ref.',
    cancelOutsidePullRequests: `This workflow also runs outside pull requests, so \`cancel-in-progress: true\` cancels those runs. Set it to \`${WORKFLOW_EXPRESSION} github.event_name == 'pull_request' }}\`.`,
    retention: 'Set `retention-days` on this `upload-artifact` step.',
    testRetry: 'A test that passes only on a retry has a bug. Remove the retry and fix the test.',
    downloadRun: BASH_FORM_MESSAGES['curl-pipe-shell'],
    workflowSecret: 'Move this secret into the `env` of the step that needs it.',
} as const;
export const WORKFLOW_SHAPE_RULES = {
    timeout: 'job-timeout',
    latestRunner: 'latest-runner',
    continueOnError: 'continue-on-error',
    runExpression: 'run-expression',
    pullRequestConcurrency: 'pull-request-concurrency',
    cancelOutsidePullRequests: 'cancel-outside-pull-requests',
    retention: 'artifact-retention',
    testRetry: 'test-retry',
    downloadRun: 'curl-pipe-shell',
    workflowSecret: 'workflow-secret-env',
} as const;
export const WORKFLOW_SHAPE_EXPLANATIONS = {
    [WORKFLOW_SHAPE_RULES.timeout]: {
        description: 'Each job that runs steps sets `timeout-minutes`.',
        why: 'A hung job otherwise runs for six hours and holds a runner.',
        fix: 'Set `timeout-minutes` on the job.',
        example: 'A `test` job without `timeout-minutes` reports `job-timeout`.',
    },
    [WORKFLOW_SHAPE_RULES.latestRunner]: {
        description: 'No job runs on a `-latest` runner image.',
        why: 'GitHub moves `-latest` to a new image, which changes the tools of every job at once.',
        fix: WORKFLOW_SHAPE_MESSAGES.latestRunner,
        example: '`runs-on: ubuntu-latest` reports `latest-runner`.',
    },
    [WORKFLOW_SHAPE_RULES.continueOnError]: {
        description: 'A comment above each `continue-on-error` says why the failure is allowed.',
        why: 'A step that may fail hides real failures unless the reason is clear.',
        fix: WORKFLOW_SHAPE_MESSAGES.continueOnError,
        example: '`continue-on-error: true` with no comment line above it reports `continue-on-error`.',
    },
    [WORKFLOW_SHAPE_RULES.runExpression]: {
        description: 'No `run:` script holds a GitHub Actions expression.',
        why: 'The runner pastes the value into the script before the shell reads it, so a crafted value runs as code.',
        fix: WORKFLOW_SHAPE_MESSAGES.runExpression,
        example: 'A `run:` line that inserts `github.head_ref` through an expression reports `run-expression`.',
    },
    [WORKFLOW_SHAPE_RULES.pullRequestConcurrency]: {
        description: 'A workflow that runs for pull requests has a `concurrency` group.',
        why: 'Without one, each push to a pull request starts another run, and the older runs keep their runners.',
        fix: 'Add a top-level `concurrency` group whose key includes the ref.',
        example: 'A workflow `on: pull_request` without `concurrency` reports `pull-request-concurrency`.',
    },
    [WORKFLOW_SHAPE_RULES.cancelOutsidePullRequests]: {
        description: 'A workflow that also runs outside pull requests cancels only its pull request runs.',
        why: 'A cancelled run of the default branch leaves its commit without a result, so nobody sees which commit failed.',
        fix: WORKFLOW_SHAPE_MESSAGES.cancelOutsidePullRequests,
        example: '`on: [push, pull_request]` with `cancel-in-progress: true` reports `cancel-outside-pull-requests`.',
    },
    [WORKFLOW_SHAPE_RULES.retention]: {
        description: 'Each `actions/upload-artifact` step sets `retention-days`.',
        why: 'Artifacts otherwise stay for the default of the repository and use its storage.',
        fix: WORKFLOW_SHAPE_MESSAGES.retention,
        example: 'An `upload-artifact` step with only `name` and `path` reports `artifact-retention`.',
    },
    [WORKFLOW_SHAPE_RULES.testRetry]: {
        description: 'No step retries a test, through a test runner flag or a retry action.',
        why: 'A retry turns a flaky test into a pass, so the bug behind it stays in the code.',
        fix: WORKFLOW_SHAPE_MESSAGES.testRetry,
        example: 'A `run:` line `npx vitest run --retry 2` reports `test-retry`.',
    },
    [WORKFLOW_SHAPE_RULES.downloadRun]: {
        description: 'No `run:` script pipes a download into a shell.',
        why: 'The runner holds the secrets of the job, and nobody can read a script that runs as it downloads.',
        fix: WORKFLOW_SHAPE_MESSAGES.downloadRun,
        example: 'A `run:` line `curl -fsSL https://example.com/install.sh | bash` reports `curl-pipe-shell`.',
    },
    [WORKFLOW_SHAPE_RULES.workflowSecret]: {
        description: 'The top-level `env` of a workflow holds no secret.',
        why: 'Every step of every job reads that `env`, actions from other publishers included.',
        fix: WORKFLOW_SHAPE_MESSAGES.workflowSecret,
        example: 'A top-level `env` key `TOKEN` set to a `secrets` expression reports `workflow-secret-env`.',
    },
} as const satisfies RuleExplanations;
