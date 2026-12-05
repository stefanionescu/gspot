import { createHash } from 'node:crypto';
import { dirname, basename } from 'node:path';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import type { GrammarName } from '#cli/types/parsers.ts';
import { formatCount } from '#cli/system/text/messages.ts';
import { OWNER_WRITABLE_FILE } from '#cli/config/system.ts';
import { mkdirSync, existsSync, readFileSync } from 'node:fs';
import { replaceBoundedFile } from '#cli/system/files/bounded.ts';
import type { RepositoryListing } from '#cli/types/repository.ts';
import { listSelectedConfigurations } from '#cli/settings/scopes.ts';
import type { ToolInstall, DownloadSession } from '#cli/types/tools.ts';
import { downloadArchive } from '#cli/tools/installers/network/downloads.ts';
import { buildGrammarPath, findGrammarByExtension } from '#cli/parsers/code/grammars.ts';

import {
    GRAMMAR_RELEASES,
    GRAMMAR_TOOL_NOUN,
    GRAMMAR_ARCHIVE_LIMIT,
    CONFIGURATION_GRAMMARS,
} from '#cli/config/tools/installers.ts';
import {
    TAG_GRAMMARS,
    GRAMMAR_NAMES,
    SWIFT_EXTENSION,
    COMPONENT_GRAMMARS,
    COMPONENT_EXTENSION,
} from '#cli/config/parsers/code.ts';

function listRepositoryGrammars(install: ToolInstall): GrammarName[] {
    const { repository, scopes } = install.session;
    const names = new Set<string | undefined>([
        ...listSelectedConfigurations(scopes).flatMap(({ name }) => CONFIGURATION_GRAMMARS[name] ?? []),
        ...repository.files.flatMap((file) => [
            findGrammarByExtension(file.path),
            ...file.tags.map((tag) => TAG_GRAMMARS[tag]),
            ...(COMPONENT_EXTENSION.test(file.path) ? Object.values(COMPONENT_GRAMMARS) : []),
        ]),
    ]);
    return GRAMMAR_NAMES.filter((name) => names.has(name));
}

/**
Download a grammar into the shared folder and check it against its SHA-256 value, unless that folder holds it. The
grammar moves into place from a staged file, because checks in other repositories read the shared folder at any time.
A failed verification names `rerun`, the command that downloads the grammar again.
*/
export async function downloadGrammar(grammar: GrammarName, session: DownloadSession, rerun: string): Promise<boolean> {
    const { url, sha256 } = GRAMMAR_RELEASES[grammar];
    const path = buildGrammarPath(grammar);
    if (existsSync(path) && createHash('sha256').update(readFileSync(path)).digest('hex') === sha256) return false;
    const bytes = await downloadArchive(session, {
        url,
        name: grammar,
        limit: GRAMMAR_ARCHIVE_LIMIT,
        sha256,
        refusal: `The ${grammar} grammar failed SHA-256 verification, so gspot kept no copy. Run ${rerun} again, and check that no proxy rewrites the download.`,
    });
    mkdirSync(dirname(path), { recursive: true });
    replaceBoundedFile(dirname(path), basename(path), { bytes, mode: OWNER_WRITABLE_FILE });
    return true;
}

/**
Download the Swift grammar when the listing holds a Swift file, because a read of the repository parses each one.
*/
export async function downloadSwiftGrammar(listing: RepositoryListing, session: DownloadSession): Promise<void> {
    if (listing.files.some(({ path }) => path.endsWith(SWIFT_EXTENSION)))
        await downloadGrammar('swift', session, GSPOT_INSTALL);
}

export async function installGrammars(install: ToolInstall): Promise<string> {
    const downloads = await Promise.all(
        listRepositoryGrammars(install).map((grammar) => downloadGrammar(grammar, install.session, install.rerun)),
    );
    const downloaded = downloads.filter(Boolean).length;
    return downloaded === 0 ? '' : `installed ${formatCount(downloaded, GRAMMAR_TOOL_NOUN)}`;
}
