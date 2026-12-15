import type { APIRoute } from 'astro';

/**
 * Analytics settings, read from the server environment at request time so one Docker image works for any
 * Firebase project or Clarity id. Firebase web config and the Clarity id are public by design (they ship to
 * every browser that loads them); nothing secret is exposed here.
 */
const KEYS = [
  'FIREBASE_API_KEY',
  'FIREBASE_AUTH_DOMAIN',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_STORAGE_BUCKET',
  'FIREBASE_MESSAGING_SENDER_ID',
  'FIREBASE_APP_ID',
  'FIREBASE_MEASUREMENT_ID',
  'CLARITY_PROJECT_ID',
] as const;

/** Runtime environment first (Docker), then the dev server's .env. */
function readEnv(): Record<(typeof KEYS)[number], string | undefined> {
  const dev = import.meta.env as Record<string, string | undefined>;
  return Object.fromEntries(KEYS.map((k) => [k, (process.env[k] || dev[k] || '').trim() || undefined])) as Record<(typeof KEYS)[number], string | undefined>;
}

export const GET: APIRoute = () => {
  const env = readEnv();
  const firebase =
    env.FIREBASE_API_KEY && env.FIREBASE_APP_ID && env.FIREBASE_MEASUREMENT_ID && env.FIREBASE_PROJECT_ID
      ? {
          apiKey: env.FIREBASE_API_KEY,
          authDomain: env.FIREBASE_AUTH_DOMAIN || `${env.FIREBASE_PROJECT_ID}.firebaseapp.com`,
          projectId: env.FIREBASE_PROJECT_ID,
          storageBucket: env.FIREBASE_STORAGE_BUCKET || undefined,
          messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID || undefined,
          appId: env.FIREBASE_APP_ID,
          measurementId: env.FIREBASE_MEASUREMENT_ID,
        }
      : null;
  const clarity = env.CLARITY_PROJECT_ID && /^[a-z0-9]{6,20}$/i.test(env.CLARITY_PROJECT_ID) ? env.CLARITY_PROJECT_ID : null;

  return new Response(JSON.stringify({ firebase, clarity }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
};
