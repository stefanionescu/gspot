import { join } from 'node:path';
import { writeSync, writeFileSync } from 'node:fs';

const [marker, line, exitCode] = process.argv.slice(2);
const descendant = Bun.spawn([process.execPath, join(import.meta.dir, '../fakes/tool.ts'), '--line', line!, '--wait'], {
    stdout: 'pipe',
    stderr: 'inherit',
});
for await (const chunk of descendant.stdout) {
    // The test can cancel as soon as the PID file appears. The output must reach the descriptor first.
    writeSync(process.stdout.fd, chunk);
    writeFileSync(marker!, `${String(process.pid)}\n${String(descendant.pid)}`);
    if (exitCode !== undefined) {
        // eslint-disable-next-line n/no-process-exit -- reason: the test checks that capture stops a descendant this parent leaves running.
        process.exit(Number(exitCode));
    }
}
