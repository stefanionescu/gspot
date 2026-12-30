import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import cliPackage from '#cli-package' with { type: 'json' };
import { runRelease, checkWorkflows } from './publication.ts';

const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[\w.]+)?$/u;
const SUBJECT = /^(?<type>\w+)(?:\((?<scope>[^)]*)\))?(?<breaking>!)?: /u;
const CHANGES = new Set(['feat', 'fix', 'perf']);
const BREAKING_PARAGRAPH = /^BREAKING CHANGE:.*(?:\n(?!\n).*)*/mu;
const COMPARE_URL = `${cliPackage.repository.url.replace(/^git\+/u, '').replace(/\.git$/u, '')}/compare`;
const COMMIT_FIELDS = 3;
const MAX_COMMAND_BYTES = 16 * 1024 * 1024;
const COMMAND_TIMEOUT = 600_000;
const runFile = promisify(execFile);

async function runCommand(program: string, ...commandArguments: string[]): Promise<string> {
    const call = runFile(program, commandArguments, { maxBuffer: MAX_COMMAND_BYTES, timeout: COMMAND_TIMEOUT });
    // An npm failure can include credentials. Only show the action and its package.
    if (program === 'npm') {
        const [action, name, target] = commandArguments;
        const operation = action === 'stage' ? `stage ${String(name)}` : String(action);
        const spec = action === 'stage' ? target : name;
        const response = await call.catch(() => {
            throw new Error(`The npm ${operation} command failed for ${String(spec)}. Check registry access.`);
        });
        return response.stdout.trim();
    }
    const { stdout } = await call;
    return stdout.trim();
}

async function readRange(version: string) {
    if (!VERSION_PATTERN.test(version))
        throw new Error(`Give the version as MAJOR.MINOR.PATCH. Received "${version}".`);
    const tag = `v${version}`;
    const target = await runCommand('git', 'tag', '--list', tag);
    if (target !== '' && target !== tag) throw new Error(`Malformed Git tag for ${tag}.`);
    const end = target === '' ? 'HEAD' : `refs/tags/${tag}`;
    const merged = await runCommand('git', 'tag', '--merged', end, '--list', 'v[0-9]*');
    const tags = merged
        .split(/\r?\n/u)
        .filter((name) => name !== tag && name.startsWith('v') && VERSION_PATTERN.test(name.slice(1)));
    if (tags.length === 0) return { range: end, link: [] };
    const previous = await runCommand(
        'git',
        'describe',
        '--tags',
        '--abbrev=0',
        ...tags.flatMap((name) => ['--match', name]),
        end,
    );
    if (!tags.includes(previous)) throw new Error(`Malformed previous Git tag for ${tag}.`);
    return { range: `refs/tags/${previous}..${end}`, link: [`${COMPARE_URL}/${previous}...${tag}`, ''] };
}

function parseCommits(log: string) {
    const commits = [];
    // Git ends every record with NUL. A subject or body can contain newlines and ASCII record separators.
    const fields = log.split('\0');
    if (fields.pop() !== '') throw new Error('Malformed Git log. The last record is incomplete.');
    for (let offset = 0; offset < fields.length; offset += COMMIT_FIELDS) {
        const [id, subject, body] = fields.slice(offset, offset + COMMIT_FIELDS);
        if (
            id === undefined ||
            !/^[a-f0-9]+$/u.test(id) ||
            subject === undefined ||
            subject.trim() === '' ||
            body === undefined
        )
            throw new Error(`Malformed Git log at field ${String(offset)}.`);
        commits.push({ id, subject, body });
    }
    return commits.map((commit) => ({ ...commit, groups: SUBJECT.exec(commit.subject)?.groups }));
}

function listBreakingChanges(commits: ReturnType<typeof parseCommits>): string[] {
    const breaking: string[] = [];
    for (const { id, subject, body, groups } of commits) {
        const paragraph = BREAKING_PARAGRAPH.exec(body)?.[0];
        if (groups?.['breaking'] !== undefined || paragraph !== undefined) breaking.push(`- ${id} ${subject}`);
        if (paragraph !== undefined) breaking.push(`  ${paragraph.replaceAll('\n', ' ')}`);
    }
    return breaking;
}

function formatCommits(log: string): string[] {
    const changes = new Map<string, string[]>();
    const commits = parseCommits(log);
    for (const { id, subject, groups } of commits) {
        if (groups === undefined) continue;
        const { type = '', scope = 'no scope' } = groups;
        if (!CHANGES.has(type)) continue;
        const rows = changes.get(scope) ?? [];
        rows.push(`- ${id} ${subject}`);
        changes.set(scope, rows);
    }
    return [
        '## Breaking commits',
        '',
        ...listBreakingChanges(commits),
        '',
        '## Features, fixes, and performance, by scope',
        '',
        ...[...changes].flatMap(([scope, rows]) => [`### ${scope}`, '', ...rows, '']),
    ];
}

async function printChangelog(version: string): Promise<void> {
    const { range, link } = await readRange(version);
    const { stdout: log } = await runFile('git', ['log', '--no-merges', '-z', '--format=%h%x00%s%x00%b', range], {
        maxBuffer: Infinity,
    });
    const material = [
        `Review these commits when writing the ${version} section of CHANGELOG.md.`,
        '',
        ...link,
        ...formatCommits(log),
    ];
    process.stdout.write(`${material.join('\n')}\n`);
}

const [action, ref] = process.argv.slice(2);
switch (action) {
    case 'changelog': {
        await printChangelog(ref ?? '');
        break;
    }
    case 'create': {
        await runRelease({ name: 'release', changelog: readFileSync('CHANGELOG.md', 'utf8') }, runCommand);
        break;
    }
    case 'stage':
    case 'publish': {
        if (ref === undefined) throw new Error('Pass the pushed CLI tag.');
        await runRelease({ name: action, tag: ref }, runCommand);
        if (action === 'stage') process.stdout.write('Review pending versions under Staged Packages on npmjs.com.\n');
        break;
    }
    case 'check-ci': {
        await checkWorkflows(runCommand, ref ?? '');
        break;
    }
    default: {
        throw new Error('Use mise run release or a release subtask.');
    }
}
