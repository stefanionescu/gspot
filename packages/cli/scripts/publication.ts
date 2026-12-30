// Both tasks check both packages before the first tag, release or publication.
import { z } from 'zod';
import semver from 'semver';
import cli from '#cli-package' with { type: 'json' };
import { listPackagePins } from '#cli/tools/pins.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { MILLISECONDS_PER_DAY } from '#cli/config/system.ts';
import plugin from '#eslint-plugin-package' with { type: 'json' };
import { GSPOT_PACKAGES } from '#cli/config/repository/projects.ts';
import { COMMIT_SUFFIX } from '#cli/config/repository/revisions.ts';
import { generalTableSchemas } from '#cli/schemas/settings/general.ts';

type Run = (program: string, ...commandArguments: string[]) => Promise<string>;
type PublicationMode = 'publish' | 'stage';
type Action = { name: 'release'; changelog: string } | { name: PublicationMode; tag: string };
type Package = { name: string; version: string; folder: string; tag: string };
type PackageStatus = Package & { published: boolean; push: boolean; create: boolean };
const CLI_TAG = `v${cli.version}`;
const PACKAGES = [
    {
        name: plugin.name,
        version: plugin.version,
        folder: plugin.repository.directory,
        tag: `eslint-plugin-v${plugin.version}`,
    },
    { name: cli.name, version: cli.version, folder: cli.repository.directory, tag: CLI_TAG },
];
const commitSchema = z.string().regex(/^(?:[\da-f]{40}|[\da-f]{64})$/u, 'Invalid Git commit.');
const LOOKUP_BATCH = 8;
const timesSchema = z.record(z.string(), z.unknown());
const publishTimeSchema = z.iso.datetime({ offset: true });
const versionSchema = z.string().refine((value) => semver.valid(value) === value, 'Expected a version number.');
const versionsSchema = z.array(versionSchema).min(1);
const stagedPackagesSchema = z.array(z.object({ packageName: z.string().min(1), version: versionSchema }));
const releaseSchema = z.object({ tag_name: z.string().min(1) });
const releasesSchema = z.array(z.array(releaseSchema)).min(1);
function readNotes(changelog: string, version: string): string {
    const lines = changelog.split(/\r?\n/u);
    const start = lines.indexOf(`## ${version}`);
    const end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
    const notes = lines
        .slice(start + 1, end === -1 ? undefined : end)
        .join('\n')
        .trim();
    if (start === -1 || notes === '')
        throw new Error(`Write the ${version} section of CHANGELOG.md by hand and commit it first.`);
    return notes;
}

function parseReply<Value>(text: string, schema: z.ZodType<Value>, source: string): Value {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error(`Invalid JSON from ${source}.`);
    }
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new Error(`Unexpected answer from ${source}.`);
    return parsed.data;
}

async function readPublishTime(run: Run, name: string, version: string) {
    const pin = `${name}@${version}`;
    const reply = await run('npm', 'view', pin, 'time', '--json').catch(() => {
        throw new Error(`Cannot read npm publish times for ${pin}. Check registry access.`);
    });
    const time = parseReply(reply, timesSchema, `npm for ${pin}`)[version];
    if (time === undefined) throw new Error(`The npm registry has no publish time for ${pin}.`);
    const parsed = publishTimeSchema.safeParse(time);
    const released = parsed.success ? Date.parse(parsed.data) : NaN;
    if (!Number.isFinite(released)) throw new TypeError(`Invalid publish time for ${pin}.`);
    return { pin, released };
}

async function findRemoteTag(run: Run, ref: string, tag: string): Promise<string | undefined> {
    const peeled = `${ref}^{}`;
    const rows = await run('git', 'ls-remote', '--tags', 'origin', ref, peeled);
    if (rows === '') return undefined;
    const targets = new Map<string, string>();
    const names = new Set([ref, peeled]);
    const lines = rows.split(/\r?\n/u);
    for (const row of lines) {
        const [value, name = '', suffix] = row.split('\t', 3);
        if (!names.delete(name) || suffix !== undefined) throw new Error(`Unexpected remote ref for ${tag}.`);
        targets.set(name, commitSchema.parse(value));
    }
    if (!targets.has(ref)) throw new Error(`Missing remote ref for ${tag}.`);
    return targets.get(peeled) ?? targets.get(ref);
}

async function findTag(run: Run, tag: string) {
    const ref = `refs/tags/${tag}`;
    const localRef = await run('git', 'for-each-ref', '--format=%(refname)', ref);
    if (localRef !== '' && localRef !== ref) throw new Error(`Unexpected local ref for ${tag}.`);
    const local =
        localRef === ''
            ? undefined
            : commitSchema.parse(await run('git', 'rev-parse', '--verify', `${ref}${COMMIT_SUFFIX}`));
    const remote = await findRemoteTag(run, ref, tag);
    if (local !== undefined && remote !== undefined && remote !== local)
        throw new Error(`${tag} points to ${local} locally and ${remote} on origin.`);
    return { local, remote };
}

async function assertTagReuse(run: Run, status: PackageStatus, target: string, head: string): Promise<void> {
    const { name, tag, folder } = status;
    if (name !== plugin.name || !status.published)
        throw new Error(`The ${tag} tag points to ${target}, expected ${head}.`);
    const files = await run('git', 'diff', '--name-only', target, head, '--', folder);
    if (files !== '') throw new Error(`The plugin changed since ${tag} (${target}). Raise its version first.`);
}

async function checkPackage(
    run: Run,
    { name, version, folder, tag }: Package,
    head: string,
    action: Action,
): Promise<PackageStatus> {
    const spec = `${name}@${version}`;
    const versions = await run('npm', 'view', name, 'versions', '--json').catch(() => {
        throw new Error(`Could not check ${spec} on npm. Check registry access and retry.`);
    });
    const isPublished = parseReply(versions, versionsSchema, `npm for ${spec}`).includes(version);
    const { local, remote } = await findTag(run, tag);
    if (action.name !== 'release' && remote === undefined) throw new Error(`Push ${tag} before publishing.`);
    const target = remote ?? local;
    if (isPublished && target === undefined)
        throw new Error(`The registry serves ${spec}, but Git has no ${tag} to compare.`);
    const status = {
        name,
        version,
        folder,
        tag,
        published: isPublished,
        push: remote === undefined,
        create: target === undefined,
    };
    if (target !== undefined && target !== head) await assertTagReuse(run, status, target, head);
    return status;
}

async function checkTree(run: Run): Promise<string> {
    if ((await run('git', 'status', '--porcelain')) !== '')
        throw new Error('Commit or set aside local changes before releasing.');
    const head = await run('git', 'rev-parse', '--verify', 'HEAD');
    return commitSchema.parse(head);
}

async function publishPackages(
    run: Run,
    head: string,
    packages: PackageStatus[],
    mode: PublicationMode,
): Promise<void> {
    const folders = [];
    const unpublished = packages.filter((entry) => !entry.published);
    for (const { name, version, folder } of unpublished) {
        if (mode === 'stage') {
            const reply = await run('npm', 'stage', 'list', name, '--json');
            const staged = parseReply(reply, stagedPackagesSchema, `npm stage list for ${name}`);
            if (staged.some((entry) => entry.packageName === name && entry.version === version)) continue;
        }
        folders.push(folder);
    }
    if (folders.length === 0) return;
    await run('mise', 'run', 'build');
    if ((await checkTree(run)) !== head) throw new Error('HEAD changed during the build.');
    const command = mode === 'stage' ? ['stage', 'publish'] : ['publish'];
    for (const folder of folders) await run('npm', ...command, `./${folder}`);
}

async function createRelease(run: Run, head: string, packages: PackageStatus[], notes: string): Promise<void> {
    const releases = await run('gh', 'api', 'repos/{owner}/{repo}/releases', '--paginate', '--slurp');
    const hasRelease = parseReply(releases, releasesSchema, 'GitHub releases')
        .flat()
        .some((release) => release.tag_name === CLI_TAG);
    await checkPinAges(run, Date.now());
    if ((await checkTree(run)) !== head) throw new Error('HEAD changed during release checks.');
    for (const { tag, create } of packages) if (create) await run('git', 'tag', tag, head);
    const refs = packages.filter((entry) => entry.push).map(({ tag }) => `refs/tags/${tag}`);
    if (refs.length > 0) await run('git', 'push', '--atomic', 'origin', ...refs);
    if (!hasRelease)
        await run('gh', 'release', 'create', CLI_TAG, '--verify-tag', '--title', CLI_TAG, '--notes', notes);
    await run('gh', 'repo', 'edit', '--description', cli.description, '--homepage', cli.homepage);
}

export async function checkPinAges(run: Run, now: number): Promise<void> {
    const days = generalTableSchemas.dependencies.unwrap().parse({}).min_release_age_days;
    const cutoff = now - days * MILLISECONDS_PER_DAY;
    const pins = Object.entries(listPackagePins(readConfigurations().values().toArray()).npm).filter(
        ([name]) => !GSPOT_PACKAGES.includes(name),
    );
    const young: string[] = [];
    for (let start = 0; start < pins.length; start += LOOKUP_BATCH) {
        const batch = pins.slice(start, start + LOOKUP_BATCH);
        const releases = await Promise.all(batch.map(([name, version]) => readPublishTime(run, name, version)));
        for (const { pin, released } of releases) {
            if (released > now)
                throw new Error(`The publish time for ${pin} is in the future. Check the registry and your clock.`);
            if (released > cutoff) young.push(`${pin} came out on ${new Date(released).toISOString()}.`);
        }
    }
    if (young.length > 0)
        throw new Error(
            `${young.join('\n')}\nPin older versions or wait for the ${String(days)} days set by dependencies.min_release_age_days.`,
        );
}

export async function checkWorkflows(run: Run, commit: string): Promise<void> {
    const head = commitSchema.parse(commit);
    for (const workflow of ['tests.yml', 'gspot.yml']) {
        const filters = workflow === 'tests.yml' ? ['--event', 'workflow_dispatch'] : [];
        const conclusion = await run(
            'gh',
            'run',
            'list',
            '--workflow',
            workflow,
            '--commit',
            head,
            ...filters,
            '--limit',
            '1',
            '--json',
            'conclusion',
            '--jq',
            '.[0].conclusion',
        );
        if (conclusion === 'success') continue;
        const fix =
            workflow === 'tests.yml' ? ' Run gh workflow run tests.yml --ref main to test all three systems.' : '';
        throw new Error(`${workflow} has not passed on ${head}.${fix}`);
    }
}

export async function runRelease(action: Action, run: Run): Promise<void> {
    if (action.name !== 'release' && action.tag !== CLI_TAG) throw new Error(`The CLI version requires ${CLI_TAG}.`);
    if (action.name === 'release' && (await run('git', 'branch', '--show-current')) !== 'main')
        throw new Error('Run the release on main.');
    const head = await checkTree(run);
    await checkWorkflows(run, head);
    const packages = [];
    for (const target of PACKAGES) packages.push(await checkPackage(run, target, head, action));
    if (action.name === 'release') await createRelease(run, head, packages, readNotes(action.changelog, cli.version));
    else await publishPackages(run, head, packages, action.name);
}
