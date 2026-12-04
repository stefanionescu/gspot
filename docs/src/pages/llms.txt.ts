import type { APIRoute } from 'astro';
import { LLMS_TEXT } from '#docs/config/reference.ts';

export const GET: APIRoute = () => new Response(LLMS_TEXT);
