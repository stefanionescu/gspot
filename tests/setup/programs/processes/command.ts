const [program = '', ...commandArguments] = process.argv.slice(2);
const result = Bun.spawnSync([program, ...commandArguments], { stdout: 'pipe', stderr: 'inherit' });
process.stdout.write(result.stdout);
process.exitCode = result.exitCode;
