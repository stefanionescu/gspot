export const ENVIRONMENT_DEFAULT_RULE = 'environment-default';
export const ENVIRONMENT_READ_LANGUAGES = ['javascript', 'typescript', 'python', 'vue', 'svelte', 'astro'] as const;
export const ENV_KEY_LINE = /^(?:#\s*)?(?:export )?(?<key>[A-Z][A-Z0-9_]*)=/u;
export const GITLEAKS_FILES_MODE = 'dir';
export const GITLEAKS_GIT_MODE = 'git';
export const GITLEAKS_IGNORE_FILE = '.gitleaksignore';
export const GITLEAKS_IGNORE_FINDING = {
    file: '',
    message: `Gitleaks drops the secrets that ${GITLEAKS_IGNORE_FILE} lists, and the file gives no reason for them.`,
    help: `Rotate each real key. For each sample key in ${GITLEAKS_IGNORE_FILE}, run gspot ignore '<check>' --rule '<gitleaks-rule-id>' --paths '<path>' --reason "<why>" once with secrets/gitleaks-staged and once with secrets/gitleaks-pushed. Then delete ${GITLEAKS_IGNORE_FILE}.`,
    fixable: false,
} as const;
export const GITLEAKS_LOG_FLAG = '--log-opts';
export const GITLEAKS_LOG_OPTIONS = '--diff-merges=separate';
export const GITLEAKS_STAGED_FLAG = '--staged';
export const GIT_ATTRIBUTE_SOURCE_VARIABLE = 'GIT_ATTR_SOURCE';
export const GIT_EMPTY_TREE_ARGUMENTS = ['hash-object', '-t', 'tree', '/dev/null'] as const;
export const MISSING_KEY_RULE = 'missing-key';
export const ROOT_PLACEHOLDER = '{root}';
export const SECRET_KEY_NAME = /(?:TOKEN|SECRET|KEY|PASSWORD)/u;
