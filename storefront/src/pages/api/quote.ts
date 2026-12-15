import type { APIRoute } from 'astro';
import { ErpError, quote } from '@/lib/erp';
import { clientIp, json, readJson } from '@/lib/http';

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const body = await readJson(request);
  if (!body || !Array.isArray(body.items)) return json({ error: 'Panier invalide.' }, 400);
  try {
    return json(await quote(body.items, clientIp(request, clientAddress)));
  } catch (e) {
    const err = e instanceof ErpError ? e : new ErpError(500, 'Une erreur est survenue.');
    return json({ error: err.message }, err.status);
  }
};
