import { statSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { EXECUTABLE_BITS } from '#cli/config/system.ts';
import { CHECK_STAGED_COPY_OPTIONS } from '#tests/config/setup/programs.ts';

const { values } = parseArgs({ options: CHECK_STAGED_COPY_OPTIONS });
const pair = values.write ?? '';
const separator = pair.indexOf('=');
await Bun.write(pair.slice(0, separator), pair.slice(separator + 1));
const bytes = Buffer.from(await Bun.file(values.file ?? '').arrayBuffer());
const isExecutable = process.platform === 'win32' || (statSync(values.executable ?? '').mode & EXECUTABLE_BITS) !== 0;
process.exitCode = isExecutable && bytes.equals(Buffer.from(values.bytes ?? '', 'hex')) ? 0 : 1;
