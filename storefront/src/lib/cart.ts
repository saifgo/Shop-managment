/**
 * The basket lives in the browser (no account needed). Prices kept here are for display only: the ERP
 * prices every quote and every order again.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface CartLine {
  variantId: string;
  slug: string;
  name: string;
  variantName: string;
  price: string;
  image: string | null;
  qty: number;
}

interface CartState {
  lines: CartLine[];
  open: boolean;
  add: (line: Omit<CartLine, 'qty'>, qty?: number) => void;
  setQty: (variantId: string, qty: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
  setOpen: (open: boolean) => void;
  syncPrices: (prices: Record<string, string>, removed: string[]) => void;
}

export const MAX_QTY = 99;

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      open: false,
      add: (line, qty = 1) =>
        set((s) => {
          const existing = s.lines.find((l) => l.variantId === line.variantId);
          if (existing) {
            return { lines: s.lines.map((l) => (l === existing ? { ...l, ...line, qty: Math.min(MAX_QTY, l.qty + qty) } : l)) };
          }
          return { lines: [...s.lines, { ...line, qty: Math.min(MAX_QTY, qty) }] };
        }),
      setQty: (variantId, qty) =>
        set((s) => ({
          lines: qty <= 0 ? s.lines.filter((l) => l.variantId !== variantId) : s.lines.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(MAX_QTY, qty) } : l)),
        })),
      remove: (variantId) => set((s) => ({ lines: s.lines.filter((l) => l.variantId !== variantId) })),
      clear: () => set({ lines: [] }),
      setOpen: (open) => set({ open }),
      syncPrices: (prices, removed) =>
        set((s) => ({
          lines: s.lines
            .filter((l) => !removed.includes(l.variantId))
            .map((l) => (prices[l.variantId] && prices[l.variantId] !== l.price ? { ...l, price: prices[l.variantId] } : l)),
        })),
    }),
    {
      name: 'tittawin-panier',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lines: s.lines }),
    },
  ),
);

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.qty, 0);
export const cartTotal = (lines: CartLine[]) => lines.reduce((t, l) => t + Number(l.price) * l.qty, 0);
export const toItems = (lines: CartLine[]) => lines.map((l) => ({ variant_id: l.variantId, quantity: l.qty }));
