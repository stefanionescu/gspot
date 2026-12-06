import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { IMPORT_DEPENDENCY_OPTIONS } from '#tests/config/setup/programs.ts';

const { values } = parseArgs({ options: IMPORT_DEPENDENCY_OPTIONS });
const modulePath = createRequire(join(process.cwd(), 'package.json')).resolve(values.name ?? '');
const { isPassing } = (await import(pathToFileURL(modulePath).href)) as { isPassing: boolean };
const pair = values.write ?? '';
const separator = pair.indexOf('=');
await Bun.write(pair.slice(0, separator), pair.slice(separator + 1));
process.exitCode = isPassing ? 0 : 1;
