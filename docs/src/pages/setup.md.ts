import type { APIRoute } from 'astro';
import { SETUP_RUNBOOK } from '#docs/config/setup.ts';

export const GET: APIRoute = () => new Response(SETUP_RUNBOOK);
