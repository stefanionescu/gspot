import { listAssets, readAssetText } from '#cli/system/package/assets.ts';

const text = readAssetText('src/configurations/language/bash/manifest.toml');
process.stdout.write(`${JSON.stringify({ text, files: listAssets('src/configurations') })}\n`);
