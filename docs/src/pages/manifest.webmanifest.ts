import type { APIRoute } from 'astro';
import { PALETTE, SITE_TITLE } from '#docs/config/site.ts';
import cliPackage from '#cli-package' with { type: 'json' };

export const GET: APIRoute = () =>
    Response.json({
        name: SITE_TITLE,
        short_name: SITE_TITLE,
        description: cliPackage.description,
        start_url: '/',
        display: 'browser',
        background_color: PALETTE.dark.black,
        theme_color: PALETTE.dark.black,
        icons: [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
