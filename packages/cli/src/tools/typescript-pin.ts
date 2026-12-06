import semver from 'semver';
import { findTool } from '#cli/manifests/tools.ts';
import type { SessionBase } from '#cli/types/tools.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { PACKAGE_JSON, JAVASCRIPT_LOCKFILES } from '#cli/config/parsers/projects.ts';
import { TYPESCRIPT_PACKAGE, TYPESCRIPT_ESLINT_TOOL } from '#cli/config/tools/programs.ts';
import { readLockedVersions, findNearestLockfile } from '#cli/parsers/projects/lockfiles.ts';

/**
Read the TypeScript version that the root lockfile resolves when Git tracks it, so every clone reads the same version.
With an empty index, the listed files count as tracked, so a listed lockfile counts.
*/
function readLockedTypescript(session: Pick<SessionBase, 'cache' | 'repository'>): string | undefined {
    const { cache, repository } = session;
    const found = findNearestLockfile(cache, '', JAVASCRIPT_LOCKFILES);
    if (
        found === undefined ||
        !(repository.index.length === 0 ? repository.files : repository.index)
            .map(({ path }) => path)
            .includes(found.path)
    )
        return undefined;
    return semver.valid(readLockedVersions(cache, '', found).get(TYPESCRIPT_PACKAGE)) ?? undefined;
}

function readProjectTypescript(session: Pick<SessionBase, 'cache' | 'repository'>): string | undefined {
    const root = session.repository.dependencyFiles.find(({ path }) => path === PACKAGE_JSON);
    const specifier = root?.installed[TYPESCRIPT_PACKAGE];
    if (specifier === undefined) return undefined;
    return semver.valid(specifier) ?? readLockedTypescript(session);
}

/**
Pin the tool project to the TypeScript version of the root package.json, so that type-aware ESLint reads the project
with the compiler that builds it. For a specifier that is not an exact version, such as a range, that version is the one
that the tracked root lockfile resolves. Without a version that typescript-eslint supports, the shipped pin stays. The
tool project, its lockfile, doctor, and the TypeScript checks all read this pin.
*/
export function pinProjectTypescript(
    configurations: Configuration[],
    session: Pick<SessionBase, 'cache' | 'repository'>,
): Configuration[] {
    const range = findTool(configurations, TYPESCRIPT_ESLINT_TOOL)?.peers?.[TYPESCRIPT_PACKAGE];
    const version = range === undefined ? undefined : readProjectTypescript(session);
    if (range === undefined || version === undefined || !semver.satisfies(version, range)) return configurations;
    return configurations.map((configuration) => ({
        ...configuration,
        tools: configuration.tools.map((tool) => {
            const npm = tool.installers['npm'];
            return npm?.name === TYPESCRIPT_PACKAGE
                ? { ...tool, version, installers: { ...tool.installers, npm: { ...npm, version } } }
                : tool;
        }),
    }));
}
