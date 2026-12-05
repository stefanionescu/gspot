import type { z } from 'zod';
import type { RunCache } from '#cli/types/system.ts';
import { findReadableText } from '#cli/system/files/reads.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';

/**
Read a pyproject.toml.

@returns undefined when the file is missing or is not UTF-8.
*/
export function readPyproject(source: string | RunCache, path: string): Record<string, unknown> | undefined;

export function readPyproject<Value>(
    source: string | RunCache,
    path: string,
    schema: z.ZodType<Value>,
): Value | undefined;

export function readPyproject(source: string | RunCache, path: string, schema?: z.ZodType): unknown {
    const text = findReadableText(source, path);
    if (text === undefined) return undefined;
    return schema === undefined ? parseTomlFile(path, text) : parseTomlFile(path, text, schema);
}
