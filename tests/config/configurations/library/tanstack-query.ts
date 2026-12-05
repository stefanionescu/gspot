export const UNSTABLE_CLIENT_SAMPLE = {
    files: {
        'src/app.js': `import { QueryClient } from "@tanstack/react-query";
const shared = new QueryClient();
export function App() {
    const client = new QueryClient();
    return [shared, client];
}
`,
    },
    expected: [{ file: 'src/app.js', rule: '@tanstack/query/stable-query-client', line: 4 }],
} as const;
