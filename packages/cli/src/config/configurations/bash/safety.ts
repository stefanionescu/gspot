import type { BashForm } from '#cli/types/parsers/code.ts';
import type { RuleExplanation } from '#cli/types/tools.ts';
import type { BashCommandForm } from '#cli/types/configurations/language.ts';

export const ALL_LEVEL_FORMS: ReadonlySet<BashForm> = new Set([
    'function-keyword',
    'combined-redirect',
    'seq-loop',
    'script-ifs',
]);
export const BASH_FORM_MESSAGES: Readonly<Record<BashForm, string>> = {
    'function-keyword': 'Write `name() { ...; }`, without the `function` keyword.',
    typeset: 'Use `local`, `declare`, or `readonly` instead of `typeset`.',
    'combined-redirect': 'Write `>file 2>&1` instead of `&>`.',
    'combined-pipe': 'Write `2>&1 |` instead of `|&`.',
    'brace-for': 'Write `for arg in "$@"; do ... done`.',
    'seq-loop': 'Count with `for (( index = 0; index < count; index++ ))`, not `seq`.',
    'script-ifs': 'Set `IFS` with `local IFS` in a function or in a subshell, and do not save it to restore it.',
    'curl-pipe-shell':
        'Nobody can read a script that runs as it downloads. Download it to a file, check it, then run it.',
};
export const BROAD_KILL_COMMANDS = new Map([
    ['pkill', '`pkill -f` stops every process whose command line matches. Stop the one process by its ID.'],
    ['killall', '`killall` stops every process with this name. Stop the one process by its ID.'],
]);
export const SAFETY_RULES = {
    broadKill: 'broad-kill',
    recursiveRemove: 'recursive-remove',
    ignoredFailure: 'ignored-failure',
    echo: 'echo',
    loginShell: 'login-shell',
    gnuTimeout: 'gnu-timeout',
    curlFail: 'curl-fail',
    traceMode: 'trace-mode',
    evalCommand: 'eval',
} as const;
const GNU_TIMEOUT = {
    rule: SAFETY_RULES.gnuTimeout,
    message: 'macOS has no `timeout`. Use the time limit of the tool, such as `--max-time` or `ConnectTimeout`.',
};
export const COMMAND_FORMS: Readonly<Record<string, BashCommandForm | undefined>> = {
    echo: { rule: SAFETY_RULES.echo, message: 'Write messages with `printf`, not `echo`.', allLevel: true },
    eval: { rule: SAFETY_RULES.evalCommand, message: '`eval` runs a string as code. Build the command in an array.' },
    timeout: GNU_TIMEOUT,
    gtimeout: GNU_TIMEOUT,
    curl: {
        rule: SAFETY_RULES.curlFail,
        message: 'Pass `--fail`, so that an HTTP error stops the script.',
        absent: /^(?:--fail(?:-with-body)?|-[A-Za-eg-z]*f[A-Za-z]*)$/u,
    },
    bash: {
        rule: SAFETY_RULES.loginShell,
        message: 'Run the command without a login shell, which reads the profile of the host.',
        present: [/^(?:--login$|-(?=[a-z]*l))/u, /^-(?=[a-z]*c)/u],
    },
    set: {
        rule: SAFETY_RULES.traceMode,
        message: 'Keep `set -x` out of committed code.',
        present: [/^(?:xtrace|-[A-Za-wyz]*x[A-Za-z]*)$/u],
        allLevel: true,
    },
};
export const IGNORED_FAILURE_MESSAGE =
    '`|| true` hides the failure of this command. Handle the failure, or let it stop the script.';
export const RECURSIVE_FLAG = /^(?:--recursive|-[^-Rr]*[Rr][^-]*)$/u;
export const RECURSIVE_REMOVE_MESSAGE =
    'This line deletes files recursively. Delete only a mktemp path in a trap, or ignore this rule with a reason.';
export const SAFETY_EXPLANATIONS = {
    [SAFETY_RULES.broadKill]: {
        description: 'No command stops processes by name with `pkill` or `killall`.',
        why: 'A name can match processes of other programs and other users.',
        fix: 'Keep the ID of the process that the script starts, and stop that process with `kill`.',
        example: '`pkill -f server` reports `broad-kill`; `kill "$server_pid"` does not.',
    },
    [SAFETY_RULES.recursiveRemove]: {
        description: 'No `rm -r` deletes a path other than a `mktemp` path in a trap.',
        why: 'A wrong or empty variable makes a recursive delete remove files that the script did not create.',
        fix: 'Create the folder with `mktemp -d`, and remove it in a trap. When the script must delete another path, ignore the rule.',
        example: '`rm -rf "$build_dir"` outside a trap reports `recursive-remove`.',
    },
    [SAFETY_RULES.ignoredFailure]: {
        description: 'At level `all`, no command discards its failure by falling back to `true`.',
        why: 'A hidden failure lets the script go on with a missing result.',
        fix: 'Check the status and act on it, or let `set -e` stop the script.',
        example: '`git fetch origin || true` reports `ignored-failure`.',
    },
    [SAFETY_RULES.echo]: {
        description: 'At level `all`, messages print with `printf`, not `echo`.',
        why: '`echo` treats options and backslashes in different ways on different systems.',
        fix: 'Write `printf \'%s\\n\' "<message>"`.',
        example: '`echo "$message"` reports `echo`.',
    },
    [SAFETY_RULES.loginShell]: {
        description: 'No command runs `bash -c` as a login shell.',
        why: 'A login shell loads the startup files of the user, so the command runs in a different setup on each machine.',
        fix: 'Leave out `-l` and `--login`.',
        example: '`bash -lc "make test"` reports `login-shell`.',
    },
    [SAFETY_RULES.gnuTimeout]: {
        description: 'No command calls `timeout` or `gtimeout`.',
        why: 'The command comes with GNU coreutils only, so the script fails on a stock macOS.',
        fix: 'Pass the time limit to the tool itself, such as `curl --max-time 30`.',
        example: '`timeout 30 curl https://example.com` reports `gnu-timeout`.',
    },
    [SAFETY_RULES.curlFail]: {
        description: 'Each `curl` call passes `--fail`.',
        why: 'Without it, an HTTP error page counts as a success, and the script goes on with it.',
        fix: 'Add `--fail` or `-f` to the call.',
        example: '`curl -sSL https://example.com/file.tar.gz` reports `curl-fail`.',
    },
    [SAFETY_RULES.traceMode]: {
        description: 'At level `all`, committed code does not turn on `set -x`.',
        why: 'Trace output prints every command with its values, secrets included.',
        fix: 'Remove `set -x`, and turn tracing on only when you debug.',
        example: '`set -x` at the top of a script reports `trace-mode`.',
    },
    [SAFETY_RULES.evalCommand]: {
        description: 'No command calls `eval`.',
        why: 'A value with spaces or quotes changes the command that `eval` runs.',
        fix: 'Build the command as an array of words, and expand the array in quotes to run it.',
        example: '`eval "git $arguments"` reports `eval`.',
    },
    'function-keyword': {
        description: 'At level `all`, no function definition uses the `function` keyword.',
        why: 'The keyword is a Bash extension that adds nothing to the portable form.',
        fix: BASH_FORM_MESSAGES['function-keyword'],
        example: '`function cleanup {` reports `function-keyword`; `cleanup() {` does not.',
    },
    typeset: {
        description: 'Variables use `local`, `declare`, or `readonly`, not `typeset`.',
        why: 'Bash keeps `typeset` only as an older name of `declare`.',
        fix: BASH_FORM_MESSAGES.typeset,
        example: '`typeset count=0` reports `typeset`.',
    },
    'combined-redirect': {
        description: 'At level `all`, redirects write `>file 2>&1`, not `&>`.',
        why: '`&>` is a Bash extension, and a reader can mistake it for a background job.',
        fix: BASH_FORM_MESSAGES['combined-redirect'],
        example: '`make &>build.log` reports `combined-redirect`.',
    },
    'combined-pipe': {
        description: 'Pipes that also carry standard error write `2>&1` before the pipe.',
        why: 'The short form is a Bash 4 extension, and `2>&1` states the redirect in the form that every shell reads.',
        fix: 'Redirect standard error with `2>&1` before the pipe.',
        example: '`make |& tee build.log` reports `combined-pipe`; `make 2>&1 | tee build.log` does not.',
    },
    'brace-for': {
        description: 'A `for` loop uses `do` and `done`, not a brace block.',
        why: 'Bash does not document the brace form, and the parser that gspot uses rejects it.',
        fix: BASH_FORM_MESSAGES['brace-for'],
        example: '`for arg in "$@"; { printf \'%s\\n\' "$arg"; }` reports `brace-for`.',
    },
    'seq-loop': {
        description: 'At level `all`, a counting loop uses `for (( ... ))`, not `seq`.',
        why: '`seq` starts a process, and macOS and Linux differ in its options.',
        fix: BASH_FORM_MESSAGES['seq-loop'],
        example: '`for index in $(seq 1 10); do` reports `seq-loop`.',
    },
    'script-ifs': {
        description: 'At level `all`, the script sets `IFS` only in a function or a subshell.',
        why: 'A changed `IFS` at the top of a script splits words in every later command.',
        fix: BASH_FORM_MESSAGES['script-ifs'],
        example: '`IFS=,` at the top of a script reports `script-ifs`.',
    },
    'curl-pipe-shell': {
        description: 'No download runs in a shell as it arrives.',
        why: 'Nobody can read the script before it runs, and a cut-off download runs half a script.',
        fix: 'Save the download to a file, verify its checksum, and run the file.',
        example: '`curl -fsSL https://example.com/install.sh | bash` reports `curl-pipe-shell`.',
    },
} as const satisfies Readonly<Record<(typeof SAFETY_RULES)[keyof typeof SAFETY_RULES] | BashForm, RuleExplanation>>;
