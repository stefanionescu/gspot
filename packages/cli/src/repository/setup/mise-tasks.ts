import { posix } from 'node:path';
import { DEFAULT_TASK_SUFFIX, TASK_NAME_SEPARATOR } from '#cli/config/repository/setup.ts';

/**
List the names that `mise run` takes for a file task, from its path below a tasks folder. A `_default` file names its
folder, and a file with an extension also runs by the name without it.
*/
export function listFileTaskNames(path: string): string[] {
    const { dir, base, name } = posix.parse(path);
    return [...new Set([base, name])].map((each) =>
        posix
            .join(dir, each)
            .replace(DEFAULT_TASK_SUFFIX, '')
            .replaceAll('/', () => TASK_NAME_SEPARATOR),
    );
}
