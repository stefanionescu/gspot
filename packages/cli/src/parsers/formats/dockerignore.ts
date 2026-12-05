import { EDGE_SLASHES } from '#cli/config/parsers/formats.ts';
import type { DockerignorePattern } from '#cli/types/parsers.ts';

/**
List the patterns of a `.dockerignore` file in order, without its comments and blank lines. A pattern loses the slashes
at its ends, and a leading `!` marks it negated.
*/
export function listDockerignorePatterns(text: string): DockerignorePattern[] {
    return text
        .split('\n')
        .map((line) => line.trim().replaceAll(EDGE_SLASHES, ''))
        .filter((line) => line !== '' && !line.startsWith('#'))
        .map((line) => {
            const isNegated = line.startsWith('!');
            return { negated: isNegated, glob: isNegated ? line.slice(1) : line };
        });
}
