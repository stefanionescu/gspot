import { join } from 'node:path';
import { streamProcess } from '#cli/system/processes/run.ts';

const [exitCode = '0'] = process.argv.slice(2);
await streamProcess(
    [process.execPath, join(import.meta.dir, '../fakes/tool.ts'), '--print-pid', '--wait'],
    { cwd: process.cwd() },
    async (stdout) => {
        for await (const chunk of stdout) {
            process.stdout.write(chunk);
            // eslint-disable-next-line n/no-process-exit -- reason: the test checks that the CLI stops the descendant when this process exits at once.
            process.exit(Number(exitCode));
        }
    },
);
