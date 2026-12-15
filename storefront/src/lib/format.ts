import type { Media, Product } from './types';

/** "85.000" → "85 DT"; "7.500" → "7,500 DT" (millimes shown only when there are some). */
export function dt(amount: string | number | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') return '';
  const n = typeof amount === 'number' ? amount : Number(amount);
  const whole = Number.isInteger(n);
  return `${n.toLocaleString('fr-TN', { minimumFractionDigits: whole ? 0 : 3, maximumFractionDigits: 3 })} DT`;
}

export function priceRange(p: Pick<Product, 'price_from' | 'price_to'>): string {
  if (!p.price_from) return '';
  if (p.price_from === p.price_to) return dt(p.price_from);
  return `dès ${dt(p.price_from)}`;
}

/** ERP pictures are served by the shop at /media/{id}; anything else is used as given. */
export function mediaUrl(m: Media | undefined | null): string | null {
  if (!m) return null;
  return m.stored || m.url.startsWith('/api/media/') ? `/media/${m.id}` : m.url;
}

export const availabilityLabel: Record<string, string> = {
  in_stock: 'En stock à l’atelier',
  made_to_order: 'Façonnée à la commande',
  sold_out: 'Épuisée pour le moment',
};

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}
