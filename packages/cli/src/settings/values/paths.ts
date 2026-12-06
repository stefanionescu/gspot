import { z } from 'zod';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { buildArgumentPath } from '#cli/system/paths.ts';
import { findSchemaAt, unwrapSchemaPipes } from '#cli/settings/lookup.ts';
import { scopeSchema, settingsSchema } from '#cli/schemas/settings/file.ts';
import { GLOB_EXCLUDE, GLOB_EXCLUSION, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import { GLOB_BRACKETS, RECORD_PATHS_KEY, REASONED_VALUE_KEY } from '#cli/config/settings/values.ts';
import type { Setting, PathVisitor, SettingLocation, WrittenScopeTable } from '#cli/types/settings.ts';

function escapeLiteralPath(root: string, path: string): string {
    const segments = path.split('/');
    for (let index = segments.length; index > 0; index -= 1) {
        const prefix = segments.slice(0, index).join('/');
        if (!GLOB_BRACKETS.test(prefix)) return path;
        if (existsSync(join(root, prefix)))
            return [prefix.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`), ...segments.slice(index)].join(
                '/',
            );
    }
    return path;
}

function mapTablePaths(schema: z.ZodType, value: object, visit: PathVisitor, location: SettingLocation): unknown {
    const { keys, names } = location;
    if (schema instanceof z.ZodRecord) {
        const role = (schema.keyType as z.ZodType).meta()?.path_role;
        return Object.fromEntries(
            Object.entries(value).map(([key, child]) => {
                const next = { keys: [...keys, key], names: [...names, key] };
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
                const next = { keys: [...keys, key], names: isUnnamed ? names : [...names, key] };
                return [key, field === undefined ? child : mapSettingPaths(field, child, visit, next)];
            }),
        );
    return value;
}

function mapNestedPaths(schema: z.ZodType, value: unknown, visit: PathVisitor, location: SettingLocation): unknown {
    const { keys, names } = location;
    if (schema instanceof z.ZodUnion) {
        const branch = schema.options.find((option) => z.safeParse(option, value).success) as z.ZodType;
        return mapSettingPaths(branch, value, visit, location);
    }
    if (schema instanceof z.ZodArray && Array.isArray(value))
        return value.map((element: unknown, index) =>
            mapSettingPaths(schema.element as z.ZodType, element, visit, { keys: [...keys, index], names }),
        );
    if (typeof value !== 'object' || value === null || Array.isArray(value) || value instanceof Date) return value;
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
        keys: [],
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
    const folder = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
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
    const folder = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
    return source.startsWith(`${folder}/`) ? `${sign}${source.slice(folder.length + 1)}` : undefined;
}

export function joinSettingPaths(key: string, value: unknown, scopePath: string, buildFolder = ''): unknown {
    const schema = findSchemaAt(key.split('.'));
    return schema === undefined || value === undefined
        ? value
        : mapSettingPaths(
              schema,
              value,
              (path, _location, role) => joinScopeSelector(path, role === 'build' ? buildFolder : scopePath, role),
              { keys: key.split('.'), names: key.split('.') },
          );
}

export function buildArgumentPaths(root: string, cwd: string, paths: string[] | undefined): string[] | undefined {
    return paths?.map((path) => {
        const isNegative = GLOB_EXCLUSION.test(path);
        const selector = escapeLiteralPath(
            root,
            buildArgumentPath(root, cwd, path.replace(GLOB_EXCLUSION, ''), '--paths'),
        );
        return isNegative ? `${GLOB_EXCLUDE}${selector}` : selector;
    });
}
