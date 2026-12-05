import { writeFileSync } from 'node:fs';
import { WAIT_INTERVAL_MILLISECONDS } from '#tests/config/setup/programs.ts';

const [answer = 'clean'] = process.argv.slice(2);
const timer = setInterval(() => undefined, WAIT_INTERVAL_MILLISECONDS);

function cleanUp(): void {
    writeFileSync('cleaned', 'cleaned\n');
    process.exitCode = 3;
    clearInterval(timer);
}

// The handler comes before the ready file, so a stop that follows the ready file always reaches it.
if (answer === 'ignore') process.on('SIGTERM', () => undefined);
else process.once('SIGTERM', cleanUp);
writeFileSync('ready', 'ready\n');
