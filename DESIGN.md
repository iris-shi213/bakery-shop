# Design reference

Where every design value lives, so you (or Claude Code) can find and change it fast.

The customer page follows the "Bakery Order Web v2" design: white page, dark-brown ink, cream shapes behind cut-out breads, gold "score line" accents, a kraft-paper cart drawer and a receipt-style order ticket.

- **Customer page colors and fonts:** `css/shop.css` → `:root { ... }` at the top. These override the shared values, so the admin is not affected.
- **Admin colors and fonts:** `css/style.css` → `:root { ... }` (shared base; the admin uses these as they are).

## Colors (customer page) — `css/shop.css` `:root`

| Variable | Value | Used for |
|---|---|---|
| `--ink` / `--accent` | `#2B140C` | Text, primary buttons, notice bar, cart pill, selected option/date, footer |
| `--gold` (also `--blue`) | `#B8692A` | Hover on buttons, handwritten count, score lines, low-stock text, care image top bar |
| `--gold-light` | `#E9B872` | Cart badge, score icon in the dark pill, footer score band, phone cart bar button |
| `--cream` | `#FBF1E3` | Blob / oval behind breads, detail picture background, chips |
| `--kraft` | `#D9B98E` | Cart and "order placed" drawers |
| `--input-bg` | `#FBF4EA` | Text fields |
| `--thumb-bg` | `#F4E6D1` | Cart line thumbnails |
| `--line` | `#EFE7DE` | Hairlines (header, menu heading) |
| `--divider` | `#E2CDB3` | Small score band in the product detail |
| `--muted` | `#7A6355` | Secondary text |
| Overlay | `rgba(43,20,12,.5)` | `.sheet-backdrop` |

## Fonts (customer page) — `css/shop.css` `:root`

| Variable | Font | Used for |
|---|---|---|
| `--head` | Instrument Serif for English letters and numbers, Noto Sans SC 900 for Chinese | Shop name, hero title, menu title, product names, detail title, drawer titles |
| `--en` | Instrument Serif on the English page, Noto Sans SC on the Chinese page (Chinese prices are smaller: card 18px, total 22px, order list 16px) | Prices (and the English part of `--head`) |
| `--font` | Bricolage Grotesque (+ Noto Sans SC for Chinese) | Body text, buttons |
| `--hand` | Caveat / Long Cang | Handwritten item count in the cart |
| `--mono` | Space Mono | Receipt ticket |

Fonts load from Google Fonts in `index.html` (one `<link>`). The care-instructions image (`careImage()` in `js/shop.js`) uses Noto Sans SC 900 for titles.

## Sizes & spacing — `css/shop.css`

| Element | Selector | Current |
|---|---|---|
| Page content width | `--page-max` | 1200px |
| Page side padding | `--pad` | 16–32px (`clamp`) |
| Header height | `.head-in` | 72px (60px on phones) |
| Hero title | `.hero h1` | 40–76px |
| Menu title | `.menu-head h2` | 32px |
| Product name / price on card | `.card h3`, `.card .price` | 20px / 24px |
| Card picture ratio | `.art` | 4:3 |
| Gap between cards | `.grid` | 36–64px rows, 40px columns |
| Quick-add button | `.plus`, `.qty-pill`, `.stepper-pill` | 56px tall, opens to 152px |
| Product detail | `.sheet.modal` | max 940px wide, radius 28px |
| Cart drawer | `.sheet.drawer` | `min(460px, 100%)` wide, full height |

## Pictures

- **Cut-outs** (transparent PNG or WebP) are shown whole on a cream blob (menu) or oval (hero), slightly tilted, and tilt the other way on hover. `isCutout()` in `js/shop.js` decides by file type.
- **Normal photos** (JPEG) are cropped into a rounded 4:3 box.
- Admin uploads keep transparency (`compressImage()` in `js/api.js` saves WebP/PNG when the picture has a transparent background).
- Blob shapes: `blobPath()` / `BLOBS` in `js/shop.js`.

## Layout pieces — where to look

| Piece | HTML / JS | CSS |
|---|---|---|
| Notice bar | `index.html` `#notice` | `.notice-bar` |
| Header (logo, name, menu link, My orders, 中 / EN, cart pill) | `index.html` `.site-head` | `.site-head`, `.nav`, `.lang-btn`, `.cart-pill` |
| Hero (featured products, rotates every 3s; picture uploaded in Admin → product → 主推) | `index.html` `#banner`, `js/shop.js` → `renderBanner()` (`BANNER_MS`); editor in `js/admin.js` → `renderBannerEdit()` | `.hero-*`, `.pill`, `.oval` |
| Score-line divider | `js/shop.js` → `scoreBand()` | `.score-band` |
| Menu cards | `js/shop.js` → `renderGrid()`, `artHtml()` | `.card`, `.art`, `.card-info`, `.meta` |
| Quick-add (+ / 1× / − n +) | `js/shop.js` → `controlHtml()` | `.plus`, `.qty-pill`, `.stepper-pill` |
| Footer | `index.html` `.site-foot` | `.site-foot` |
| Phone cart bar | `index.html` `#cartBar` | `.cart-bar` (hidden on screens 720px and wider) |
| Product detail + photo gallery | `js/shop.js` → `openProduct()`, `galleryHtml()` | `.sheet.modal`, `.pd`, `.detail-pic`, `.gallery` |
| Cart drawer + date cards | `js/shop.js` → `openCheckout()` | `.sheet.drawer`, `.kraft`, `.dr-*`, `.cart-line`, `.day` |
| Order placed ticket + care popup | `js/shop.js` → `showDone()`, `showCare()`, `careImage()` | `.receipt`, `.tk-top`, `.care-modal` |
| My orders | `js/shop.js` → `openMyOrders()`, `showOrderDetail()` | `.order-row`, `.od-head`, `.manage` |
| Pickup location + map | `js/shop.js` → `locationHtml()` | `.loc`, `.map` |
| All customer-facing text (中文 / English) | `js/i18n.js` → `DICT` | — |
| Admin | `admin.html`, `js/admin.js` | `css/admin.css` |

## Quick recipes

- **Change the main color:** edit `--ink` (and `--accent`) in `css/shop.css`.
- **Change the accent gold:** edit `--gold` in `css/shop.css`.
- **Change a heading size:** find its selector above and edit `font-size` in `css/shop.css`.
- **Change wording:** edit `js/i18n.js` (both `zh` and `en`). Shop name, intro, notice and payment text are in Admin → Store settings, not in code.
