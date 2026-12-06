import { SHEBANG_TAG } from '#cli/config/manifests.ts';
import { SCRIPT_TAG } from '#cli/config/repository/files.ts';
import type { SIZE_LIMITS } from '#cli/config/configurations/shared.ts';
import type { RuleExplanation, RuleExplanations } from '#cli/types/tools.ts';

// function-size check
export const FUNCTION_SIZE_EXPLANATIONS = {
    'function-lines': {
        description: 'A function has at most `limits.bash.max_function_lines` code lines.',
        why: 'A long function does several steps that a reader must keep apart.',
        fix: 'Split the function by the steps it performs.',
        example: 'A function of 60 code lines with a limit of 50 reports `function-lines`.',
    },
    'function-branches': {
        description: 'A function has at most `limits.bash.max_function_branches` branches.',
        why: 'Each branch adds a path that a reader and a test must follow.',
        fix: 'Move the branches of one decision into a function of their own.',
        example: 'A function with 12 `if` and `case` branches with a limit of 10 reports `function-branches`.',
    },
    'block-nesting': {
        description: 'A function nests blocks at most `limits.bash.max_block_nesting` levels deep.',
        why: 'Deep nesting hides which condition a line runs under.',
        fix: 'Return early, or move the inner block into a function of its own.',
        example: 'A `for` inside an `if` inside a `while` inside a `case` with a limit of 3 reports `block-nesting`.',
    },
    'function-assignments': {
        description: 'A function assigns at most `limits.bash.max_function_assignments` variables.',
        why: 'Many assignments mean much state that a reader must track.',
        fix: 'Split the function by the steps it performs, and pass values between them.',
        example: 'A function with 20 assignments with a limit of 15 reports `function-assignments`.',
    },
} as const satisfies Readonly<
    Record<
        Extract<
            (typeof SIZE_LIMITS)[number],
            { limit: 'max_function_lines' | 'max_function_branches' | 'max_block_nesting' | 'max_function_assignments' }
        >['rule'],
        RuleExplanation
    >
>;

// generated config
export const SHELLCHECK_ALL_LEVEL_ON = [
    'add-default-case',
    'avoid-negated-conditions',
    'avoid-nullary-conditions',
    'check-extra-masked-returns',
    'check-set-e-suppressed',
    'check-unassigned-uppercase',
    'deprecate-which',
    'quote-safe-variables',
    'require-double-brackets',
    'require-variable-braces',
    'useless-use-of-cat',
] as const;
export const SHELLCHECK_OPTIONS = [
    ['source-path', 'SCRIPTDIR'],
    ['external-sources', 'true'],
] as const;

// inline-scripts check
export const RUNTIME_EMBEDS = [
    [/\$(?:\w+|\{\w+(?::-[^}\n]*)?\})"?\s+-[ce]\b/u, 'an inline command in an interpreter variable'],
    [/\bpython[0-9.]*\s+-c\b/u, 'an inline Python command'],
    [/\bpython[0-9.]*\s+<</u, 'an inline Python heredoc'],
    [/\bpython[0-9.]*\s+-\s*<</u, 'an inline Python heredoc'],
    [/\$\w+"?\s+-\s*<</u, 'a heredoc piped into an interpreter variable'],
    [/\$\{\w+\}"?\s+-\s*<</u, 'a heredoc piped into an interpreter variable'],
    [/\bnode\s+(?:-[ep]|--eval|--print)\b/u, 'an inline Node command'],
    [/\bnode\s+<</u, 'an inline Node heredoc'],
    [/\bbun\s+(?:-[ep]|--eval|--print)\b/u, 'an inline Bun command'],
    [/\bdeno\s+eval\b/u, 'an inline Deno command'],
    [/\bperl(?:\s+-[a-zA-Z]+)*?\s+-[a-zA-Z]*e(?=\s|$)/u, 'an inline Perl command'],
    [/\bruby(?:\s+-[a-zA-Z]+)*?\s+-[a-zA-Z]*e(?=\s|$)/u, 'an inline Ruby command'],
] as const;
export const RUNTIME_EMBED_RULE = 'runtime-embed';

// main function
export const MAIN_FUNCTION = 'main';

// script-layout check
export const BASH_SHEBANGS: ReadonlySet<string> = new Set(['#!/usr/bin/env bash', '#!/bin/bash']);
export const EXECUTABLE_BIT_MESSAGE =
    'This script ends with main "$@" but has no executable bit; run git update-index --chmod=+x on it.';
const LIBRARY_EXIT_MESSAGE = 'A sourced library does not exit.';
const LIBRARY_MAIN_CALL_MESSAGE = 'A sourced library does not call main.';
const LIBRARY_OPTIONS_MESSAGE = 'A sourced library does not change shell options.';
export const SCRIPT_LAYOUT_RULES = {
    shebang: 'shebang',
    mktempTrap: 'mktemp-trap',
    libraryFlow: 'library-flow',
    strictMode: 'strict-mode',
    mainFunction: 'main-function',
    mainCall: 'main-call',
    libraryOptions: 'library-options',
    libraryMain: 'library-main',
    libraryExit: 'library-exit',
    executableBit: 'executable-bit',
} as const;
export const LIBRARY_COMMAND_FINDINGS = new Map([
    ['set', { rule: SCRIPT_LAYOUT_RULES.libraryOptions, message: LIBRARY_OPTIONS_MESSAGE }],
    ['exit', { rule: SCRIPT_LAYOUT_RULES.libraryExit, message: LIBRARY_EXIT_MESSAGE }],
    ['main', { rule: SCRIPT_LAYOUT_RULES.libraryMain, message: LIBRARY_MAIN_CALL_MESSAGE }],
]);
export const LIBRARY_DECLARATIONS = new Set(['function_definition', 'variable_assignment', 'declaration_command']);
export const LIBRARY_FLOW_MESSAGE =
    'A sourced library is declarative at the top level; this line runs when it is loaded.';
export const LIBRARY_MAIN_MESSAGE = 'A sourced library defines no main.';
export const MAIN_CALL = 'main "$@"';
export const MAIN_FUNCTION_MESSAGE = 'An executable defines exactly one main function.';
export const SCRIPT_LAYOUT_EXPLANATIONS = {
    [SCRIPT_LAYOUT_RULES.shebang]: {
        description: 'A Bash script starts with the shebang `#!/usr/bin/env bash` or `#!/bin/bash`.',
        why: 'The shebang picks the shell, and the rules of BASH.md hold only for Bash.',
        fix: 'Write `#!/usr/bin/env bash` on the first line.',
        example: '`#!/bin/sh` on the first line reports `shebang`.',
    },
    [SCRIPT_LAYOUT_RULES.strictMode]: {
        description: 'An executable script runs `set -euo pipefail` before its first command.',
        why: 'Without strict mode, a failed command or an unset variable lets the script go on.',
        fix: 'Add `set -euo pipefail` as the first command after the shebang.',
        example: 'A script that runs `cd build` before `set -euo pipefail` reports `strict-mode`.',
    },
    [SCRIPT_LAYOUT_RULES.mainFunction]: {
        description: 'A script with functions has one entry point, a function named `main`.',
        why: 'One entry point lets a reader find where the script starts.',
        fix: 'Move the top-level commands into one `main` function.',
        example: 'A script with functions and no `main()` reports `main-function`.',
    },
    [SCRIPT_LAYOUT_RULES.mainCall]: {
        description: 'The last line of a script with functions calls `main "$@"`.',
        why: 'The last line then shows the reader that the script starts at `main`, with all its arguments.',
        fix: 'End the script with `main "$@"`.',
        example: 'A script that ends with `main` and no `"$@"` reports `main-call`.',
    },
    [SCRIPT_LAYOUT_RULES.executableBit]: {
        description: 'A script that ends with `main "$@"` has the executable bit.',
        why: 'Without the bit, gspot reads the script as a sourced library, and Git checks it out as not executable.',
        fix: 'Run `git update-index --chmod=+x <path>`.',
        example: 'A `scripts/deploy.sh` with mode 100644 that ends with `main "$@"` reports `executable-bit`.',
    },
    [SCRIPT_LAYOUT_RULES.libraryFlow]: {
        description: 'A sourced library only declares functions and variables at the top level.',
        why: 'A command at the top level runs in every script that sources the library.',
        fix: 'Move the command into a function, and let the script that sources the library call it.',
        example: 'A library with `cd "$root"` at the top level reports `library-flow`.',
    },
    [SCRIPT_LAYOUT_RULES.libraryOptions]: {
        description: 'Only the executable script sets shell options, never a library that it sources.',
        why: 'A changed option holds in the script that sources the library, and changes how that script runs.',
        fix: 'Remove the `set` command, and let the executable script set its options.',
        example: 'A library with `set -e` at the top level reports `library-options`.',
    },
    [SCRIPT_LAYOUT_RULES.libraryMain]: {
        description: 'Only an executable script defines and calls `main`.',
        why: 'A `main` in a library clashes with the `main` of the script that sources it.',
        fix: 'Rename the function after what it does, and remove the call.',
        example: 'A library that defines `main()` reports `library-main`.',
    },
    [SCRIPT_LAYOUT_RULES.libraryExit]: {
        description: 'No top-level `exit` runs in a sourced library.',
        why: '`exit` in a sourced file stops the script that sources it.',
        fix: 'Return a status from a function instead.',
        example: 'A library with `exit 1` at the top level reports `library-exit`.',
    },
    [SCRIPT_LAYOUT_RULES.mktempTrap]: {
        description: 'A trap removes each path that `mktemp` creates.',
        why: 'Without a trap, a failed run leaves the temporary file or folder behind.',
        fix: 'Add `trap \'rm -rf -- "$<name>"\' EXIT` after the `mktemp` line.',
        example: '`work_dir="$(mktemp -d)"` with no trap that removes `$work_dir` reports `mktemp-trap`.',
    },
} as const satisfies RuleExplanations;
const SET_COMMAND = 'set ';
export const OPTION_COMMANDS = [SET_COMMAND, 'shopt '] as const;
export const STRICT_MODE = 'set -euo pipefail';

// shell tags
export const BATS_TAG = 'bats';
export const SCRIPT_SHEBANG_TAG = `${SHEBANG_TAG}${SCRIPT_TAG}`;
export const ZSH_TAG = 'zsh';

// shellcheck check
// bats runs each test in a subshell, and a test may call a helper defined below it. Loaded helpers read the variables
// that the file sets, so these warnings misread a bats file.
export const BATS_FLAG = '--exclude=SC2030,SC2031,SC2034,SC2218';
export const SHELLCHECK_DIALECT_FLAG = '--shell=';

// unread-arguments check
export const READS_NO_POSITIONAL = 'reads no positional parameter';
export const UNREAD_ARGUMENTS_RULE = 'unread-arguments';

// unused-functions check
export const BATS_HOOKS = new Set(['setup', 'teardown', 'setup_file', 'teardown_file']);
export const NEVER_CALLED_RULE = 'never-called';
