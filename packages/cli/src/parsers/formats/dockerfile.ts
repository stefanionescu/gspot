import type { RunCache } from '#cli/types/system.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { DOCKER_INSTRUCTION } from '#cli/config/parsers/formats.ts';
import { LINE_CONTINUATION } from '#cli/config/parsers/projects.ts';
import type { DockerInstruction } from '#cli/types/parsers/formats.ts';

/**
Read the instructions of a tracked Dockerfile, each with the lines that a backslash continues joined into one.
*/
export function readDockerInstructions(cache: RunCache, path: string): DockerInstruction[] {
    const text = readTrackedText(cache, path);
    return Array.from(text.matchAll(DOCKER_INSTRUCTION), (match) => ({
        name: (match.groups?.['name'] ?? '').toUpperCase(),
        text: (match.groups?.['text'] ?? '').replaceAll(LINE_CONTINUATION, ' ').trim(),
        line: getPosition(text, match.index).line,
    }));
}
