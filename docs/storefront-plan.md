# Tittawin storefront — plan

Public shop at **tittawin.com** (Astro + React islands). The ERP stays at **portal.tittawin.com** and is the
single source of truth: products, prices, stock, customers and orders all live in the Symfony API. The
storefront never holds its own catalogue.

## Architecture

```
browser ──► storefront (Astro SSR, node standalone, :4321)
               │  server-side fetch, never from the browser
               ▼
            nginx ─► Symfony  /api/store/*   (public, rate-limited)
                              /api/media/{id} (public product pictures)
```

- Browser actions (quote, place order, look up an order) go to the storefront's own `/api/*` routes, which
  forward to the ERP over the internal Docker network. No CORS opening, no ERP URL in the browser.
- Product pictures are served through the storefront at `/media/{id}` (proxy with a long cache).
- Catalogue responses are cached in memory for 60 s; edits made in the portal show up within a minute.

## ERP side (`backend/`)

| Endpoint | Purpose |
|---|---|
| `GET  /api/store/catalog` | Collections (categories) with their public, active, finished products, variants, prices incl. tax, availability, pictures |
| `GET  /api/store/products/{slug}` | One product, same shape |
| `POST /api/store/quote` | Server-priced cart: lines, totals, availability. The browser's prices are never trusted |
| `POST /api/store/orders` | Guest checkout. Matches or creates the customer by phone, creates a `SUBMITTED` order (channel `storefront`), returns reference + tracking token. Idempotency key, honeypot, rate limit |
| `GET  /api/store/orders/{token}` | Order tracking by private token |
| `POST /api/store/orders/lookup` | Reference + phone → token |

- Orders are created by a dedicated system user (`boutique@tittawin.local`) so they flow through the
  existing `CartService` / `OrderService` (pricing, tax, idempotency, references, history).
- Migration: `orders.channel`, `orders.tracking_token`.
- `app:seed-storefront`: storefront user + the 2026 catalogue (Piment, Grenade: 21 products, ~65 variants,
  pictures uploaded to MinIO). `--hide-others` hides demo products from the shop.

## Pages

| Route | Content |
|---|---|
| `/` | Hero (handmade in Nabeul), the two collections, Nabeul and harissa, signature pieces, the atelier, how ordering works, close |
| `/boutique` | Every piece; filter by collection, sort by price |
| `/collections/[slug]` | Piment (harissa red) / Grenade (pomegranate ruby): story + pieces |
| `/produits/[slug]` | Pictures, glaze and size choice with live picture swap, quantity, add to basket, availability, details, related pieces |
| `/panier` | Basket priced by the ERP |
| `/commande` | Guest checkout: name, phone, governorate, city, address, note; cash on delivery |
| `/commande/[token]` | Confirmation and live order status |
| `/suivi` | Find an order with its reference and phone |
| `/atelier` | Rahma Bouaoun, the name, the process, the prizes |
| `/contact` | Phone, WhatsApp, Facebook, the atelier in Elkwania |
| `/livraison-retours`, `/conditions-generales`, `/mentions-legales` | Policies (to be confirmed by the owner) |
| `404` | Lost page |

Global: header with basket count, basket drawer, toasts, footer with the full-width name, sitemap, robots,
Open Graph and Product JSON-LD.

## Libraries (Emil Kowalski's list)

base-ui (drawer dialog, accordion, radio groups) · Sonner (toasts) · motion (drawer and list motion) ·
NumberFlow (totals) · zustand (basket, persisted).

## Deploy

`storefront` service in `docker-compose.yml` (port 4321, `STORE_API_URL=http://nginx`). On Coolify route
`tittawin.com` → `storefront:4321` and `portal.tittawin.com` → `proxy:80`.
