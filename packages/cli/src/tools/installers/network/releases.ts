import { GspotError } from '#cli/system/errors.ts';
import { MILLISECONDS_PER_DAY } from '#cli/config/system.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { npmReleaseSchema, pypiReleaseSchema } from '#cli/schemas/tools.ts';
import { findPackageRegistry } from '#cli/tools/installers/npm/lockfiles.ts';
import type { PackagePins, ToolInstall, ToolRelease } from '#cli/types/tools.ts';
import { prepareProxy, readBoundedResponse } from '#cli/tools/installers/network/downloads.ts';

import {
    NOT_FOUND_STATUS,
    RELEASE_PAGE_LIMIT,
    NPM_DEFAULT_REGISTRY,
    PYTHON_DEFAULT_INDEX_ORIGIN,
} from '#cli/config/tools/installers.ts';

/**
Read the registry page of a release. A registry that gspot cannot reach, that does not answer in time, or whose page
passes the byte limit gives no page. A network failure rejects with a TypeError, and the bounded read with a
GspotError. A canceled read throws the reason of the cancel.
*/
async function readReleasePage(install: ToolInstall, release: ToolRelease) {
    try {
        return await readBoundedResponse(install.session, {
            url: release.url,
            name: release.label,
            limit: RELEASE_PAGE_LIMIT,
        });
    } catch (error) {
        if (
            error instanceof GspotError ||
            error instanceof TypeError ||
            (error instanceof DOMException && error.name === 'TimeoutError')
        )
            return undefined;
        throw error;
    }
}

/**
Parse the publish time of a release from its registry page. A page that is not the JSON of a registry gives no lookup,
and a page that does not list the release gives a lookup without a time.
*/
function parseReleasePage(release: ToolRelease, text: string): { published: string | undefined } | undefined {
    try {
        return {
            published:
                release.kind === 'npm'
                    ? parseToolOutput(release.url, text, npmReleaseSchema).time[release.version]
                    : parseToolOutput(release.url, text, pypiReleaseSchema).urls[0]?.upload_time_iso_8601,
        };
    } catch (error) {
        if (error instanceof GspotError) return undefined;
        throw error;
    }
}

async function readReleaseState(install: ToolInstall, release: ToolRelease): Promise<'absent' | 'held' | undefined> {
    const page = await readReleasePage(install, release);
    if (page === undefined) return undefined;
    if (!page.ok) return page.status === NOT_FOUND_STATUS ? 'absent' : undefined;
    const lookup = parseReleasePage(release, page.bytes.toString('utf8'));
    if (lookup === undefined) return undefined;
    if (lookup.published === undefined) return 'absent';
    const oldest = Date.now() - install.releaseAgeDays * MILLISECONDS_PER_DAY;
    return new Date(lookup.published).getTime() > oldest ? 'held' : undefined;
}

export function listPythonReleases(pins: readonly string[]): ToolRelease[] {
    return pins.map((pin) => {
        const [name, version] = pin.split('==') as [string, string];
        return {
            label: pin,
            kind: 'python',
            version,
            url: `${PYTHON_DEFAULT_INDEX_ORIGIN}/pypi/${name}/${version}/json`,
        };
    });
}

/**
List the releases of the npm pins, each in the registry that the package manager environment names for its package.
*/
export function listNpmReleases(pins: PackagePins['npm'], environment: Record<string, string>): ToolRelease[] {
    return Object.entries(pins).map(([name, version]): ToolRelease => {
        const registry = findPackageRegistry(name, environment) ?? NPM_DEFAULT_REGISTRY;
        return {
            label: `${name}@${version}`,
            kind: 'npm',
            version,
            url: new URL(name.replace('/', '%2f'), registry.endsWith('/') ? registry : `${registry}/`).href,
        };
    });
}

/**
Say why the registry refused pinned tools that a failed resolution names. A release inside the hold waits for its age,
and a release that the registry does not have needs another pin. A registry that answers with an error or with a page gspot
cannot read, that gspot cannot reach, or that does not answer in time adds nothing.
*/
export async function explainReleaseAgeHold(
    install: ToolInstall,
    output: string,
    releases: readonly ToolRelease[],
): Promise<string> {
    const named = releases.filter((release) => output.includes(release.label));
    if (named.length === 0 || install.releaseAgeDays === 0) return '';
    prepareProxy();
    const releaseStates = await Promise.all(
        named.map(async (release) => {
            return { label: release.label, state: await readReleaseState(install, release) };
        }),
    );
    const absent = releaseStates.filter(({ state }) => state === 'absent').map(({ label }) => label);
    const held = releaseStates.filter(({ state }) => state === 'held').map(({ label }) => label);
    const days = String(install.releaseAgeDays);
    return [
        ...(absent.length === 0 ? [] : [`The registry has no release ${absent.join(', ')}.\n`]),
        ...(held.length === 0
            ? []
            : [
                  `${held.join(', ')} came out less than ${days} days ago. The setting dependencies.min_release_age_days holds back each release for ${days} days. Wait for the release to age, or lower the setting with gspot set dependencies.min_release_age_days <days> --reason "<why>".\n`,
              ]),
    ].join('');
}
