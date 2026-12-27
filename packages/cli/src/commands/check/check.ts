import { GspotError } from '#cli/system/errors.ts';
import { findCheck } from '#cli/manifests/checks.ts';
import type { ToolFolders } from '#cli/types/tools.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { runPushCheck } from '#cli/commands/check/push.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { runStagedCheck } from '#cli/commands/check/staged.ts';
import { sep, resolve, relative, isAbsolute } from 'node:path';
import { runGit, readGitText } from '#cli/repository/git/run.ts';
import { readPushInput } from '#cli/repository/revisions/push.ts';
import { runCancelableCommand } from '#cli/system/processes/signals.ts';
import { FIX_FLAG, BASE_FLAG, STAGED_FLAG } from '#cli/config/engine.ts';
import { constants, accessSync, existsSync, realpathSync } from 'node:fs';
import { runTreeCheck, assertHookChecks } from '#cli/commands/check/tree.ts';
import { parseSettings, parseAcceptedSettings } from '#cli/settings/parse.ts';
import { beginCheckReport, formatAnnotations } from '#cli/commands/check/annotations.ts';
import { CHECK_STAGES, HOOK_COMMANDS, CHECK_INPUT_HOOKS } from '#cli/config/manifests.ts';
import type { CheckFlags, CheckOptions, CheckCommandJson, CommandDefinition } from '#cli/types/commands.ts';
import { GIT_HEAD_SETTINGS_ARGUMENTS, GIT_STAGED_SETTINGS_ARGUMENTS } from '#cli/config/repository/revisions.ts';
import { BASE_OPTION, HOOK_OPTION, ONLY_OPTION, SKIP_OPTION, PATHS_ARGUMENT } from '#cli/config/commands/help.ts';

import {
    PUSH_STDIN_MESSAGE,
    STAGED_FIX_MESSAGE,
    COMMIT_FILE_MESSAGE,
    STAGED_BASE_MESSAGE,
    HOOK_REFUSAL_CAUSES,
    EMPTY_CHECKS_MESSAGE,
    CHECK_STOPPED_MESSAGE,
} from '#cli/config/commands/check.ts';

function assertHookFlags(flags: CheckFlags, hook: NonNullable<CheckFlags['hook']>): void {
    const list = [
        flags.staged === true ? STAGED_FLAG : undefined,
        flags.base === undefined ? undefined : BASE_FLAG,
        flags.fix === true ? FIX_FLAG : undefined,
    ]
        .filter((value) => value !== undefined)
        .join(', ');
    if (list !== '')
        throw new GspotError(
            'arguments',
            `${list} cannot run with --hook ${hook}: ${HOOK_REFUSAL_CAUSES[hook]}. Leave out ${list}.`,
        );
    if (hook === 'pre-push' && process.stdin.isTTY) throw new GspotError('arguments', PUSH_STDIN_MESSAGE);
}

function assertStagedFlags(options: CheckOptions, flags: CheckFlags): void {
    if (!options.staged) return;
    if (options.fix) throw new GspotError('arguments', STAGED_FIX_MESSAGE);
    if (flags.base !== undefined) throw new GspotError('arguments', STAGED_BASE_MESSAGE);
}

function assertCheckSelection(options: CheckOptions, flags: CheckFlags): void {
    const { only, skip } = options;
    if (flags.hook !== undefined) assertHookFlags(flags, flags.hook);
    assertStagedFlags(options, flags);
    if (only?.every((id) => skip?.includes(id) === true) !== true) return;
    const names = new Intl.ListFormat('en', { type: 'conjunction' }).format(only);
    throw new GspotError(
        'arguments',
        `--skip leaves out every check that --only names: ${names}. Change --only or --skip.`,
    );
}

function assertMessageSelection(options: CheckOptions, paths: string[]): void {
    const messageCheck = readConfigurations()
        .values()
        .flatMap(({ checks }) => checks)
        .find((check) => check.stage === 'message' && options.only?.includes(check.id) === true);
    if (messageCheck !== undefined && options.messageFile === undefined)
        throw new GspotError(
            'arguments',
            `${messageCheck.id} checks commit messages. Run gspot check --hook commit-msg -- <file>.`,
        );
    if (options.hook === 'commit-msg' && paths.length !== 1) throw new GspotError('arguments', COMMIT_FILE_MESSAGE);
}

function assertReadableMessageFile({ cwd, messageArgument }: CheckOptions): void {
    if (messageArgument === undefined) return;
    try {
        accessSync(resolve(cwd, messageArgument), constants.R_OK);
    } catch (error) {
        throw new GspotError('filesystem', `gspot cannot read the commit message file ${messageArgument}.`, {
            cause: error,
        });
    }
}

function selectOnlyStage({ only, hook }: CheckFlags): CheckOptions['stage'] {
    const stage = CHECK_STAGES.find((name) => only?.includes(name) === true);
    if (stage === undefined) return undefined;
    if (only?.length !== 1)
        throw new GspotError(
            'arguments',
            `--only ${stage} runs every check of that stage, so it takes no other name. Name the stage, or name the checks.`,
        );
    if (hook !== undefined)
        throw new GspotError('arguments', `--only ${stage} cannot run with --hook. Choose a stage or a Git hook.`);
    return stage;
}

// The commit-msg hook passes an absolute path, and its `$PWD` may reach the repository through a symlink.
function formatMessageArgument(typed: string, cwd: string): string {
    if (!isAbsolute(typed) || !existsSync(typed)) return typed;
    const relativePath = relative(realpathSync(cwd), realpathSync(typed));
    return sep === '/' ? relativePath : relativePath.split(sep).join('/');
}

async function runPushSelection(
    root: string,
    options: CheckOptions,
    cancelSignal: AbortSignal,
): Promise<CommandResult<CheckCommandJson>> {
    // Check a local command against HEAD before reading stdin. Each pushed revision checks its own settings too.
    if (options.only?.some((id) => findCheck(id, undefined) === undefined) === true) {
        const head = await runGit(root, GIT_HEAD_SETTINGS_ARGUMENTS, { cancelSignal });
        if (head.code === 0) assertHookChecks(options, parseAcceptedSettings(head.stdout).commandChecks);
    }
    const input = await readPushInput(cancelSignal);
    const push = { stdin: input, ...(options.paths[0] !== undefined && { remote: options.paths[0] }) };
    return await runPushCheck(root, { ...options, paths: [], push }, cancelSignal);
}

async function runCheckSelection(
    root: string,
    options: CheckOptions,
    cancelSignal: AbortSignal,
): Promise<CommandResult<CheckCommandJson>> {
    if (options.hook === 'pre-push') return await runPushSelection(root, options, cancelSignal);
    if (options.hook === 'commit-msg') {
        const text = await readGitText(root, GIT_STAGED_SETTINGS_ARGUMENTS, { cancelSignal });
        const listing = { root, index: [], attributes: new Map(), files: [], unreadablePaths: [] };
        const session = { settings: parseSettings(text, root), listing };
        if (options.only !== undefined) {
            assertHookChecks(options, session.settings.commandChecks);
            assertReadableMessageFile(options);
        }
        return await runTreeCheck(root, { ...options, session }, cancelSignal);
    }
    return await (options.staged
        ? runStagedCheck(root, options, cancelSignal)
        : runTreeCheck(root, options, cancelSignal));
}

async function runCheckCommand({
    root,
    ...options
}: CheckOptions & ToolFolders): Promise<CommandResult<CheckCommandJson>> {
    const result = await runCancelableCommand(
        (cancelSignal) => runCheckSelection(root, options, cancelSignal),
        CHECK_STOPPED_MESSAGE,
    );
    return { ...result, annotations: formatAnnotations(result.json) };
}

export const CHECK_COMMAND: CommandDefinition<[string[]], CheckFlags, CheckOptions> = {
    name: 'check',
    arguments: [{ term: PATHS_ARGUMENT }],
    options: [
        { flags: ONLY_OPTION, list: EMPTY_CHECKS_MESSAGE },
        { flags: SKIP_OPTION, list: EMPTY_CHECKS_MESSAGE },
        { flags: STAGED_FLAG },
        { flags: BASE_OPTION },
        { flags: FIX_FLAG },
        { flags: HOOK_OPTION, choices: CHECK_INPUT_HOOKS },
    ],
    checksPin: true,
    report: beginCheckReport,
    parse: ({ arguments: commandArguments, flags, cwd }) => {
        const [paths] = commandArguments;
        const { hook } = flags;
        const onlyStage = selectOnlyStage(flags);
        const messagePath = hook === 'commit-msg' ? paths[0] : undefined;
        const options: CheckOptions = {
            cwd,
            staged: flags.staged === true,
            fix: flags.fix === true,
            verbose: flags.verbose === true,
            paths: hook === 'commit-msg' ? [] : paths,
            hook,
            only: onlyStage === undefined ? flags.only : undefined,
            skip: flags.skip,
            base: flags.base,
            messageFile: messagePath === undefined ? undefined : resolve(cwd, messagePath),
            messageArgument: messagePath === undefined ? undefined : formatMessageArgument(messagePath, cwd),
            stage: hook === undefined ? onlyStage : HOOK_COMMANDS[hook].stage,
        };
        assertCheckSelection(options, flags);
        assertMessageSelection(options, paths);
        assertHookChecks(options);
        if (options.only === undefined) assertReadableMessageFile(options);
        return options;
    },
    run: runCheckCommand,
};
