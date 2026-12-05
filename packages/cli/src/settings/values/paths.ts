import { z } from 'zod';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { isTable } from '#cli/system/tables.ts';
import { GLOB_EXCLUDE } from '#cli/config/system.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { isReasonedValue } from '#cli/settings/values/written.ts';
import { scopeSchema, settingsSchema } from '#cli/schemas/settings/file.ts';
import { findSettingSchema, unwrapSchemaPipes } from '#cli/settings/lookup.ts';
import { escapeGlob, isGlobExclusion, stripGlobExclusion } from '#cli/system/patterns.ts';
import { isInFolder, buildArgumentPath, stripTrailingSlashes } from '#cli/system/paths.ts';
import type { PathVisitor, SettingLocation, WrittenScopeTable } from '#cli/types/settings.ts';
import { GLOB_BRACKETS, RECORD_PATHS_KEY, REASONED_VALUE_KEY } from '#cli/config/settings/values.ts';

function escapeLiteralPath(root: string, path: string): string {
    const segments = path.split('/');
    for (let index = segments.length; index > 0; index -= 1) {
        const prefix = segments.slice(0, index).join('/');
        if (!GLOB_BRACKETS.test(prefix)) return path;
        if (existsSync(join(root, prefix))) return [escapeGlob(prefix), ...segments.slice(index)].join('/');
    }
    return path;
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
    if (!isTable(value)) return value;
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
                const isUnnamed = key === RECORD_PATHS_KEY || (key === REASONED_VALUE_KEY && isReasonedValue(value));
                const next = { keys: [...keys, key], names: isUnnamed ? names : [...names, key] };
                return [key, field === undefined ? child : mapSettingPaths(field, child, visit, next)];
            }),
        );
    return value;
}

function mapSettingPaths(schema: z.ZodType, value: unknown, visit: PathVisitor, location: SettingLocation): unknown {
    const input = unwrapSchemaPipes(schema);
    const role = input.meta()?.path_role;
    if (typeof value === 'string' && role !== undefined) return visit(value, location, role);
    return mapNestedPaths(input, value, visit, location);
}

/**
Visit each path that a settings table writes, through the schema of the root or of a [[scope]] record. The walk of the
root leaves out its [[scope]] records, which `listSettingsTables` lists as tables of their own.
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

export function joinScopeSelector(path: string, scopePath: string): string {
    if (scopePath === '' || path === '') return path;
    return isGlobExclusion(path) ? `${GLOB_EXCLUDE}${scopePath}/${stripGlobExclusion(path)}` : `${scopePath}/${path}`;
}

export function joinSettingPaths(key: string, value: unknown, scopePath: string, buildFolder = ''): unknown {
    const schema = findSettingSchema(key);
    return schema === undefined || value === undefined
        ? value
        : mapSettingPaths(
              schema,
              value,
              (path, _location, role) => joinScopeSelector(path, role === 'build' ? buildFolder : scopePath),
              { keys: key.split('.'), names: key.split('.') },
          );
}

export function buildArgumentPaths(root: string, cwd: string, paths: string[] | undefined): string[] | undefined {
    return paths?.map((path) => {
        const isNegative = isGlobExclusion(path);
        const selector = escapeLiteralPath(root, buildArgumentPath(root, cwd, stripGlobExclusion(path), '--paths'));
        return isNegative ? `${GLOB_EXCLUDE}${selector}` : selector;
    });
}

export function isRuleFileExcluded(path: string, excluded: string): boolean {
    return isInFolder(`${GSPOT_PATHS.rules}/${path}`, stripTrailingSlashes(excluded));
}
