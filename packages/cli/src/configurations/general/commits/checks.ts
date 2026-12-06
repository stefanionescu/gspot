import { join } from 'node:path';
import { remember } from '#cli/system/cache.ts';
import { PRIVATE_FILE } from '#cli/config/system.ts';
import { PASSED_RESULT } from '#cli/config/engine.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { mergeCheckResults } from '#cli/engine/results.ts';
import { readGitSetting } from '#cli/repository/git/run.ts';
import { limitProcess } from '#cli/engine/run/tool-runs/pool.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import type { CommitMessage } from '#cli/types/configurations/general.ts';
import { readCommitMessages, readSelectedCommits } from '#cli/repository/revisions/push.ts';
import type { CheckCode, CheckResult, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';

import {
    MESSAGE_FILE,
    COMMIT_SCISSORS,
    MESSAGE_REFERENCES,
    REFERENCE_EXPLANATIONS,
} from '#cli/config/configurations/general.ts';

const COMMENT_CHARACTER = Symbol('comment character');

async function checkCommitlintPushed(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    using folder = createTemporaryFolder();
    const commits = await readSelectedCommits(session.toolsRoot, session.selection?.commits, session.cancelSignal);
    const messages = await limitProcess(() => readCommitMessages(session.toolsRoot, commits, session.cancelSignal));
    const results = await Promise.all(
        messages.map(async ({ commit, message }, index): Promise<CheckResult> => {
            const commitFile = join(folder.path, `${String(index)}-${MESSAGE_FILE}`);
            writeFileSync(commitFile, message, { mode: PRIVATE_FILE });
            const checked = await runCommandCheck(
                { ...session, selection: { content: 'message', messageFile: commitFile } },
                planned,
            );
            return {
                ...checked,
                findings: checked.findings.map((finding) => ({
                    ...finding,
                    message: `${commit}: ${finding.message}`,
                })),
            };
        }),
    );
    let result: CheckResult = { check: planned.check.id, scope: planned.scope.path, ...PASSED_RESULT };
    for (const next of results) result = mergeCheckResults(result, next);
    return result.status === 'passed' || result.status === 'failed'
        ? {
              ...result,
              note: `Checked ${String(commits.length)} commit message${commits.length === 1 ? '' : 's'}.`,
          }
        : result;
}

async function checkReferences(session: CheckSession): Promise<CheckFinding[]> {
    const messageFile = session.selection?.messageFile;
    if (messageFile === undefined) return [];
    const { text: message, prefix } = await readCommitMessage(session, messageFile);
    return message.split('\n').flatMap((line, index) =>
        line.startsWith(prefix)
            ? []
            : MESSAGE_REFERENCES.filter(({ pattern }) => pattern.test(line)).map(({ rule, message: text }) => ({
                  file: '',
                  rule,
                  message: `Line ${String(index + 1)} ${text}`,
              })),
    );
}

/**
Read a commit message without the comment lines and the diff that Git adds to the message file. The checks of one run
share one read of `core.commentChar`.
*/
export async function readCommitMessage(session: CheckSession, messageFile: string): Promise<CommitMessage> {
    const text = readFileSync(messageFile, 'utf8');
    const scissors = COMMIT_SCISSORS.exec(text);
    const comment =
        scissors === null
            ? await remember(session.cache, COMMENT_CHARACTER, session.toolsRoot, () =>
                  readGitSetting(session.toolsRoot, 'core.commentChar'),
              )
            : scissors[0].slice(0, 1);
    const prefix = comment?.length === 1 ? comment : '#';
    return { text: text.slice(0, scissors?.index ?? text.length), prefix };
}

export const COMMITS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'commits/commitlint-pushed': { run: checkCommitlintPushed },
    'commits/references': { check: checkReferences, explanations: REFERENCE_EXPLANATIONS },
};
