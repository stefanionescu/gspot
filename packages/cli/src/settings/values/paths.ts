import { z } from 'zod';
import { existsSync } from 'node:fs';
import { sep, join, posix } from 'node:path';
import { isTable } from '#cli/system/tables.ts';
import { GspotError } from '#cli/system/errors.ts';
import { findSchemaAt, unwrapSchemaPipes } from '#cli/settings/lookup.ts';
import { scopeSchema, settingsSchema } from '#cli/schemas/settings/file.ts';
import { buildArgumentPath, stripTrailingSlashes } from '#cli/system/paths.ts';
import { escapeGlobLiteral, buildIgnoreMatcher } from '#cli/system/patterns.ts';
import { GLOB_EXCLUDE, GLOB_EXCLUSION, LOCAL_PATH_PREFIX } from '#cli/config/system.ts';
import { ESCAPED_GLOB_CHARACTERS, WINDOWS_SELECTOR_SEPARATOR } from '#cli/config/settings/file.ts';
import type { Setting, PathVisitor, SettingLocation, WrittenScopeTable } from '#cli/types/settings.ts';
import { GLOB_WILDCARD, GLOB_EXPRESSION, RECORD_PATHS_KEY, REASONED_VALUE_KEY } from '#cli/config/settings/values.ts';

// Windows treats glob escapes as folder separators. Resolve the drive and folders before the first escape natively.
function buildSelectorPath(root: string, cwd: string, path: string): string {
    const firstEscape = path.search(ESCAPED_GLOB_CHARACTERS);
    if (sep === '/' || firstEscape === -1) return buildArgumentPath(root, cwd, path, '--paths');
    const selector = path.replaceAll(WINDOWS_SELECTOR_SEPARATOR, '/');
    const prefix = selector.slice(0, selector.lastIndexOf('/', firstEscape) + 1);
    const pattern = posix.normalize(selector.slice(prefix.length));
    const escapeIndex = pattern.search(ESCAPED_GLOB_CHARACTERS);
    if (escapeIndex === -1) return buildArgumentPath(root, cwd, prefix + pattern, '--paths');
    const start = pattern.lastIndexOf('/', escapeIndex) + 1;
    const folder = buildArgumentPath(root, cwd, prefix + pattern.slice(0, start), '--paths');
    return stripTrailingSlashes(posix.join(folder, pattern.slice(start)));
}

function escapeLiteralPath(root: string, path: string, files: ReadonlyArray<{ path: string }>): string {
    const segments = path.split('/');
    for (let index = segments.length; index > 0; index -= 1) {
        const prefix = segments.slice(0, index).join('/');
        if (!GLOB_EXPRESSION.test(prefix)) return path;
        if (!existsSync(join(root, prefix))) continue;
        const literal = [escapeGlobLiteral(prefix), ...segments.slice(index)].join('/');
        if (GLOB_WILDCARD.test(prefix)) {
            const isPatternMatch = buildIgnoreMatcher([path]);
            const isLiteralMatch = buildIgnoreMatcher([literal]);
            const other = files.find((file) => isPatternMatch(file.path) && !isLiteralMatch(file.path));
            if (other !== undefined)
                throw new GspotError(
                    'arguments',
                    `--paths ${path} also matches ${other.path}. Write '${literal}' for the literal path, or choose a wider pattern that is not an existing name.`,
                );
        }
        return literal;
    }
    return path;
}

function mapTablePaths(schema: z.ZodType, value: object, visit: PathVisitor, location: SettingLocation): unknown {
    const { keyPath, names } = location;
    if (schema instanceof z.ZodRecord) {
        const role = (schema.keyType as z.ZodType).meta()?.path_role;
        return Object.fromEntries(
            Object.entries(value).map(([key, child]) => {
                const next = { keyPath: [...keyPath, key], names: [...names, key] };
                return [
                    role === undefined ? key : visit(key, next, role),
                    mapSettingPaths(schema.valueType as z.ZodType, child, visit, next),
                ];
            }),
        );
    }
    if (schema instanceof z.ZodObject)
        return Object.fromEntries(
            Object.entries(value).map(([key, child]) => {
                const field = schema.shape[key] as z.ZodType | undefined;
                const isUnnamed =
                    key === RECORD_PATHS_KEY ||
                    (key === REASONED_VALUE_KEY && Object.hasOwn(value, 'value') && Object.hasOwn(value, 'reason'));
                const next = { keyPath: [...keyPath, key], names: isUnnamed ? names : [...names, key] };
                return [key, field === undefined ? child : mapSettingPaths(field, child, visit, next)];
            }),
        );
    return value;
}

function mapNestedPaths(schema: z.ZodType, value: unknown, visit: PathVisitor, location: SettingLocation): unknown {
    const { keyPath, names } = location;
    if (schema instanceof z.ZodUnion) {
        const branch = schema.options.find((option) => z.safeParse(option, value).success) as z.ZodType;
        return mapSettingPaths(branch, value, visit, location);
    }
    if (schema instanceof z.ZodArray && Array.isArray(value))
        return value.map((element: unknown, index) =>
            mapSettingPaths(schema.element as z.ZodType, element, visit, { keyPath: [...keyPath, index], names }),
        );
    if (!isTable(value)) return value;
    return mapTablePaths(schema, value, visit, location);
}

function mapSettingPaths(schema: z.ZodType, value: unknown, visit: PathVisitor, location: SettingLocation): unknown {
    const input = unwrapSchemaPipes(schema);
    const role = input.meta()?.path_role;
    if (typeof value === 'string' && role !== undefined) return visit(value, location, role);
    return mapNestedPaths(input, value, visit, location);
}

/**
Visit each path that a settings table writes, through the schema of the root or of a [[scope]] record. The walk of the
root leaves out its [[scope]] records, because each one is a settings table of its own.
*/
export function visitWrittenPaths(
    { table, scopePath }: Pick<WrittenScopeTable, 'table' | 'scopePath'>,
    visit: PathVisitor,
): void {
    const written = Object.entries(table.written).filter(([key]) => key !== 'scope');
    mapSettingPaths(scopePath === '' ? settingsSchema : scopeSchema, Object.fromEntries(written), visit, {
        keyPath: [],
        names: [],
    });
}

/**
Join a setting path to the folder in front of it, by the role of the path. A glob or a build path escapes the folder, so
a folder name such as `(app)` or `[brand]` matches as written, and keeps a leading exclusion in front of the folder.
*/
export function joinScopeSelector(path: string, scopePath: string, role: NonNullable<Setting['path_role']>): string {
    if (scopePath === '') return path;
    if (role !== 'glob' && role !== 'build') return `${scopePath}/${path}`;
    const folder = escapeGlobLiteral(scopePath);
    return GLOB_EXCLUSION.test(path)
        ? `${GLOB_EXCLUDE}${folder}/${path.replace(GLOB_EXCLUSION, '')}`
        : `${folder}/${path}`;
}

/**
Turn a glob from the repository root into the glob from the folder of a scope, for a tool that runs there: the reverse of
joinScopeSelector. A glob whose first folder is `**` stays as it is, and a glob that starts with neither that nor the
escaped scope folder has no form there.
*/
export function buildScopePattern(pattern: string, scopePath: string): string | undefined {
    const sign = GLOB_EXCLUSION.test(pattern) ? GLOB_EXCLUDE : '';
    const source = pattern.replace(GLOB_EXCLUSION, '');
    if (scopePath === '' || source.startsWith('**/')) return pattern;
    const folder = escapeGlobLiteral(scopePath);
    return source.startsWith(`${folder}/`) ? `${sign}${source.slice(folder.length + 1)}` : undefined;
}

export function joinSettingPaths(key: string, value: unknown, scopePath: string): unknown {
    const schema = findSchemaAt(key.split('.'));
    return schema === undefined || value === undefined
        ? value
        : mapSettingPaths(
              schema,
              value,
              (path, _location, role) =>
                  joinScopeSelector(
                      role === 'build' && path.startsWith(LOCAL_PATH_PREFIX)
                          ? path.slice(LOCAL_PATH_PREFIX.length)
                          : path,
                      scopePath,
                      role,
                  ),
              { keyPath: key.split('.'), names: key.split('.') },
          );
}

export function buildArgumentPaths(
    root: string,
    cwd: string,
    paths: string[] | undefined,
    options: { stored?: boolean; files?: ReadonlyArray<{ path: string }> } = {},
): string[] | undefined {
    return paths?.map((path) => {
        const isNegative = GLOB_EXCLUSION.test(path);
        const relative = buildSelectorPath(root, cwd, path.replace(GLOB_EXCLUSION, ''));
        const selector = options.stored === true ? relative : escapeLiteralPath(root, relative, options.files ?? []);
        return isNegative ? `${GLOB_EXCLUDE}${selector}` : selector;
    });
}
