# 周末烘焙接单 (Weekend Bakes) — ordering site

Small weekend bakery in San Diego. Customers (mostly Chinese-speaking, many open links inside WeChat) browse the menu, order for a pickup date, and pay offline (Zelle / WeChat transfer). The owner manages everything in the admin.

- Live site: https://bakeryorder213.netlify.app
- Admin: https://bakeryorder213.netlify.app/admin.html
- Hosting: Netlify, auto-deploys `main` from GitHub. PRs get a Deploy Preview.
- Data, images, admin login: Supabase (`config.js` holds the URL and the public publishable key; never put a secret/service_role key in the repo).

## Stack

Plain static site, no build step. ES modules loaded directly by the browser.

- `index.html` + `js/shop.js` — customer page
- `admin.html` + `js/admin.js` — admin (Chinese only)
- `js/api.js` — data layer. Two backends with the same interface: Supabase, or a **demo mode** backed by localStorage when `config.js` URL/key are empty
- `js/i18n.js` — customer-facing text, Chinese + English (`DICT.zh`, `DICT.en`). Default language is Chinese
- `css/style.css` (variables + shared), `css/shop.css`, `css/admin.css`
- `supabase/*.sql` — schema and numbered migrations
- `DESIGN.md` — where every color, font, size and layout piece lives

## Run locally

```
python3 -m http.server 8000
```
Open http://localhost:8000 (shop) and http://localhost:8000/admin.html. This uses the real Supabase data.
For a sandbox with sample data, temporarily blank `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `config.js` (demo mode; any email/password logs into the admin). Don't commit that change.

## Database rules (important)

- Business rules are enforced in Postgres functions, not only in the page: `place_order`, `lookup_order`, `customer_cancel_order`, `customer_change_pickup`, `set_order_status`, `order_deadline`.
- Customers never read `orders` directly. They go through `lookup_order` (order number + contact must match). The full pickup address lives in `private_settings` and is only returned by `lookup_order`.
- Order cutoff: 2:00 PM Pacific on the Friday before each pickup date (`order_deadline`, mirrored in `deadlineDate()` in `js/api.js`). Keep both in sync.
- Errors from the database are codes like `E_STOCK|<variant_id>|<n>`; `errorText()` in `js/shop.js` translates them via `js/i18n.js`.
- **Schema changes:** add a new numbered file in `supabase/` (next is `010-...sql`), make it safe to run twice, and mention in the PR that the owner must run it in the Supabase SQL Editor **before** merging. Also update the demo backend in `js/api.js` so demo mode keeps working.

## Conventions

- Commit messages, PR titles and PR descriptions in **English**.
- Work on a branch and open a PR; the owner reviews the Netlify Deploy Preview and merges. Don't push to `main` directly.
- Deploy Previews use the production database: test orders placed there are real; cancel them in the admin afterwards.
- Mobile-first (most customers are on phones, inside WeChat). Check narrow widths (~390px).
- WeChat's in-app browser blocks downloads and can't be relied on for autoplay; prefer long-press-to-save for images.
- Customer-facing strings go in `js/i18n.js` (both languages). Product/shop content comes from the database (`name`/`name_en` etc., English falls back to Chinese).
- Escape anything from the database before putting it in HTML (`escapeHtml` / `h`, `safeImg` for image URLs).
