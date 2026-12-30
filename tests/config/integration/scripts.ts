import cli from '#cli-package' with { type: 'json' };
import plugin from '#eslint-plugin-package' with { type: 'json' };

// release commands
export const CLI_REF = `refs/tags/v${cli.version}`;
export const CLI_TAG = `v${cli.version}`;
export const PLUGIN_REF = `refs/tags/eslint-plugin-v${plugin.version}`;
export const PREVIOUS_COMMIT = '2'.repeat(40);
export const TEST_COMMIT = '1'.repeat(40);
export const RELEASE_COMMANDS = {
    branch: 'git branch --show-current',
    status: 'git status --porcelain',
    head: 'git rev-parse --verify HEAD',
    tests: `gh run list --workflow tests.yml --commit ${TEST_COMMIT} --event workflow_dispatch --limit 1 --json conclusion --jq .[0].conclusion`,
    gspot: `gh run list --workflow gspot.yml --commit ${TEST_COMMIT} --limit 1 --json conclusion --jq .[0].conclusion`,
    plugin: `npm view ${plugin.name} versions --json`,
    cli: `npm view ${cli.name} versions --json`,
    stagedPlugin: `npm stage list ${plugin.name} --json`,
    stagedCli: `npm stage list ${cli.name} --json`,
    pluginRef: `git for-each-ref --format=%(refname) ${PLUGIN_REF}`,
    cliRef: `git for-each-ref --format=%(refname) ${CLI_REF}`,
    pluginTarget: `git rev-parse --verify ${PLUGIN_REF}^{commit}`,
    cliTarget: `git rev-parse --verify ${CLI_REF}^{commit}`,
    pluginRemote: `git ls-remote --tags origin ${PLUGIN_REF} ${PLUGIN_REF}^{}`,
    cliRemote: `git ls-remote --tags origin ${CLI_REF} ${CLI_REF}^{}`,
    pluginDiff: `git diff --name-only ${PREVIOUS_COMMIT} ${TEST_COMMIT} -- packages/eslint-plugin`,
    releases: 'gh api repos/{owner}/{repo}/releases --paginate --slurp',
    build: 'mise run build',
    push: `git push --atomic origin ${PLUGIN_REF} ${CLI_REF}`,
    publishPlugin: 'npm publish ./packages/eslint-plugin',
    publishCli: 'npm publish ./packages/cli',
    stagePlugin: 'npm stage publish ./packages/eslint-plugin',
    stageCli: 'npm stage publish ./packages/cli',
    create: `gh release create ${CLI_TAG} --verify-tag --title ${CLI_TAG} --notes New checks.`,
    edit: `gh repo edit --description ${cli.description} --homepage ${cli.homepage}`,
};
export const RELEASE_READS = {
    [RELEASE_COMMANDS.branch]: 'main',
    [RELEASE_COMMANDS.status]: '',
    [RELEASE_COMMANDS.head]: TEST_COMMIT,
    [RELEASE_COMMANDS.tests]: 'success',
    [RELEASE_COMMANDS.gspot]: 'success',
    [RELEASE_COMMANDS.plugin]: '["0.0.1"]',
    [RELEASE_COMMANDS.cli]: '["0.0.1"]',
    [RELEASE_COMMANDS.stagedPlugin]: '[]',
    [RELEASE_COMMANDS.stagedCli]: '[]',
    [RELEASE_COMMANDS.pluginRef]: PLUGIN_REF,
    [RELEASE_COMMANDS.cliRef]: CLI_REF,
    [RELEASE_COMMANDS.pluginTarget]: TEST_COMMIT,
    [RELEASE_COMMANDS.cliTarget]: TEST_COMMIT,
    [RELEASE_COMMANDS.pluginRemote]: `${TEST_COMMIT}\t${PLUGIN_REF}`,
    [RELEASE_COMMANDS.cliRemote]: `${TEST_COMMIT}\t${CLI_REF}`,
    [RELEASE_COMMANDS.releases]: '[[]]',
    [RELEASE_COMMANDS.build]: '',
};

// release requests
export const PUBLISH_REQUEST = { name: 'publish', tag: CLI_TAG } as const;
export const RELEASE_REQUEST = {
    name: 'release',
    changelog: `# Changelog

## ${cli.version}

New checks.

## 0.0.1

Old changes.
`,
} as const;
export const STAGE_REQUEST = { name: 'stage', tag: CLI_TAG } as const;

// release state
export const PUBLISHED_PLUGIN = {
    [RELEASE_COMMANDS.plugin]: JSON.stringify([plugin.version]),
    [RELEASE_COMMANDS.pluginTarget]: PREVIOUS_COMMIT,
    [RELEASE_COMMANDS.pluginRemote]: `${TEST_COMMIT}\t${PLUGIN_REF}\n${PREVIOUS_COMMIT}\t${PLUGIN_REF}^{}`,
    [RELEASE_COMMANDS.pluginDiff]: '',
};
export const UNTAGGED = {
    [RELEASE_COMMANDS.pluginRef]: '',
    [RELEASE_COMMANDS.cliRef]: '',
    [RELEASE_COMMANDS.pluginRemote]: '',
    [RELEASE_COMMANDS.cliRemote]: '',
};
