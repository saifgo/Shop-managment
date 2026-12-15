/**
 * Audience measurement: Google Analytics 4 through Firebase, and Microsoft Clarity.
 *
 * Nothing loads before the visitor accepts. Events raised before that (or while the SDKs download) wait in a
 * small queue and are sent once measurement starts; if the visitor refuses, the queue is dropped. Both
 * services are configured on the server (see /api/analytics-config), so the shop runs fine with neither.
 */

type Params = Record<string, unknown>;
type Choice = 'granted' | 'denied';

interface AnalyticsConfig {
  firebase: Record<string, string | undefined> | null;
  clarity: string | null;
}

declare global {
  interface Window {
    clarity?: (...args: unknown[]) => void;
  }
}

const KEY = 'tittawin-mesure-v1';
const QUEUE_MAX = 50;
const queue: [string, Params][] = [];
let send: ((name: string, params: Params) => void) | null = null;
let disable: (() => void) | null = null;
let configPromise: Promise<AnalyticsConfig> | null = null;
let starting: Promise<void> | null = null;

export function getChoice(): Choice | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}

function saveChoice(choice: Choice) {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
}

export function getConfig(): Promise<AnalyticsConfig> {
  configPromise ??= fetch('/api/analytics-config')
    .then((r) => (r.ok ? r.json() : { firebase: null, clarity: null }))
    .catch(() => ({ firebase: null, clarity: null }));
  return configPromise;
}

export async function isConfigured(): Promise<boolean> {
  const c = await getConfig();
  return Boolean(c.firebase || c.clarity);
}

/** Record an event. GA4 names and parameters (view_item, add_to_cart, purchase…). */
export function track(name: string, params: Params = {}) {
  if (typeof window === 'undefined' || getChoice() === 'denied') return;
  if (send) {
    send(name, params);
    return;
  }
  if (queue.length < QUEUE_MAX) queue.push([name, params]);
}

function loadClarity(id: string) {
  if (window.clarity) return;
  const q: unknown[][] = [];
  const stub = (...args: unknown[]) => {
    q.push(args);
  };
  (stub as unknown as { q: unknown[][] }).q = q;
  window.clarity = stub;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.clarity.ms/tag/${encodeURIComponent(id)}`;
  document.head.appendChild(s);
  // Consent was given before loading: tell Clarity it may use cookies.
  window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
}

/** Clarity only gets the moments that matter for reading a session, not every GA4 event. */
const CLARITY_EVENTS = new Set(['add_to_cart', 'view_cart', 'begin_checkout', 'purchase']);

/** Start measurement if the visitor accepted. Safe to call more than once. */
export function start(): Promise<void> {
  if (getChoice() !== 'granted') return Promise.resolve();
  starting ??= (async () => {
    const config = await getConfig();
    const senders: ((name: string, params: Params) => void)[] = [];
    const stoppers: (() => void)[] = [];

    if (config.clarity) {
      loadClarity(config.clarity);
      senders.push((name, params) => {
        if (!CLARITY_EVENTS.has(name)) return;
        window.clarity?.('event', name);
        if (name === 'purchase' && typeof params.transaction_id === 'string') window.clarity?.('set', 'order', params.transaction_id);
      });
      stoppers.push(() => window.clarity?.('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }));
    }

    if (config.firebase) {
      try {
        const [{ initializeApp, getApps }, analyticsSdk] = await Promise.all([import('@firebase/app'), import('@firebase/analytics')]);
        if (await analyticsSdk.isSupported()) {
          const app = getApps()[0] ?? initializeApp(config.firebase as Record<string, string>);
          let analytics;
          try {
            analytics = analyticsSdk.initializeAnalytics(app, { config: { send_page_view: true } });
          } catch {
            // Accepted again after a refusal on the same page: reuse the instance and switch it back on.
            analytics = analyticsSdk.getAnalytics(app);
            analyticsSdk.setAnalyticsCollectionEnabled(analytics, true);
          }
          senders.push((name, params) => analyticsSdk.logEvent(analytics, name as string, params));
          stoppers.push(() => analyticsSdk.setAnalyticsCollectionEnabled(analytics, false));
        }
      } catch {
        /* blocked by an extension or offline: the shop works without it */
      }
    }

    send = (name, params) => senders.forEach((fn) => fn(name, params));
    disable = () => stoppers.forEach((fn) => fn());
    queue.splice(0).forEach(([n, p]) => send?.(n, p));
  })();
  return starting;
}

export function accept() {
  saveChoice('granted');
  void start();
}

export function refuse() {
  saveChoice('denied');
  queue.length = 0;
  disable?.();
  send = null;
  starting = null;
}

/** GA4 item from a shop line. */
export function item(p: { id: string; name: string; variant?: string; price: string | number; quantity?: number; collection?: string | null }) {
  return {
    item_id: p.id,
    item_name: p.name,
    item_variant: p.variant,
    item_category: p.collection ?? undefined,
    item_brand: 'Tittawin',
    price: Number(p.price),
    quantity: p.quantity ?? 1,
  };
}
