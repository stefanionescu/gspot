import { GspotError } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import { selectFormat } from '#cli/settings/tables.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import type { Scope, TableValues } from '#cli/types/settings.ts';
import { SQL_TAG, SQL_FILES } from '#cli/config/configurations/sql.ts';

/**
SQLFluff reads one file per scope. Resolve each actual SQL path before choosing the shared width so a later override
for one extension cannot silently change the others. A scope without SQL sources still needs a generated config.
*/
export function selectSqlFormat(session: Session, scope: Scope): TableValues['format'] {
    const base = scope.settings.tables.format;
    if (base.override.length === 0) return base;
    let first: { path: string; format: TableValues['format'] } | undefined;
    const files = session.repository.files.filter(
        (file) =>
            file.kind === 'source' &&
            file.tags.includes(SQL_TAG) &&
            selectScopePath(file.path, session.scopes) === scope.path,
    );
    for (const file of files) {
        const format = selectFormat(base, [file.path], '');
        first ??= { path: file.path, format };
        if (first.format.print_width !== format.print_width)
            throw new GspotError(
                'settings',
                `SQL files in the same scope need one format.print_width. ${first.path} uses ${String(first.format.print_width)} and ${file.path} uses ${String(format.print_width)}. Make the format.override widths agree or put the files in separate scopes.`,
            );
    }
    return first?.format ?? selectFormat(base, SQL_FILES, scope.path);
}
