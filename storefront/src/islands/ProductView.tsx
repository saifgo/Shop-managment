import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Radio } from '@base-ui/react/radio';
import NumberFlow from '@number-flow/react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import { item, track } from '@/lib/analytics';
import { useCart } from '@/lib/cart';
import { availabilityLabel } from '@/lib/format';
import type { Product, Variant } from '@/lib/types';
import { usePrefersReducedMotion } from './hooks';
import QtyStepper from './QtyStepper';
import { imageFor } from './ProductCardView';

export interface ViewImage {
  src: string;
  alt: string;
}

const GLAZE: Record<string, string> = {
  blanc: '#f1ebdf',
  vert: '#2f5d45',
  rouge: '#a3261b',
  orange: '#d9772b',
};

const priceFormat = { style: 'decimal', maximumFractionDigits: 3 } as const;

function matches(v: Variant, picked: Record<string, string>) {
  return Object.entries(picked).every(([k, val]) => v.attributes[k] === val);
}

export default function ProductView({ product, images, whatsapp, tone = 'sand', initialGlaze, children }: { product: Product; images: ViewImage[]; whatsapp: string; tone?: string; initialGlaze?: string | null; children?: ReactNode }) {
  const reduce = usePrefersReducedMotion();
  const add = useCart((s) => s.add);
  const setOpen = useCart((s) => s.setOpen);
  const options = product.options;
  const sellableFirst = product.variants.find((v) => v.availability !== 'sold_out') ?? product.variants[0];
  // A card's swatch opens the piece in that glaze (?email=Vert).
  const firstSellable =
    (initialGlaze && product.variants.find((v) => v.attributes['Émail'] === initialGlaze && v.availability !== 'sold_out')) || sellableFirst;
  const [picked, setPicked] = useState<Record<string, string>>({ ...firstSellable.attributes });
  const [qty, setQty] = useState(1);
  const [imageIndex, setImageIndex] = useState<number | null>(null);

  const variant = useMemo(() => product.variants.find((v) => matches(v, picked)) ?? firstSellable, [picked, product.variants, firstSellable]);

  // The picture follows the glaze: a photo whose description names the chosen value wins.
  const autoIndex = useMemo(() => imageFor(images, picked['Émail'] ?? null), [picked, images]);
  const shown = imageIndex ?? autoIndex;
  const image = images[shown];

  const choose = (name: string, value: string) => {
    const next = { ...picked, [name]: value };
    // Keep the other choices when that combination exists; otherwise move to the first piece with this value.
    const exact = product.variants.find((v) => matches(v, next));
    const fallback = exact ?? product.variants.find((v) => v.attributes[name] === value);
    setPicked(fallback ? { ...fallback.attributes } : next);
    setImageIndex(null);
  };

  const isAvailable = (name: string, value: string) => {
    const others = { ...picked, [name]: value };
    // The first option is always selectable; later ones depend on what is picked before them.
    const position = options.findIndex((o) => o.name === name);
    const before = Object.fromEntries(options.slice(0, position).map((o) => [o.name, others[o.name]]));
    return product.variants.some((v) => matches(v, { ...before, [name]: value }));
  };

  const soldOut = variant.availability === 'sold_out';

  useEffect(() => {
    track('view_item', {
      currency: 'TND',
      value: Number(firstSellable.price),
      items: [item({ id: firstSellable.id, name: product.name, variant: firstSellable.name, price: firstSellable.price, collection: product.collection?.name })],
    });
    // Once per page view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onAdd = () => {
    add(
      {
        variantId: variant.id,
        slug: product.slug,
        name: product.name,
        variantName: variant.name,
        price: variant.price,
        image: images[autoIndex]?.src ?? images[0]?.src ?? null,
      },
      qty,
    );
    track('add_to_cart', {
      currency: 'TND',
      value: Number(variant.price) * qty,
      items: [item({ id: variant.id, name: product.name, variant: variant.name, price: variant.price, quantity: qty, collection: product.collection?.name })],
    });
    toast(`${product.name} ajouté au panier`, {
      description: `${qty} × ${variant.name}`,
      action: { label: 'Voir le panier', onClick: () => setOpen(true) },
    });
    setQty(1);
  };

  return (
    <div className="pv">
      {children ? <div className="pv__head">{children}</div> : null}
      <div className="pv__gallery">
        <div className={`pv__stage pcard--${tone}`}>
          <span className="pv__niche" aria-hidden="true" />
          <AnimatePresence initial={false} mode="popLayout">
            {image ? (
              <motion.img
                key={image.src}
                src={image.src}
                alt={image.alt}
                width={900}
                height={1100}
                className="pv__img"
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
                fetchPriority="high"
              />
            ) : null}
          </AnimatePresence>
        </div>
        {images.length > 1 ? (
          <div className="pv__thumbs" role="group" aria-label="Photos de la pièce">
            {images.map((img, i) => (
              <button
                key={img.src}
                type="button"
                className="pv__thumb"
                aria-pressed={i === shown}
                aria-label={`Photo ${i + 1} : ${img.alt}`}
                onClick={() => setImageIndex(i)}
              >
                <img src={img.src} alt="" width={96} height={120} loading="lazy" />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="pv__buy">
        <p className="pv__price price" aria-live="polite">
          <NumberFlow value={Number(variant.price)} format={priceFormat} locales="fr-TN" suffix=" DT" />
        </p>

        {options.filter((o) => o.values.length > 1).map((option) => {
          const isGlaze = option.name.toLowerCase() === 'émail';
          return (
            <fieldset className="pv__option" key={option.name}>
              <legend className="pv__legend">
                {option.name} <span className="muted">· {picked[option.name]}</span>
              </legend>
              <RadioGroup value={picked[option.name]} onValueChange={(v) => choose(option.name, String(v))} className={`choices${isGlaze ? ' choices--glaze' : ''}`}>
                {option.values.map((value) => {
                  const ok = isAvailable(option.name, value);
                  return (
                    <label key={value} className="choice" data-disabled={!ok || undefined}>
                      <Radio.Root value={value} disabled={!ok} className="choice__radio">
                        {isGlaze ? <span className="choice__swatch" style={{ background: GLAZE[value.toLowerCase()] ?? 'var(--paper-3)' }} /> : null}
                        <span>{value}</span>
                      </Radio.Root>
                    </label>
                  );
                })}
              </RadioGroup>
            </fieldset>
          );
        })}

        <p className={`pv__availability is-${variant.availability}`}>
          <span className="dot" aria-hidden="true" />
          {availabilityLabel[variant.availability]}
          {variant.availability === 'made_to_order' ? <span className="pv__availability-note muted">Nous vous confirmons le délai par téléphone.</span> : null}
        </p>

        <div className="pv__actions">
          <QtyStepper value={qty} onChange={(n) => setQty(Math.max(1, n))} label={product.name} />
          <button type="button" className="btn btn--red pv__add" onClick={onAdd} disabled={soldOut}>
            {soldOut ? 'Épuisée' : 'Ajouter au panier'}
            {!soldOut ? (
              <span className="pv__add-total price">
                · <NumberFlow value={Number(variant.price) * qty} format={priceFormat} locales="fr-TN" suffix=" DT" />
              </span>
            ) : null}
          </button>
        </div>
        <a className="arrow-link pv__whatsapp" href={`${whatsapp}?text=${encodeURIComponent(`Bonjour Tittawin, une question sur : ${product.name} (${variant.name})`)}`} target="_blank" rel="noopener">
          Une question ? Écrivez-nous sur WhatsApp
        </a>
      </div>
    </div>
  );
}
