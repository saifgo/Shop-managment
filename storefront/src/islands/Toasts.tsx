import { Toaster } from 'sonner';

export default function Toasts() {
  return (
    <Toaster
      position="bottom-center"
      offset={20}
      toastOptions={{
        className: 'toast',
        style: { fontFamily: 'var(--font-text)', borderRadius: '18px', background: 'var(--ink)', color: 'var(--paper)', border: '0' },
      }}
    />
  );
}
