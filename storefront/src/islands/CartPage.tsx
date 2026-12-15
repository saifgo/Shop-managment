import NumberFlow from '@number-flow/react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { item, track } from '@/lib/analytics';
import { cartCount, cartTotal, useCart } from '@/lib/cart';
import { availabilityLabel } from '@/lib/format';
import { useMounted, usePrefersReducedMotion } from './hooks';
import { ArrowIcon } from './icons';
import QtyStepper from './QtyStepper';
import { useQuote } from './useQuote';

const priceFormat = { style: 'decimal', maximumFractionDigits: 3 } as const;

export default function CartPage() {
  const mounted = useMounted();
  const reduce = usePrefersReducedMotion();
  const { lines, setQty, remove } = useCart();
  const { quote, error, notice } = useQuote(lines, mounted);
  const count = cartCount(lines);
  const availability = Object.fromEntries((quote?.lines ?? []).map((l) => [l.variant_id, l.availability]));
  const total = quote ? Number(quote.total) : cartTotal(lines);

  useEffect(() => {
    if (!mounted || lines.length === 0) return;
    track('view_cart', { currency: 'TND', value: cartTotal(lines), items: lines.map((l) => item({ id: l.variantId, name: l.name, variant: l.variantName, price: l.price, quantity: l.qty })) });
    // Once, when the page has read the basket.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  if (!mounted) {
    return <div className="cart-page cart-page--loading" aria-busy="true" />;
  }

  if (count === 0) {
    return (
      <div className="cart-empty">
        <p className="script">rien encore</p>
        <h2>Votre panier est vide</h2>
        <p className="lead">Tajines, assiettes, tasses, grenades à poser : tout est façonné à la main dans l’atelier d’Elkwania.</p>
        <a className="btn" href="/boutique">Voir la boutique <ArrowIcon /></a>
      </div>
    );
  }

  return (
    <div className="cart-page">
      <div className="cart-page__lines">
        {notice ? <p className="notice" role="status">{notice}</p> : null}
        <ul>
          <AnimatePresence initial={false}>
            {lines.map((l) => (
              <motion.li
                key={l.variantId}
                className="cart-row"
                layout={!reduce}
                exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
                transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
              >
                <a className="cart-row__pic arch" href={`/produits/${l.slug}`} tabIndex={-1} aria-hidden="true">
                  {l.image ? <img src={l.image} alt="" width={120} height={150} loading="lazy" /> : null}
                </a>
                <div className="cart-row__body">
                  <a className="cart-row__name" href={`/produits/${l.slug}`}>{l.name}</a>
                  <p className="muted">{l.variantName}</p>
                  {availability[l.variantId] ? <p className="cart-row__avail">{availabilityLabel[availability[l.variantId]]}</p> : null}
                  <div className="cart-row__controls">
                    <QtyStepper value={l.qty} min={0} onChange={(n) => setQty(l.variantId, n)} label={l.name} />
                    <button type="button" className="line__remove" onClick={() => remove(l.variantId)}>Retirer</button>
                  </div>
                </div>
                <p className="cart-row__price price">{(Number(l.price) * l.qty).toLocaleString('fr-TN', priceFormat)} DT</p>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>

      <aside className="summary" aria-label="Récapitulatif">
        <h2 className="summary__title">Récapitulatif</h2>
        <dl className="summary__rows">
          <div><dt>{count} pièce{count > 1 ? 's' : ''}</dt><dd className="price"><NumberFlow value={total} format={priceFormat} locales="fr-TN" suffix=" DT" /></dd></div>
          <div><dt>Livraison</dt><dd>confirmée par téléphone</dd></div>
        </dl>
        <div className="summary__total">
          <span>Total TTC</span>
          <strong className="price"><NumberFlow value={total} format={priceFormat} locales="fr-TN" suffix=" DT" /></strong>
        </div>
        {error ? <p className="error-text" role="alert">{error}</p> : null}
        <a className="btn btn--red btn--block" href="/commande">Passer la commande</a>
        <p className="summary__note">Sans compte. Paiement en espèces à la livraison.</p>
      </aside>
    </div>
  );
}
