import { useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { toast } from 'sonner';
import { item, track } from '@/lib/analytics';
import { useCart } from '@/lib/cart';
import { CheckIcon, PlusIcon } from './icons';

export interface CardVariant {
  id: string;
  name: string;
  price: string;
  attributes: Record<string, string>;
  soldOut: boolean;
}

export interface CardImage {
  src: string;
  alt: string;
}

function CardPhoto({ image, active, eager }: { image: CardImage; active: boolean; eager: boolean }) {
  const [attempt, setAttempt] = useState(0);
  if (attempt > 1) {
    return active ? <span className="pcard__unavailable">Photo indisponible</span> : null;
  }

  // A slow ERP image may have failed before this card hydrated. Retry it once.
  const retry = () => setAttempt(attempt + 1);
  return (
    <img
      key={attempt}
      ref={(node) => { if (node?.complete && !node.naturalWidth) retry(); }}
      onError={retry}
      src={image.src}
      alt={active ? image.alt : ''}
      aria-hidden={active ? undefined : true}
      className="pcard__img"
      data-on={active || undefined}
      width={600}
      height={750}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
    />
  );
}

interface Props {
  slug: string;
  name: string;
  priceLabel: string;
  detail: string;
  glazes: string[];
  variants: CardVariant[];
  images: CardImage[];
  tone: 'sage' | 'clay' | 'sand' | 'stone';
  eager?: boolean;
}

export const GLAZE_COLOURS: Record<string, string> = {
  blanc: '#f1ebdf',
  vert: '#2f5d45',
  rouge: '#a3261b',
  orange: '#d9772b',
};

const GLAZE = 'Émail';
const fmt = (p: string) => `${Number(p).toLocaleString('fr-TN', { maximumFractionDigits: 3 })} DT`;

/** A picture whose description names the glaze ("… émail vert") stands for that glaze. */
export function imageFor(images: CardImage[], glaze: string | null): number {
  if (!glaze) return 0;
  const i = images.findIndex((img) => img.alt.toLowerCase().includes(`émail ${glaze.toLowerCase()}`));
  if (i >= 0) return i;
  // No photo of this glaze: prefer one that shows every glaze over one of another single glaze.
  const all = images.findIndex((img) => !img.alt.toLowerCase().includes('émail '));
  return all >= 0 ? all : 0;
}

export default function ProductCardView({ slug, name, priceLabel, detail, glazes, variants, images, tone, eager }: Props) {
  const add = useCart((s) => s.add);
  const setCartOpen = useCart((s) => s.setOpen);
  const [glaze, setGlaze] = useState<string | null>(glazes[0] ?? null);
  const [hover, setHover] = useState(false);
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  // Hovering shows the second view of a piece, unless the swatches already drive the picture.
  const shown = glazes.length > 1 ? imageFor(images, glaze) : hover && images.length > 1 ? 1 : 0;
  const href = glazes.length > 1 && glaze ? `/produits/${slug}?email=${encodeURIComponent(glaze)}` : `/produits/${slug}`;
  const sellable = variants.filter((v) => !v.soldOut);
  const single = sellable.length === 1 ? sellable[0] : null;
  const rows = glaze && glazes.length > 1 ? sellable.filter((v) => v.attributes[GLAZE] === glaze) : sellable;

  const addVariant = (v: CardVariant) => {
    add({ variantId: v.id, slug, name, variantName: v.name, price: v.price, image: images[imageFor(images, v.attributes[GLAZE] ?? null)]?.src ?? null });
    setAdded(v.id);
    track('add_to_cart', { currency: 'TND', value: Number(v.price), items: [item({ id: v.id, name, variant: v.name, price: v.price })] });
    toast(`${name} ajouté au panier`, { description: v.name, action: { label: 'Voir le panier', onClick: () => setCartOpen(true) } });
    window.setTimeout(() => {
      setAdded(null);
      setOpen(false);
    }, 700);
  };

  const rowLabel = (v: CardVariant) =>
    Object.entries(v.attributes)
      .filter(([k]) => !(glazes.length > 1 && k === GLAZE))
      .map(([, val]) => val)
      .join(', ') || v.name;

  return (
    <article className={`pcard pcard--${tone}`}>
      <a className="pcard__link" href={href} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
        <div className="pcard__tile">
          <span className="pcard__niche" aria-hidden="true" />
          {images.map((img, i) => (
            <CardPhoto key={img.src} image={img} active={i === shown} eager={Boolean(eager && i === 0)} />
          ))}
          {!images.length && <span className="pcard__unavailable">Photo indisponible</span>}
        </div>
        <div className="pcard__meta">
          <h3 className="pcard__name">{name}</h3>
          <p className="pcard__price price">{priceLabel}</p>
        </div>
      </a>

      <div className="pcard__foot">
        {glazes.length > 1 ? (
          <div className="pcard__swatches" role="group" aria-label={`Émaux de ${name}`}>
            {glazes.map((g) => (
              <button
                key={g}
                type="button"
                className="swatch"
                aria-pressed={g === glaze}
                aria-label={`Émail ${g.toLowerCase()}`}
                title={g}
                onClick={() => setGlaze(g)}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setGlaze(g)}
              >
                <span style={{ background: GLAZE_COLOURS[g.toLowerCase()] ?? 'var(--paper-3)' }} />
              </button>
            ))}
          </div>
        ) : (
          <p className="pcard__detail">{detail}</p>
        )}
      </div>

      {single ? (
        <button type="button" className="quick-add" aria-label={`Ajouter ${name} au panier, ${fmt(single.price)}`} onClick={() => addVariant(single)}>
          {added ? <CheckIcon width={18} height={18} /> : <PlusIcon width={18} height={18} />}
        </button>
      ) : sellable.length > 1 ? (
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger className="quick-add" aria-label={`Ajouter ${name} au panier : choisir le modèle`}>
            <PlusIcon width={18} height={18} />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner side="bottom" align="end" sideOffset={10} collisionPadding={12} className="qa-positioner">
              <Popover.Popup className="qa">
                <Popover.Title className="qa__title">
                  {name}
                  {glaze && glazes.length > 1 ? <span className="muted">, émail {glaze.toLowerCase()}</span> : null}
                </Popover.Title>
                {glazes.length > 1 ? (
                  <div className="qa__glazes" role="group" aria-label="Émail">
                    {glazes.map((g) => (
                      <button key={g} type="button" className="qa__glaze" aria-pressed={g === glaze} onClick={() => setGlaze(g)}>
                        <span style={{ background: GLAZE_COLOURS[g.toLowerCase()] ?? 'var(--paper-3)' }} />
                        {g}
                      </button>
                    ))}
                  </div>
                ) : null}
                <ul className="qa__rows">
                  {rows.map((v) => (
                    <li key={v.id}>
                      <button type="button" className="qa__row" onClick={() => addVariant(v)} data-added={added === v.id || undefined}>
                        <span className="qa__label">{rowLabel(v)}</span>
                        <span className="qa__price price">{fmt(v.price)}</span>
                        <span className="qa__plus" aria-hidden="true">
                          {added === v.id ? <CheckIcon width={16} height={16} /> : <PlusIcon width={16} height={16} />}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <a className="qa__more" href={href}>Voir la pièce</a>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ) : null}
    </article>
  );
}
