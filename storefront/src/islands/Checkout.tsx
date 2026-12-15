import { useEffect, useMemo, useState } from 'react';
import NumberFlow from '@number-flow/react';
import { item, track } from '@/lib/analytics';
import { cartCount, cartTotal, toItems, useCart } from '@/lib/cart';
import { GOVERNORATES } from '@/lib/site';
import { useMounted } from './hooks';
import { ArrowIcon } from './icons';
import { useQuote } from './useQuote';

const priceFormat = { style: 'decimal', maximumFractionDigits: 3 } as const;
const REMEMBER = 'tittawin-coordonnees';

type Fields = { name: string; phone: string; email: string; governorate: string; city: string; address: string; postal_code: string; note: string };
const empty: Fields = { name: '', phone: '', email: '', governorate: 'Nabeul', city: '', address: '', postal_code: '', note: '' };

function newKey() {
  return (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
}

function validate(f: Fields): Partial<Record<keyof Fields, string>> {
  const e: Partial<Record<keyof Fields, string>> = {};
  if (f.name.trim().length < 2) e.name = 'Indiquez votre nom et prénom.';
  const digits = f.phone.replace(/\D/g, '');
  if (!(digits.length === 8 || (digits.startsWith('216') && digits.length === 11) || (f.phone.trim().startsWith('+') && digits.length >= 8))) e.phone = 'Un numéro à 8 chiffres, par exemple 99 269 645.';
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Cette adresse e-mail ne semble pas valide.';
  if (!f.governorate) e.governorate = 'Choisissez votre gouvernorat.';
  if (f.city.trim().length < 2) e.city = 'Indiquez votre ville.';
  if (f.address.trim().length < 4) e.address = 'Indiquez la rue, le numéro et un repère si besoin.';
  return e;
}

export default function Checkout() {
  const mounted = useMounted();
  const { lines, clear } = useCart();
  const { quote, error: quoteError } = useQuote(lines, mounted);
  const [fields, setFields] = useState<Fields>(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [key] = useState(newKey);
  const [website, setWebsite] = useState('');

  useEffect(() => {
    if (!mounted || lines.length === 0) return;
    const items = lines.map((l) => item({ id: l.variantId, name: l.name, variant: l.variantName, price: l.price, quantity: l.qty }));
    track('begin_checkout', { currency: 'TND', value: cartTotal(lines), items });
    // The purchase event is sent by the confirmation page, from the order the ERP recorded.
    try {
      sessionStorage.setItem('tittawin-derniere-commande', JSON.stringify(items));
    } catch {
      /* private mode */
    }
    // Once, when the page has read the basket.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(REMEMBER) || 'null');
      if (saved && typeof saved === 'object') setFields((f) => ({ ...f, ...saved, note: '' }));
    } catch {
      /* private mode */
    }
  }, []);

  const set = (k: keyof Fields) => (e: { target: { value: string } }) => {
    const next = { ...fields, [k]: e.target.value };
    setFields(next);
    if (touched) setErrors(validate(next));
  };

  const count = cartCount(lines);
  const total = quote ? Number(quote.total) : cartTotal(lines);
  const blocked = quote ? !quote.valid : false;

  const summary = useMemo(
    () =>
      lines.map((l) => {
        const q = quote?.lines.find((x) => x.variant_id === l.variantId);
        return { ...l, lineTotal: q ? Number(q.line_total) : Number(l.price) * l.qty };
      }),
    [lines, quote],
  );

  const submit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setTouched(true);
    const v = validate(fields);
    setErrors(v);
    if (Object.keys(v).length) {
      const first = document.querySelector<HTMLElement>(`[name="${Object.keys(v)[0]}"]`);
      first?.focus();
      return;
    }
    setSending(true);
    setServerError(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: toItems(lines),
          name: fields.name.trim(),
          phone: fields.phone.trim(),
          email: fields.email.trim() || null,
          governorate: fields.governorate,
          city: fields.city.trim(),
          address: fields.address.trim(),
          postal_code: fields.postal_code.trim() || null,
          note: fields.note.trim() || null,
          idempotency_key: key,
          website,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'La commande n’a pas pu être envoyée. Réessayez.');
      try {
        const { note: _note, ...keep } = fields;
        localStorage.setItem(REMEMBER, JSON.stringify(keep));
      } catch {
        /* private mode */
      }
      clear();
      window.location.assign(`/commande/${encodeURIComponent(data.token)}?merci=1`);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'La commande n’a pas pu être envoyée. Réessayez.');
      setSending(false);
    }
  };

  if (!mounted) return <div className="checkout checkout--loading" aria-busy="true" />;

  if (count === 0) {
    return (
      <div className="cart-empty">
        <p className="script">rien encore</p>
        <h2>Votre panier est vide</h2>
        <p className="lead">Ajoutez une pièce depuis la boutique, puis revenez ici pour commander.</p>
        <a className="btn" href="/boutique">Voir la boutique <ArrowIcon /></a>
      </div>
    );
  }

  const field = (k: keyof Fields, label: string, props: Record<string, unknown> = {}, hint?: string) => (
    <div className={`f f--${k}`}>
      <label className="label" htmlFor={`f-${k}`}>{label}</label>
      <input
        id={`f-${k}`}
        name={k}
        className="input"
        value={fields[k]}
        onChange={set(k)}
        aria-invalid={errors[k] ? true : undefined}
        aria-describedby={errors[k] ? `e-${k}` : hint ? `h-${k}` : undefined}
        {...props}
      />
      {errors[k] ? <p className="error-text" id={`e-${k}`}>{errors[k]}</p> : hint ? <p className="hint" id={`h-${k}`}>{hint}</p> : null}
    </div>
  );

  return (
    <form className="checkout" onSubmit={submit} noValidate data-clarity-mask="true">
      <div className="checkout__form">
        <fieldset className="checkout__group">
          <legend>Vos coordonnées</legend>
          {field('name', 'Nom et prénom', { autoComplete: 'name', required: true })}
          {field('phone', 'Téléphone', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', required: true, placeholder: '99 269 645' }, 'Nous vous appelons pour confirmer la commande.')}
          {field('email', 'E-mail (facultatif)', { type: 'email', autoComplete: 'email' })}
        </fieldset>

        <fieldset className="checkout__group">
          <legend>Livraison</legend>
          <div className="f f--governorate">
            <label className="label" htmlFor="f-governorate">Gouvernorat</label>
            <select id="f-governorate" name="governorate" className="select input" value={fields.governorate} onChange={set('governorate')} aria-invalid={errors.governorate ? true : undefined}>
              {GOVERNORATES.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          {field('city', 'Ville', { autoComplete: 'address-level2', required: true })}
          {field('address', 'Adresse', { autoComplete: 'street-address', required: true, placeholder: 'Rue, numéro, repère' })}
          {field('postal_code', 'Code postal (facultatif)', { autoComplete: 'postal-code', inputMode: 'numeric' })}
          <div className="f f--note">
            <label className="label" htmlFor="f-note">Un mot pour l’atelier (facultatif)</label>
            <textarea id="f-note" name="note" className="textarea" value={fields.note} onChange={set('note')} maxLength={500} placeholder="Une date, un émail, un cadeau à emballer…" />
          </div>
          {/* Hidden from people; bots fill it. */}
          <div className="hp" aria-hidden="true">
            <label htmlFor="f-website">Site web</label>
            <input id="f-website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>
        </fieldset>

        <fieldset className="checkout__group">
          <legend>Paiement</legend>
          <div className="pay">
            <span className="pay__check" aria-hidden="true" />
            <div>
              <p className="pay__title">En espèces, à la livraison</p>
              <p className="muted">Vous ne payez rien maintenant. Nous vous appelons pour confirmer les pièces, le délai et les frais de livraison.</p>
            </div>
          </div>
        </fieldset>
      </div>

      <aside className="summary summary--sticky" aria-label="Votre commande">
        <h2 className="summary__title">Votre commande</h2>
        <ul className="summary__lines">
          {summary.map((l) => (
            <li key={l.variantId}>
              <span className="summary__pic arch">{l.image ? <img src={l.image} alt="" width={56} height={70} /> : null}<span className="summary__qty">{l.qty}</span></span>
              <span className="summary__name">{l.name}<span className="muted">{l.variantName}</span></span>
              <span className="price">{l.lineTotal.toLocaleString('fr-TN', priceFormat)} DT</span>
            </li>
          ))}
        </ul>
        <div className="summary__total">
          <span>Total TTC</span>
          <strong className="price"><NumberFlow value={total} format={priceFormat} locales="fr-TN" suffix=" DT" /></strong>
        </div>
        <p className="summary__note">Hors frais de livraison, confirmés par téléphone.</p>
        {quoteError ? <p className="error-text" role="alert">{quoteError}</p> : null}
        {blocked ? <p className="error-text" role="alert">Une pièce n’est plus disponible. Revoyez votre panier.</p> : null}
        {serverError ? <p className="error-text" role="alert">{serverError}</p> : null}
        <button type="submit" className="btn btn--red btn--block" disabled={sending || blocked}>
          {sending ? 'Envoi en cours…' : 'Confirmer la commande'}
        </button>
        <a className="arrow-link summary__back" href="/panier">Modifier le panier</a>
      </aside>
    </form>
  );
}
