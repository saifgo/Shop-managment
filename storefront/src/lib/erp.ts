/**
 * Server-side client for the ERP's public shop API. Only Astro pages and endpoints import this: the
 * browser never talks to the ERP directly.
 */
import type { Catalog, Collection, Product, Quote, TrackedOrder } from './types';

const BASE = (import.meta.env.STORE_API_URL || process.env.STORE_API_URL || 'http://localhost:8088').replace(/\/$/, '');
const CATALOG_TTL_MS = 60_000;

export class ErpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit & { clientIp?: string } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body) headers.set('Content-Type', 'application/json');
  if (init.clientIp) headers.set('X-Forwarded-For', init.clientIp);

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers, signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new ErpError(503, 'La boutique est momentanément indisponible. Réessayez dans un instant.');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = data?.error?.message || 'Une erreur est survenue. Réessayez dans un instant.';
    throw new ErpError(res.status, res.status >= 500 ? 'La boutique est momentanément indisponible. Réessayez dans un instant.' : message);
  }
  return data as T;
}

let cache: { at: number; value: Catalog } | null = null;
let inflight: Promise<Catalog> | null = null;

function refresh(): Promise<Catalog> {
  inflight ??= call<Catalog>('/api/store/catalog')
    .then((value) => {
      cache = { at: Date.now(), value };
      return value;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/**
 * The whole catalogue. Fresh for a minute; after that the last copy is served at once while a new one is
 * fetched in the background, so visitors never wait on the ERP. If the ERP is down, the last copy stays.
 */
export async function getCatalog(): Promise<Catalog> {
  if (cache) {
    if (Date.now() - cache.at >= CATALOG_TTL_MS) refresh().catch(() => undefined);
    return cache.value;
  }
  return refresh();
}

/** Warm the cache when the server starts, so the first visitor does not pay for it. */
refresh().catch(() => undefined);

export async function getCollection(slug: string): Promise<Collection | null> {
  return (await getCatalog()).collections.find((c) => c.slug === slug) ?? null;
}

export async function allProducts(): Promise<Product[]> {
  return (await getCatalog()).collections.flatMap((c) => c.products);
}

export async function getProduct(slug: string): Promise<Product | null> {
  return (await allProducts()).find((p) => p.slug === slug) ?? null;
}

export const quote = (items: unknown, clientIp?: string) =>
  call<Quote>('/api/store/quote', { method: 'POST', body: JSON.stringify({ items }), clientIp });

export const placeOrder = (payload: unknown, clientIp?: string) =>
  call<{ reference: string; token: string; total: string }>('/api/store/orders', { method: 'POST', body: JSON.stringify(payload), clientIp });

export const trackOrder = (token: string, clientIp?: string) =>
  call<TrackedOrder>(`/api/store/orders/${encodeURIComponent(token)}`, { clientIp });

export const lookupOrder = (reference: string, phone: string, clientIp?: string) =>
  call<{ token: string }>('/api/store/orders/lookup', { method: 'POST', body: JSON.stringify({ reference, phone }), clientIp });

export async function media(id: string): Promise<Response> {
  return fetch(`${BASE}/api/media/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(15_000) });
}
