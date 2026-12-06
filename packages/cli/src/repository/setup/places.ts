import { isUtf8 } from 'node:buffer';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { YAML_EXTENSIONS } from '#cli/config/parsers/formats.ts';
import type { LintCommandPlace, LintCommandSearch } from '#cli/types/repository.ts';

import {
    COMMAND_FILES,
    GITLAB_CI_FILE,
    FOREIGN_CI_FILES,
    GITLAB_CI_FOLDER,
    GITHUB_WORKFLOWS_FOLDER,
} from '#cli/config/repository/setup.ts';

/**
Read the source files of the user's repository that hold commands, each with the kind of place it is. A file that is
not UTF-8 gives no place, as a missing file does, and `repository/encoding` reports it.
*/
export function readCommandPlaces({ root, files }: Pick<LintCommandSearch, 'root' | 'files'>): LintCommandPlace[] {
    const paths = files.filter(
        (file) => file.kind === 'source' && !(file.path === GSPOT_FOLDER || file.path.startsWith(`${GSPOT_FOLDER}/`)),
    );
    const sources = paths.flatMap(({ path: file }) => {
        const source =
            FOREIGN_CI_FILES.has(file) ||
            file === GITLAB_CI_FILE ||
            ((file.startsWith(GITHUB_WORKFLOWS_FOLDER) || file.startsWith(GITLAB_CI_FOLDER)) &&
                YAML_EXTENSIONS.some((extension) => file.endsWith(extension)))
                ? ('ci' as const)
                : COMMAND_FILES.find(({ path }) => path.test(file))?.source;
        return source === undefined ? [] : [{ file, source }];
    });
    return sources.flatMap(({ file, source }) => {
        const bytes = readOptionalBytes(root, file, file);
        return bytes === undefined || !isUtf8(bytes) ? [] : [{ file, text: bytes.toString('utf8'), source }];
    });
}
