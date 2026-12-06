import type { APIRoute } from 'astro';
import { LLMS_TEXT } from '#docs/config/setup.ts';

export const GET: APIRoute = () => new Response(LLMS_TEXT);
