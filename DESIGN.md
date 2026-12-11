# Design reference

Where every design value lives, so you (or Claude Code) can find and change it fast.
All colors and fonts are CSS variables in `css/style.css` → `:root { ... }`. Change a variable once and it updates everywhere.

## Colors — `css/style.css` `:root`

| Variable | Value | Used for |
|---|---|---|
| `--bg` | `#fbf8f4` | Page background |
| `--card` | `#ffffff` | Panels, inputs, white surfaces |
| `--ink` | `#2a140c` | Main text |
| `--muted` | `#7d6558` | Secondary text, hints |
| `--line` | `#eadfd3` | Borders, dividers |
| `--accent` | `#200b00` | **Primary buttons** (Add to cart, Place order), bottom cart bar |
| `--accent-ink` | `#ffffff` | Text on primary buttons |
| `--blue` | `#8c3323` | **Brand rust**: notice banner, logo, selected date/option, quantity button. (Name is historical; it isn't blue.) |
| `--accent-soft` | `#fcebd9` | Soft peach fills: info rows, secondary buttons, close button |
| `--caramel` / `--caramel-soft` | `#f3a83b` / `#fdeed6` | Cart badge, notice dot / "Next pickup" chip |
| `--tint-1` … `--tint-4` | `#f8efe7` | Product card / photo background (all the same now) |
| `--ok`, `--warn` (+ `-soft`) | | Status tags (paid, low stock) |

## Fonts — `css/style.css` `:root`

| Variable | Value | Used for |
|---|---|---|
| `--serif` | Instrument Serif → Noto Serif SC → Songti | Headings, product names, prices, date numbers. Latin uses Instrument Serif; Chinese uses Noto Serif SC 700 |
| `--font` | System sans (PingFang SC, etc.) | Body text, buttons, inputs, small labels |

- Fonts load from Google Fonts in `index.html` and `admin.html` (`<link ... family=Instrument+Serif...&family=Noto+Serif+SC:wght@700>`).
- `html { font-synthesis: none; }` keeps browsers from faking a bold Instrument Serif (it has one weight).
- Which headings are bold: last rule in `css/shop.css` (`.brand, .hero h1, .card h3, ... { font-weight: 700; }`).

## Sizes & spacing — `css/shop.css`

| Element | Selector | Current |
|---|---|---|
| Shop name (top bar) | `.brand` | 20px |
| "本周菜单" heading | `.hero h1` | 36px |
| Shop intro under the heading | `.intro` | 14px, 12px above |
| Product name on card | `.card h3` | 24px |
| Price on card | `.card .price` | 26px |
| Product detail title | `.detail-title` | 36px |
| Big price in detail | `.big-price` | 42px |
| Page content width (top bar, heading, banner, menu) | `--page-max` in `css/style.css` | 1028px (1000px visible inside the side padding) |
| Gap between cards | `.grid` | 20px |
| Page side padding | `main` | 14px |
| Card corner radius | `.card` | 22px |
| Card photo ratio | `.card` | 4:3 |
| Detail photo ratio | `.detail-pic` | 4:3 |
| Quantity / + button | `.plus`, `.qty-pill`, `.stepper-pill` | 44px tall |

## Layout pieces — where to look

| Piece | HTML / JS | CSS |
|---|---|---|
| Top bar (logo, name, EN, My orders, cart) | `index.html` `.topbar` | `css/shop.css` top |
| Top banner (featured products, rotates every 3s; own photo uploaded in Admin → product → 主推) | `index.html` `#banner`, `js/shop.js` → `renderBanner()` (`BANNER_MS`); editor in `js/admin.js` → `renderBannerEdit()` | `.banner`, `.banner-slide`, `.banner-text`, `.banner-dots` |
| Menu cards | `js/shop.js` → `renderGrid()` | `.card`, `.card-body`, `.buy-line` |
| Quantity button (+ / 1× / − n +) | `js/shop.js` → `controlHtml()` | `.plus`, `.qty-pill`, `.stepper-pill` |
| Product detail sheet + photo gallery | `js/shop.js` → `openProduct()`, `galleryHtml()` | `.detail-pic`, `.gallery`, `.gal-*` |
| Checkout sheet + date cards | `js/shop.js` → `openCheckout()` | `.day`, `.day-scroll`, `.cart-line` |
| Order placed + care-instructions popup | `js/shop.js` → `showDone()`, `showCare()`, `careImage()` | `.done`, `.care-modal` |
| My orders | `js/shop.js` → `openMyOrders()`, `showOrderDetail()` | `.order-row`, `.od-head`, `.manage` |
| Pickup location + map | `js/shop.js` → `locationHtml()` | `.loc`, `.map` |
| All customer-facing text (中文 / English) | `js/i18n.js` → `DICT` | — |
| Admin | `admin.html`, `js/admin.js` | `css/admin.css` |

## Quick recipes

- **Change the brand color:** edit `--blue` in `css/style.css`.
- **Change primary button color:** edit `--accent`.
- **Change a heading size:** find its selector in the table above, edit `font-size` in `css/shop.css`.
- **Change wording:** edit `js/i18n.js` (both `zh` and `en`). Shop name, intro, notice and payment text are in Admin → Store settings, not in code.
