import { posix } from 'node:path';
import { EDGE_SLASHES } from '#cli/config/parsers/formats.ts';
import type { DockerignorePattern } from '#cli/types/parsers/formats.ts';

/**
List the patterns of a `.dockerignore` file in order, without its comments and blank lines. A pattern loses the slashes
at its ends, and a leading `!` marks it negated.
*/
export function listDockerignorePatterns(text: string): DockerignorePattern[] {
    // The steps follow ReadAll in the ignore file reader of Docker, which skips a comment before it trims a line and
    // reads the `!` before it cleans the path.
    return text
        .split('\n')
        .filter((line) => !line.startsWith('#'))
        .map((line) => line.trim())
        .filter((line) => line !== '')
        .map((line) => {
            const isNegated = line.startsWith('!');
            const rest = (isNegated ? line.slice(1) : line).trim();
            const glob = rest === '' ? rest : posix.normalize(rest);
            return { negated: isNegated, glob: glob.replaceAll(EDGE_SLASHES, '') };
        });
}
