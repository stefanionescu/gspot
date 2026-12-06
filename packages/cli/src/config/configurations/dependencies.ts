import type { RuleExplanations } from '#cli/types/tools.ts';
import { SYNTAX_EXPLANATIONS } from '#cli/config/configurations/shared.ts';

// checks
export const DEPENDENCY_RULES = {
    packageManagerPin: 'package-manager-pin',
    staleLockfile: 'stale-lockfile',
    host: 'host',
    foreignLockfile: 'foreign-lockfile',
} as const;
export const DOWNLOAD_PROTOCOLS: ReadonlySet<string> = new Set([
    'http:',
    'https:',
    'git:',
    'git+http:',
    'git+https:',
    'git+ssh:',
]);
export const LOCKFILE_EXPLANATIONS = {
    [DEPENDENCY_RULES.host]: {
        description: 'Each download URL of a JavaScript lockfile uses HTTPS and a host of `allowed_registries`.',
        why: 'A package from another host, or over plain HTTP, can differ from the package the team reviewed.',
        fix: 'Install the package from an allowed registry, or add its host to `dependencies.allowed_registries`.',
        example: 'A `resolved` URL that starts with `http://` reports `host`.',
    },
    [DEPENDENCY_RULES.foreignLockfile]: {
        description: 'A scope holds the lockfile of one JavaScript package manager.',
        why: 'Each package manager reads only its own lockfile, so two lockfiles record two dependency trees.',
        fix: 'Keep the lockfile of the package manager that the scope uses, and delete the others.',
        example: '`package-lock.json` beside `pnpm-lock.yaml` reports `foreign-lockfile`.',
    },
} as const satisfies RuleExplanations;
export const LOCKFILE_KEY_SUFFIX = /^["']?:[ \t]*(?:\r?\n|$)/u;
export const LOCKFILE_UPDATE_COMMANDS = {
    'bun.lock': 'bun install',
    'package-lock.json': 'npm install',
    'pnpm-lock.yaml': 'pnpm install',
} as const;
// A pnpm importer lists no peer dependencies, so neither side of the stale-lockfile comparison counts them.
export const LOCKFILE_WITHOUT_PEERS = 'pnpm-lock.yaml';
export const NPM_TOOL_PREFIX = 'npm:';
export const PACKAGE_MANAGER_PIN_EXPLANATIONS = {
    [DEPENDENCY_RULES.packageManagerPin]: {
        description: '`packageManager` in `package.json` names the version of the package manager that mise pins.',
        why: 'CI installs the version that `packageManager` names, so another local version can write another lockfile.',
        fix: 'Change `packageManager` or the mise pin, so that both name one version.',
        example: '`"packageManager": "pnpm@9.1.0"` beside a mise pin of pnpm 9.4.0 reports `package-manager-pin`.',
    },
    ...SYNTAX_EXPLANATIONS,
} as const satisfies RuleExplanations;
export const UNBUNDLED_PACKAGE_MANAGERS: readonly string[] = ['pnpm', 'yarn', 'bun'];

// generated config
export const OSV_SCANNER_CHECK = 'dependencies/osv-scanner';
export const OSV_SCANNER_NOTES = [
    '# This file stops OSV-Scanner from reading an osv-scanner.toml next to a lockfile.',
    '# Accept a vulnerability with gspot ignore dependencies/osv-scanner --rule \'<advisory-id>\' --reason "<why>".',
];
export const SCANNER_KEY = ['install', 'security', 'scanner'] as const;
