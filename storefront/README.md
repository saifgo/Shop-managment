# Tittawin storefront

The public shop at **tittawin.com**: Astro (server-rendered) with React islands. Products, prices, stock,
customers and orders all live in the ERP (`../backend`); this app only reads the public catalogue and places
guest orders through `/api/store/*`. See `../docs/storefront-plan.md`.

## Run locally

Requires Node 22.23+ or 24.

```bash
# ERP on :8088 with the shop catalogue seeded
HTTP_PORT=8088 docker compose -f ../docker-compose.dev.yml up -d
docker compose -f ../docker-compose.dev.yml exec api php bin/console app:seed-storefront --hide-others

cp .env.example .env      # STORE_API_URL=http://localhost:8088
npm install
npm run dev               # http://localhost:4321
```

`npm run build` type-checks and builds; `npm start` serves `dist/`.

## How it is put together

| Path | Role |
|---|---|
| `src/lib/erp.ts` | Server-side ERP client; catalogue cached 60 s |
| `src/pages/api/*` | Same-origin endpoints the browser calls (quote, order, lookup), forwarded to the ERP |
| `src/pages/media/[id].ts` | Product pictures from the ERP, cached for a year |
| `src/lib/cart.ts` | Basket (zustand, persisted in `localStorage`) |
| `src/islands/*` | React islands: cart button and drawer, product picker, basket, checkout, order lookup |
| `src/lib/site.ts` | Phone, Facebook, governorates, collection stories, photo credits |

Libraries: base-ui (drawer, radio groups), Sonner (toasts), motion (list and picture transitions),
NumberFlow (prices), zustand (basket).

## Audience measurement

Google Analytics 4 (through the Firebase SDK) and Microsoft Clarity, both optional and both off until a
visitor accepts the banner. Configure them on the server, no rebuild needed:

| Variable | Where to find it |
|---|---|
| `FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID`, `FIREBASE_MEASUREMENT_ID` (required), `FIREBASE_AUTH_DOMAIN`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID` | Firebase console › Project settings › Your apps › Web app › SDK configuration (Analytics must be enabled on the project) |
| `CLARITY_PROJECT_ID` | clarity.microsoft.com › Settings › Overview |

Events sent (GA4 e-commerce names): `page_view`, `view_item`, `add_to_cart`, `view_cart`, `begin_checkout`,
`purchase` (with the ERP order reference as `transaction_id`, TND). Clarity receives `add_to_cart`, `view_cart`,
`begin_checkout`, `purchase` as custom events, and masks the checkout form, the order page and the order lookup.
The code is in `src/lib/analytics.ts`, the banner in `src/components/Consent.astro`.
