import { createRequire } from 'node:module';
import { statSync, readdirSync } from 'node:fs';
import { compareText } from '#cli/system/text/order.ts';
import { CLI_PACKAGE_JSON } from '#cli/config/system.ts';
import { readUnlessMissing } from '#cli/system/paths.ts';
import { sep, join, dirname, relative } from 'node:path';

export const packageFolder = dirname(createRequire(import.meta.url).resolve(CLI_PACKAGE_JSON));

export function listAssets(prefix: string): string[] {
    const folder = join(packageFolder, prefix);
    if (readUnlessMissing(() => statSync(folder)) === undefined) return [];
    return readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile())
        .map((file) => {
            const nativePath = relative(packageFolder, join(file.parentPath, file.name));
            return sep === '/' ? nativePath : nativePath.split(sep).join('/');
        })
        .toSorted((a, b) => compareText(a, b));
}
