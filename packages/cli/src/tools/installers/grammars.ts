import { mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, basename } from 'node:path';
import { OWNER_WRITABLE_FILE } from '#cli/config/system.ts';
import { readCacheFolder } from '#cli/system/environment.ts';
import { detectGrammar } from '#cli/parsers/code/grammars.ts';
import type { GrammarName } from '#cli/types/parsers/code.ts';
import { listSelectedConfigurations } from '#cli/settings/scopes.ts';
import type { ToolInstall, DownloadSession } from '#cli/types/tools.ts';
import { downloadArchive } from '#cli/tools/installers/network/downloads.ts';
import { readBoundedFile, replaceBoundedFile } from '#cli/system/files/bounded.ts';

import {
    GRAMMAR_RELEASES,
    GRAMMAR_TOOL_NOUN,
    GRAMMAR_ARCHIVE_LIMIT,
    CONFIGURATION_GRAMMARS,
} from '#cli/config/tools/installers.ts';
import {
    GRAMMAR_NAMES,
    GRAMMARS_FOLDER,
    COMPONENT_GRAMMARS,
    COMPONENT_EXTENSION,
    GRAMMAR_FILE_EXTENSION,
} from '#cli/config/parsers/code.ts';

function listRepositoryGrammars(install: ToolInstall): GrammarName[] {
    const { repository, scopes } = install.session;
    const names = new Set<string | undefined>([
        ...listSelectedConfigurations(scopes).flatMap(({ name }) => CONFIGURATION_GRAMMARS[name] ?? []),
        ...repository.files.flatMap((file) => [
            detectGrammar(file),
            ...(COMPONENT_EXTENSION.test(file.path) ? Object.values(COMPONENT_GRAMMARS) : []),
        ]),
    ]);
    return GRAMMAR_NAMES.filter((name) => names.has(name));
}

export function isGrammarInstalled(grammar: GrammarName): boolean {
    const folder = join(readCacheFolder(), GRAMMARS_FOLDER);
    const file = readBoundedFile(folder, `${grammar}${GRAMMAR_FILE_EXTENSION}`);
    if (file === undefined) return false;
    return createHash('sha256').update(file.bytes).digest('hex') === GRAMMAR_RELEASES[grammar].sha256;
}

/**
Download a grammar into the shared folder and check it against its SHA-256 value, unless that folder holds it. The
grammar moves into place from a staged file, because checks in other repositories read the shared folder at any time.
A failed verification names `rerun`, the command that downloads the grammar again.
*/
export async function downloadGrammar(grammar: GrammarName, session: DownloadSession, rerun: string): Promise<boolean> {
    const { url, sha256 } = GRAMMAR_RELEASES[grammar];
    const path = join(readCacheFolder(), GRAMMARS_FOLDER, `${grammar}${GRAMMAR_FILE_EXTENSION}`);
    if (isGrammarInstalled(grammar)) return false;
    const bytes = await downloadArchive(session, {
        url,
        name: grammar,
        limit: GRAMMAR_ARCHIVE_LIMIT,
        sha256,
        refusal: `The ${grammar} grammar failed SHA-256 verification, so gspot kept no copy. Run ${rerun} again, and check that no proxy rewrites the download.`,
    });
    session.cancelSignal?.throwIfAborted();
    mkdirSync(dirname(path), { recursive: true });
    replaceBoundedFile(dirname(path), basename(path), { bytes, mode: OWNER_WRITABLE_FILE });
    return true;
}

export async function installGrammars(install: ToolInstall): Promise<string> {
    const downloads = await Promise.all(
        listRepositoryGrammars(install).map((grammar) => downloadGrammar(grammar, install.session, install.rerun)),
    );
    const downloaded = downloads.filter(Boolean).length;
    if (downloaded === 0) return '';
    const grammarCount = `${String(downloaded)} ${GRAMMAR_TOOL_NOUN}${downloaded === 1 ? '' : 's'}`;
    return `installed ${grammarCount}`;
}
