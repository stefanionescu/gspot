import {
    siCss,
    siExpo,
    siRuff,
    siYaml,
    siAstro,
    siBiome,
    siFlask,
    siHtml5,
    siReact,
    siSwift,
    siDjango,
    siDocker,
    siEslint,
    siNestjs,
    siPython,
    siSvelte,
    siExpress,
    siFastapi,
    siGnubash,
    siMarkdown,
    siPrettier,
    siSupabase,
    siVuedotjs,
    siNextdotjs,
    siCloudflare,
    siJavascript,
    siPostgresql,
    siTypescript,
    siGithubactions,
} from 'simple-icons';

// logo contrast
export const LOGO_MIN_CONTRAST = 3;
// A logo color under the WCAG contrast of essential graphics on the dark canvas draws the logo in the strong text color:
// white on dark pages, as Next.js and Django draw their own logos on dark backgrounds, and black in the light docs theme.
export const LOGO_TEXT_COLOR = 'var(--color-text-strong)';

// logos
// Simple Icons names each logo by its slug, and the site uses the same names.
export const LOGOS = {
    astro: siAstro,
    biome: siBiome,
    cloudflare: siCloudflare,
    css: siCss,
    django: siDjango,
    docker: siDocker,
    eslint: siEslint,
    expo: siExpo,
    express: siExpress,
    fastapi: siFastapi,
    flask: siFlask,
    githubactions: siGithubactions,
    gnubash: siGnubash,
    html5: siHtml5,
    javascript: siJavascript,
    markdown: siMarkdown,
    nestjs: siNestjs,
    nextdotjs: siNextdotjs,
    postgresql: siPostgresql,
    prettier: siPrettier,
    python: siPython,
    react: siReact,
    ruff: siRuff,
    sql: {
        hex: '74A7D7',
        path: 'M2 5c0-2.5 4.5-4 10-4s10 1.5 10 4-4.5 4-10 4S2 7.5 2 5Zm0 3c2.3 1.8 6.3 2.5 10 2.5S19.7 9.8 22 8v4c0 2.5-4.5 4-10 4S2 14.5 2 12Zm0 7c2.3 1.8 6.3 2.5 10 2.5s7.7-.7 10-2.5v4c0 2.5-4.5 4-10 4S2 21.5 2 19Z',
    },
    supabase: siSupabase,
    svelte: siSvelte,
    swift: siSwift,
    typescript: siTypescript,
    vuedotjs: siVuedotjs,
    yaml: siYaml,
} as const;

// relative luminance
// WCAG 2 computes the relative luminance of an sRGB color from these weights and transfer constants.
export const CONTRAST_OFFSET = 0.05;
export const HEX_CHANNEL = /[\da-f]{2}/giu;
export const HEX_RADIX = 16;
export const LUMINANCE_WEIGHTS = [0.2126, 0.7152, 0.0722] as const;
export const SRGB_CHANNEL_MAX = 255;
export const SRGB_GAMMA = { offset: 0.055, scale: 1.055, exponent: 2.4 } as const;
export const SRGB_LINEAR_LIMIT = 0.04045;
export const SRGB_LINEAR_SLOPE = 12.92;
