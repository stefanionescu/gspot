// nextjs tsc
export const AUTHORED_NEXT_ENV = '// Authored type declaration\n';
export const GENERATED_ROUTES = '// Generated routes\n';
export const NEXTJS_READER_SOURCE = `export default function read(): number {
    return 1;
}
`;
export const ROUTE_TYPES_COMMENT = '// Retained route types\n';

// route rules
export const NEXTJS_ROUTE_FILES = {
    'package.json': '{"private":true,"type":"module"}\n',
    'apps/first/pages/about.jsx': 'export default function About() { return <p>About</p>; }\n',
    'apps/first/pages/index.jsx': 'export default function Home() { return <a href="/about">About</a>; }\n',
    'apps/second/src/pages/about.jsx': 'export default function About() { return <p>About</p>; }\n',
    'apps/second/src/pages/index.jsx': 'export default function Home() { return <a href="/about">About</a>; }\n',
    'apps/empty/component.jsx': 'export function Empty() { return <p>Empty</p>; }\n',
};
