import { MAX_QTY } from '@/lib/cart';
import { MinusIcon, PlusIcon } from './icons';

export default function QtyStepper({ value, onChange, label, min = 1 }: { value: number; onChange: (n: number) => void; label: string; min?: number }) {
  return (
    <div className="qty" role="group" aria-label={`Quantité, ${label}`}>
      <button type="button" className="qty__btn" onClick={() => onChange(value - 1)} disabled={value <= min && min > 0} aria-label="Retirer une pièce">
        <MinusIcon width={16} height={16} />
      </button>
      <output className="qty__value" aria-live="polite">{value}</output>
      <button type="button" className="qty__btn" onClick={() => onChange(value + 1)} disabled={value >= MAX_QTY} aria-label="Ajouter une pièce">
        <PlusIcon width={16} height={16} />
      </button>
    </div>
  );
}
