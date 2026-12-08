import type { APIRoute } from 'astro';
import cliPackage from '#cli-package' with { type: 'json' };
import { SITE_TITLE, CANVAS_COLOR } from '#docs/config/site.ts';

export const GET: APIRoute = () =>
    Response.json({
        name: SITE_TITLE,
        short_name: SITE_TITLE,
        description: cliPackage.description,
        start_url: '/',
        display: 'browser',
        background_color: CANVAS_COLOR,
        theme_color: CANVAS_COLOR,
        icons: [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
