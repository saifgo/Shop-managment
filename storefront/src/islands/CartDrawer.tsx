import { Drawer } from '@base-ui/react/drawer';
import NumberFlow from '@number-flow/react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { item, track } from '@/lib/analytics';
import { cartCount, cartTotal, useCart } from '@/lib/cart';
import { useMounted, usePrefersReducedMotion } from './hooks';
import { ArrowIcon, CloseIcon } from './icons';
import QtyStepper from './QtyStepper';

const priceFormat = { style: 'decimal', maximumFractionDigits: 3 } as const;

export default function CartDrawer() {
  const mounted = useMounted();
  const reduce = usePrefersReducedMotion();
  const { lines, open, setOpen, setQty, remove } = useCart();
  const count = mounted ? cartCount(lines) : 0;
  const total = mounted ? cartTotal(lines) : 0;

  useEffect(() => {
    if (!open || lines.length === 0) return;
    track('view_cart', { currency: 'TND', value: cartTotal(lines), items: lines.map((l) => item({ id: l.variantId, name: l.name, variant: l.variantName, price: l.price, quantity: l.qty })) });
    // Only when the drawer opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Drawer.Root open={open} onOpenChange={setOpen} swipeDirection="right">
      <Drawer.Portal>
        <Drawer.Backdrop className="drawer__backdrop" />
        <Drawer.Viewport className="drawer__viewport">
          <Drawer.Popup className="drawer">
            <div className="drawer__head">
              <Drawer.Title className="drawer__title">Votre panier</Drawer.Title>
              <Drawer.Close className="icon-btn" aria-label="Fermer le panier">
                <CloseIcon />
              </Drawer.Close>
            </div>

            {count === 0 ? (
              <div className="drawer__empty">
                <p className="drawer__empty-script">rien encore</p>
                <p>Votre panier est vide. Chaque pièce est façonnée à la main à Nabeul : prenez le temps de choisir.</p>
                <a className="btn" href="/boutique" onClick={() => setOpen(false)}>
                  Voir la boutique <ArrowIcon />
                </a>
              </div>
            ) : (
              <>
                <ul className="drawer__lines">
                  <AnimatePresence initial={false}>
                    {lines.map((l) => (
                      <motion.li
                        key={l.variantId}
                        className="line"
                        layout={!reduce}
                        initial={reduce ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0 }}
                        transition={{ duration: 0.26, ease: [0.23, 1, 0.32, 1] }}
                      >
                        <a className="line__pic" href={`/produits/${l.slug}`} tabIndex={-1} aria-hidden="true">
                          {l.image ? <img src={l.image} alt="" width={72} height={90} loading="lazy" /> : null}
                        </a>
                        <div className="line__body">
                          <a className="line__name" href={`/produits/${l.slug}`}>{l.name}</a>
                          <p className="line__variant">{l.variantName}</p>
                          <div className="line__row">
                            <QtyStepper value={l.qty} min={0} onChange={(n) => setQty(l.variantId, n)} label={l.name} />
                            <button type="button" className="line__remove" onClick={() => remove(l.variantId)}>Retirer</button>
                          </div>
                        </div>
                        <p className="line__price price">{(Number(l.price) * l.qty).toLocaleString('fr-TN', priceFormat)} DT</p>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
                <div className="drawer__foot">
                  <div className="drawer__total">
                    <span>Total estimé</span>
                    <strong className="price">
                      <NumberFlow value={total} format={priceFormat} locales="fr-TN" suffix=" DT" />
                    </strong>
                  </div>
                  <p className="drawer__note">Paiement à la livraison. Nous vous appelons pour confirmer la commande et la livraison.</p>
                  <a className="btn btn--red btn--block" href="/commande">Commander</a>
                  <a className="btn btn--ghost btn--block" href="/panier">Voir le panier</a>
                </div>
              </>
            )}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
