import type { z } from 'zod';
import { isUtf8 } from 'node:buffer';
import type { RunCache } from '#cli/types/system.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';

/**
@returns undefined when the file is missing or is not UTF-8.
*/
export function readPyproject(source: string | RunCache, path: string): Record<string, unknown> | undefined;

export function readPyproject<Value>(
    source: string | RunCache,
    path: string,
    schema: z.ZodType<Value>,
): Value | undefined;

export function readPyproject(source: string | RunCache, path: string, schema?: z.ZodType): unknown {
    const bytes = readOptionalBytes(source, path, path);
    const text = bytes === undefined || !isUtf8(bytes) ? undefined : bytes.toString('utf8');
    if (text === undefined) return undefined;
    return schema === undefined ? parseTomlFile(path, text) : parseTomlFile(path, text, schema);
}
