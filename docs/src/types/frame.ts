import type { ICONS } from '#docs/config/icons.ts';
import type { LOGOS } from '#docs/config/logos.ts';

export type IconName = keyof typeof ICONS;

export type LogoName = keyof typeof LOGOS;

/**
A file of `src/assets/art/`, the renders in the gspot material.
*/
export type ArtFile =
    | 'cover-0.4.8.png'
    | 'feature-agents.jpg'
    | 'feature-checks.jpg'
    | 'feature-ci.jpg'
    | 'feature-hooks.jpg'
    | 'hero.jpg'
    | 'mark-tile.png'
    | 'tile-astro.png'
    | 'tile-django.png'
    | 'tile-docker.png'
    | 'tile-fastapi.png'
    | 'tile-github-actions.png'
    | 'tile-javascript.png'
    | 'tile-nextjs.png'
    | 'tile-postgres.png'
    | 'tile-python.png'
    | 'tile-react.png'
    | 'tile-supabase.png'
    | 'tile-svelte.png'
    | 'tile-swift.png'
    | 'tile-typescript.png'
    | 'tile-vue.png';

export type ButtonKind = 'ghost' | 'primary';

export type HeaderVariant = 'docs' | 'site';

export type FooterColumn = { title: string; links: ReadonlyArray<{ label: string; href: string }> };

export type FeatureLink = { name: string; line: string; href: string; icon: IconName };

export type Integration = { slug: string; name: string; logo: LogoName };
