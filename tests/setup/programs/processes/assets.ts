import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { listAssets, packageFolder } from '#cli/system/package/assets.ts';

const text = readFileSync(join(packageFolder, 'src/configurations/language/bash/manifest.toml'), 'utf8');
process.stdout.write(`${JSON.stringify({ text, files: listAssets('src/configurations') })}\n`);
