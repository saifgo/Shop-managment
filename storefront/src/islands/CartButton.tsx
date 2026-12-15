import { useEffect, useRef, useState } from 'react';
import NumberFlow from '@number-flow/react';
import { cartCount, useCart } from '@/lib/cart';
import { useMounted } from './hooks';
import { BagIcon } from './icons';

export default function CartButton() {
  const mounted = useMounted();
  const lines = useCart((s) => s.lines);
  const setOpen = useCart((s) => s.setOpen);
  const count = mounted ? cartCount(lines) : 0;
  const [bump, setBump] = useState(false);
  const prev = useRef(count);

  useEffect(() => {
    if (mounted && count > prev.current) {
      setBump(true);
      const t = setTimeout(() => setBump(false), 420);
      prev.current = count;
      return () => clearTimeout(t);
    }
    prev.current = count;
  }, [count, mounted]);

  return (
    <button
      type="button"
      className={`cart-button${bump ? ' is-bump' : ''}`}
      onClick={() => setOpen(true)}
      aria-label={`Ouvrir le panier, ${count} pièce${count > 1 ? 's' : ''}`}
    >
      <BagIcon />
      <span className="cart-button__label">Panier</span>
      <span className="cart-button__count" aria-hidden="true">
        <NumberFlow value={count} />
      </span>
    </button>
  );
}
