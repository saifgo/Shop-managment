import type { APIRoute } from 'astro';
import { getCatalog } from '@/lib/erp';

const STATIC = ['/', '/boutique', '/atelier', '/contact', '/livraison-retours', '/conditions-generales', '/mentions-legales'];

/** Every public page, collections and products included, read from the live catalogue. */
export const GET: APIRoute = async ({ site }) => {
  const base = site ?? new URL('https://tittawin.com');
  let dynamic: string[] = [];
  try {
    const catalog = await getCatalog();
    dynamic = [
      ...catalog.collections.map((c) => `/collections/${c.slug}`),
      ...catalog.collections.flatMap((c) => c.products.map((p) => `/produits/${p.slug}`)),
    ];
  } catch {
    dynamic = [];
  }
  const urls = [...STATIC, ...dynamic].map((path) => `  <url><loc>${new URL(path, base).toString()}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
};
