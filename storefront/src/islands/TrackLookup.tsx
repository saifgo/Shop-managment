import { useState } from 'react';

export default function TrackLookup() {
  const [reference, setReference] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const submit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (!reference.trim() || !phone.trim()) {
      setError('Indiquez la référence de la commande et le numéro de téléphone utilisé.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await fetch('/api/lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference, phone }) });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'Commande introuvable.');
      window.location.assign(`/commande/${encodeURIComponent(data.token)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Commande introuvable.');
      setSending(false);
    }
  };

  return (
    <form className="lookup" onSubmit={submit} noValidate data-clarity-mask="true">
      <div className="f">
        <label className="label" htmlFor="l-ref">Référence de la commande</label>
        <input id="l-ref" className="input" value={reference} onChange={(e) => setReference(e.target.value.toUpperCase())} placeholder="ORD-20261114-0001" autoComplete="off" />
      </div>
      <div className="f">
        <label className="label" htmlFor="l-phone">Téléphone</label>
        <input id="l-phone" className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="99 269 645" />
      </div>
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      <button className="btn btn--block" type="submit" disabled={sending}>{sending ? 'Recherche…' : 'Suivre ma commande'}</button>
    </form>
  );
}
