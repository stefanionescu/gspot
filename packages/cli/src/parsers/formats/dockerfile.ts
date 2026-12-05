import { getPosition } from '#cli/system/text/positions.ts';
import type { DockerInstruction } from '#cli/types/parsers.ts';
import { DOCKER_INSTRUCTION } from '#cli/config/parsers/formats.ts';
import { LINE_CONTINUATION } from '#cli/config/parsers/projects.ts';

export function listDockerInstructions(text: string): DockerInstruction[] {
    return Array.from(text.matchAll(DOCKER_INSTRUCTION), (match) => ({
        name: (match.groups?.['name'] ?? '').toUpperCase(),
        text: (match.groups?.['text'] ?? '').replaceAll(LINE_CONTINUATION, ' ').trim(),
        line: getPosition(text, match.index).line,
    }));
}
