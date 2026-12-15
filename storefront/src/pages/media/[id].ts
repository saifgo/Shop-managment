import type { APIRoute } from 'astro';
import { media } from '@/lib/erp';

/** Product pictures from the ERP, served from the shop's own origin. Ids never change, so cache hard. */
export const GET: APIRoute = async ({ params }) => {
  const id = params.id ?? '';
  if (!/^[0-9A-Za-z]{26}$/.test(id)) return new Response('Not found', { status: 404 });
  try {
    const res = await media(id);
    if (!res.ok) return new Response('Not found', { status: 404 });
    return new Response(res.body, {
      headers: {
        'Content-Type': res.headers.get('Content-Type') ?? 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return new Response('Unavailable', { status: 503 });
  }
};
