import type { APIRoute } from 'astro';
import { ErpError, placeOrder } from '@/lib/erp';
import { clientIp, json, readJson } from '@/lib/http';

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const body = await readJson(request);
  if (!body) return json({ error: 'Commande invalide.' }, 400);
  try {
    return json(await placeOrder(body, clientIp(request, clientAddress)), 201);
  } catch (e) {
    const err = e instanceof ErpError ? e : new ErpError(500, 'Une erreur est survenue.');
    return json({ error: err.message }, err.status);
  }
};
