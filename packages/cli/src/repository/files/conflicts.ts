import { LINE_BREAK } from '#cli/config/system.ts';
import { readContents } from '#cli/system/files/reads.ts';
import { CONFLICT_END, CONFLICT_START, CONFLICT_SEPARATOR } from '#cli/config/repository/files.ts';

/**
List the merge-conflict marker lines of a text. A `=======` line counts only between a `<<<<<<<` line and a later
`>>>>>>>` line, because Markdown and reStructuredText underline a seven-letter title with it. Line numbers start at 1.
*/
export function listConflictMarkerLines(text: string): number[] {
    const markers: number[] = [];
    let separators: number[] | undefined;
    for (const [index, line] of text.split(LINE_BREAK).entries()) {
        if (CONFLICT_START.test(line)) {
            markers.push(index + 1);
            separators = [];
        } else if (CONFLICT_END.test(line)) {
            markers.push(...(separators ?? []), index + 1);
            separators = undefined;
        } else if (CONFLICT_SEPARATOR.test(line)) separators?.push(index + 1);
    }
    return markers;
}

export function listConflictedPaths(root: string, paths: string[]): string[] {
    const contents = readContents(root, paths);
    return paths.filter((path) => listConflictMarkerLines(contents.get(path)?.toString('utf8') ?? '').length > 0);
}
