import type { Integration } from '#docs/types/frame.ts';

// integrations
// The Integrations panel lists the stacks in this order, three to a row.
export const INTEGRATIONS = [
    { slug: 'typescript', name: 'TypeScript', logo: 'typescript' },
    { slug: 'javascript', name: 'JavaScript', logo: 'javascript' },
    { slug: 'python', name: 'Python', logo: 'python' },
    { slug: 'swift', name: 'Swift', logo: 'swift' },
    { slug: 'postgres', name: 'Postgres', logo: 'postgresql' },
    { slug: 'supabase', name: 'Supabase', logo: 'supabase' },
    { slug: 'nextjs', name: 'Next.js', logo: 'nextdotjs' },
    { slug: 'react', name: 'React', logo: 'react' },
    { slug: 'astro', name: 'Astro', logo: 'astro' },
    { slug: 'svelte', name: 'Svelte', logo: 'svelte' },
    { slug: 'vue', name: 'Vue', logo: 'vuedotjs' },
    { slug: 'django', name: 'Django', logo: 'django' },
    { slug: 'fastapi', name: 'FastAPI', logo: 'fastapi' },
    { slug: 'docker', name: 'Docker', logo: 'docker' },
    { slug: 'github-actions', name: 'GitHub Actions', logo: 'githubactions' },
] as const satisfies readonly Integration[];
// No integrations page exists, so the Integrations panel points to the list of the docs introduction.
export const INTEGRATIONS_INDEX = { label: 'All integrations', href: '/docs/#integrations' } as const;
