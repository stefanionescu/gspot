import type { CarryoverRow } from '#cli/types/generation.ts';
import type { ConflictingConfig } from '#cli/types/repository.ts';

/**
Name the section of a shared file that each row reads, such as the `eslintConfig` key of `package.json`, so that a report
tells apart the rows of one file. A row takes the first section of its tool in the file, which is the one that the
carryover readers read, as the configs keep the order of the `replace` list of the tool.
*/
export function nameSharedSections(
    rows: readonly CarryoverRow[],
    configs: readonly ConflictingConfig[],
): CarryoverRow[] {
    return rows.map((row) => {
        const config = configs.find(({ path, tool, shared }) => shared && path === row.path && tool === row.tool);
        return config === undefined ? row : { ...row, section: config.table ?? config.key ?? config.tool };
    });
}
