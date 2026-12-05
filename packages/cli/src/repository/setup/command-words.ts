import { QUOTE_MARK, UNQUOTED_COMMENT, BIN_FOLDER_PREFIX, COMMAND_SEPARATORS } from '#cli/config/repository/setup.ts';

/**
List the words of a shell command, without its comments and quote marks. The comments go first, because a quote mark
tells a quoted `#` from a comment. A program in node_modules/.bin/ reads as its bare name.
*/
export function listCommandWords(command: string): string[] {
    return command
        .replaceAll(UNQUOTED_COMMENT, '$1')
        .replaceAll(QUOTE_MARK, ' ')
        .split(COMMAND_SEPARATORS)
        .filter((word) => word !== '')
        .map((word) => word.replace(BIN_FOLDER_PREFIX, ''));
}
