import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getBuiltInCheck, planSandboxCheck } from '#tests/setup/cli/checks.ts';

async function checkMessage(
    message: string,
    commentChar?: string,
): Promise<Array<{ rule: string | undefined; message: string }>> {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    if (commentChar !== undefined) runGitStep(sandbox.path, ['config', 'core.commentChar', commentChar]);
    const messageFile = join(sandbox.path, '.git', 'COMMIT_EDITMSG');
    await writeFile(messageFile, message);
    const session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'commits/references');
    const findings = await getBuiltInCheck('commits/references', { content: 'message', messageFile })(session, planned);
    return findings.map(({ rule, message: text }) => ({ rule, message: text }));
}

test('references reports each line that links to an AI session, and skips comments and the diff below the scissors', async () => {
    const findings = await checkMessage(
        [
            'fix(cli): report the missing configuration',
            '',
            'See https://chatgpt.com/share/abc for the chat.',
            'Co-Authored-By: Claude Opus 5.5 <noreply@example.com>',
            'Claude-Session: https://claude.ai/code/session_01Abc',
            '# claude.ai/code/session_01Abc in a comment',
            '# ------------------------ >8 ------------------------',
            '+Read claude.ai/code/session_01Abc in the diff.',
            '',
        ].join('\n'),
    );
    expect(findings.map(({ rule, message }) => ({ rule, line: message.split(' ', 2)[1] }))).toStrictEqual([
        { rule: 'session-link', line: '3' },
        { rule: 'session-link', line: '5' },
    ]);
});

test('references passes a co-author trailer, links that name no session, build stages, versions, and standard names', async () => {
    const findings = await checkMessage(
        'fix(docker): copy the binary in stage 2 of the build\n\nSee https://chatgpt.com/ and https://claude.ai/code.\nKeep UTF-8, ISO-8601, and CVE-2024-1234 as written, and require Node 24.15.\n',
    );
    expect(findings).toStrictEqual([]);
});

test('references reports finding IDs, plan steps, and issue footers without a number', async () => {
    const findings = await checkMessage(
        [
            'refactor(cli): apply findings C3-BUG-019 and C1-CLN-004',
            '',
            'Record stage 45 in the status.',
            'Do steps 7.01 to 7.36.',
            '',
            'Refs: CI055',
            'Closes: #12',
            'Refs: #12, #13',
            '',
        ].join('\n'),
    );
    expect(findings.map(({ rule, message }) => ({ rule, line: message.split(' ', 2)[1] }))).toStrictEqual([
        { rule: 'finding-id', line: '1' },
        { rule: 'plan-step', line: '3' },
        { rule: 'plan-step', line: '4' },
        { rule: 'issue-footer', line: '6' },
    ]);
});

test('a marker that stops CI is reported', async () => {
    const findings = await checkMessage('fix(cli): retain the message\n\n[skip ci]\n');
    expect(findings.map(({ rule }) => rule)).toStrictEqual(['ci-skip']);
});

test.each(['/Users/ada/project', '/home/ada/project', String.raw`C:\Users\ada\project`])(
    'a home folder in a message is reported: %s',
    async (path) => {
        const findings = await checkMessage(`fix(cli): retain the message\n\nRead ${path}.\n`);
        expect(findings.map(({ rule }) => rule)).toStrictEqual(['home-path']);
    },
);

test('the scissors marker selects the comment character over core.commentChar auto', async () => {
    const findings = await checkMessage(
        [
            'fix(cli): retain the requested message',
            '; https://chatgpt.com/share/comment',
            '# https://chatgpt.com/share/body',
            '; ------------------------ >8 ------------------------',
            '+ https://chatgpt.com/share/diff',
        ].join('\n'),
        'auto',
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toStartWith('Line 3 ');
});

test.each([
    [';', 3],
    ['auto', 2],
] as const)('without scissors core.commentChar %p chooses which line is a comment', async (commentChar, line) => {
    const findings = await checkMessage(
        [
            'fix(cli): retain the requested message',
            '; https://chatgpt.com/share/semicolon',
            '# https://chatgpt.com/share/hash',
        ].join('\n'),
        commentChar,
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toStartWith(`Line ${String(line)} `);
});

test('commitlint-pushed stops with an error when Git cannot read a pushed commit', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['commits'], { level: 'all' }) });
    using resources = new DisposableStack();
    const session = resources.use(await openSession(sandbox.path));
    resources.use(fakeToolExecutables(['commitlint']));
    const { report } = await runChecks(
        session,
        buildRunOptions({
            stage: 'push',
            only: ['commits/commitlint-pushed'],
            selection: { content: 'working-tree', commits: ['0'.repeat(40)] },
        }),
    );
    expect(report.checks).toMatchObject([
        {
            check: 'commits/commitlint-pushed',
            status: 'error',
            note: expect.stringContaining('Cannot read the pushed commit messages') as string,
        },
    ]);
});

test('commits/references without a message file reports nothing', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'commits/references');
    expect(await getBuiltInCheck('commits/references')(session, planned)).toStrictEqual([]);
});
