import type { APIRoute } from 'astro';
import { ErpError, lookupOrder } from '@/lib/erp';
import { clientIp, json, readJson } from '@/lib/http';

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const body = await readJson(request);
  const reference = String(body?.reference ?? '').trim();
  const phone = String(body?.phone ?? '').trim();
  if (!reference || !phone) return json({ error: 'Indiquez la référence et le numéro de téléphone.' }, 400);
  try {
    return json(await lookupOrder(reference, phone, clientIp(request, clientAddress)));
  } catch (e) {
    const err = e instanceof ErpError ? e : new ErpError(500, 'Une erreur est survenue.');
    return json({ error: err.message }, err.status);
  }
};
