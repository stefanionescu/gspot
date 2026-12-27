import { pathToFileURL } from 'node:url';

const [failure, bin = '', ...cliArguments] = process.argv.slice(2);
if (failure === 'version') Object.defineProperty(process, 'versions', { value: { node: '0.0.0' } });
else {
    process.on('newListener', (name) => {
        if (name !== 'unhandledRejection') return;
        queueMicrotask(() => {
            const error = new Error('Startup failed.');
            if (failure === 'exception') throw error;
            const { reject } = Promise.withResolvers<never>();
            reject(error);
        });
    });
}
process.argv = ['node', 'gspot', ...cliArguments];
await import(pathToFileURL(bin).href);
