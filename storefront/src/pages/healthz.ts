import type { APIRoute } from 'astro';

/** Liveness for the container healthcheck; does not call the ERP. */
export const GET: APIRoute = () => new Response('ok', { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
