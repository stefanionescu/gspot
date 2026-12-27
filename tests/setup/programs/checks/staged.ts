import { parseArgs } from 'node:util';
import { statSync, existsSync } from 'node:fs';
import { EXECUTABLE_BITS } from '#cli/config/system.ts';
import { CHECK_STAGED_COPY_OPTIONS } from '#tests/config/setup/programs.ts';

const { values } = parseArgs({ options: CHECK_STAGED_COPY_OPTIONS });
if (values.write !== undefined) {
    const separator = values.write.indexOf('=');
    await Bun.write(values.write.slice(0, separator), values.write.slice(separator + 1));
}
const bytes = Buffer.from(await Bun.file(values.file ?? '').arrayBuffer());
const isExecutable = process.platform === 'win32' || (statSync(values.executable ?? '').mode & EXECUTABLE_BITS) !== 0;
const isIsolated = values.absent === undefined || !existsSync(values.absent);
process.exitCode = isIsolated && isExecutable && bytes.equals(Buffer.from(values.bytes ?? '', 'hex')) ? 0 : 1;
