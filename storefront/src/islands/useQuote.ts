import { useEffect, useRef, useState } from 'react';
import { toItems, useCart, type CartLine } from '@/lib/cart';
import type { Quote } from '@/lib/types';

/** Prices the basket on the server whenever it changes, and brings stored display prices up to date. */
export function useQuote(lines: CartLine[], enabled: boolean) {
  const syncPrices = useCart((s) => s.syncPrices);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const key = JSON.stringify(toItems(lines));
  const seq = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    if (lines.length === 0) {
      setQuote(null);
      return;
    }
    const id = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch('/api/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: JSON.parse(key) }) });
        const data = await res.json();
        if (id !== seq.current) return;
        if (!res.ok) throw new Error(data?.error || 'Impossible de calculer le panier.');
        const q = data as Quote;
        setQuote(q);
        setError(null);
        const prices = Object.fromEntries(q.lines.map((l) => [l.variant_id, l.unit_price]));
        const changed = lines.some((l) => prices[l.variantId] && prices[l.variantId] !== l.price);
        if (q.removed.length) setNotice('Certaines pièces ne sont plus en vente et ont été retirées de votre panier.');
        else if (changed) setNotice('Les prix de votre panier ont été mis à jour.');
        if (q.removed.length || changed) syncPrices(prices, q.removed);
      } catch (e) {
        if (id === seq.current) setError(e instanceof Error ? e.message : 'Impossible de calculer le panier.');
      } finally {
        if (id === seq.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  return { quote, error, loading, notice };
}
