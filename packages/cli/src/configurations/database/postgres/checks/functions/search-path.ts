import { SEARCH_PATH_SETTING } from '#cli/config/configurations/postgres/schema.ts';
import type { SearchPathKind, DatabaseFunction } from '#cli/types/configurations/postgres/schema.ts';
import { SAFE_SCHEMAS, EXPOSED_SCHEMAS, COPIED_SEARCH_PATH } from '#cli/config/configurations/postgres/functions.ts';

/**
Tell what the search_path of a function names. PostgreSQL reads each value of a SET search_path clause as one schema
name, so `'public, app'` names one schema.
*/
export function detectSearchPath(settings: DatabaseFunction['settings']): SearchPathKind {
    if (!settings.has(SEARCH_PATH_SETTING)) return 'missing';
    const schemas = settings.get(SEARCH_PATH_SETTING);
    if (schemas === undefined) return 'unknown';
    if (schemas.some((schema) => EXPOSED_SCHEMAS.has(schema))) return 'exposed';
    return schemas.every((schema) => SAFE_SCHEMAS.has(schema)) ? 'safe' : 'extra';
}

/**
Format the search_path clause of a function that sets one, with each schema as a string constant.
*/
export function formatSearchPath(settings: DatabaseFunction['settings']): string {
    const schemas = settings.get(SEARCH_PATH_SETTING);
    if (schemas === undefined) return COPIED_SEARCH_PATH;
    const values = schemas.map((schema) => `'${schema.replaceAll("'", "''")}'`);
    return `search_path = ${values.join(', ')}`;
}
