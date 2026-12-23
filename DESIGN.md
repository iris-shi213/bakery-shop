# Design reference

Where every design value lives, so you (or Claude Code) can find and change it fast.

The customer page follows the "Bread Break" redesign (design file "Bakery Order Web v3 - C Counter List"): a cover with the shop name behind a bread, a white page that slides up over it, one bread per row on a wooden tray, a bag column, and a receipt that prints out for checkout.

- **Customer page colors and fonts:** `css/shop.css` → `:root { ... }` at the top. These override the shared values, so the admin is not affected.
- **Admin colors and fonts:** `css/style.css` → `:root { ... }` (shared base; the admin uses these as they are).

## Colors (customer page) — `css/shop.css` `:root`

| Variable | Value | Used for |
|---|---|---|
| `--ink` / `--accent` | `#2B140C` | Text, buttons, notice bar, bag pill, stepper, selected date, footer |
| `--gold` | `#B8692A` | Hover on buttons, map pin, low-stock text, "in your bag" note |
| `--gold-light` | `#E9B872` | Bag badge, phone bag bar button |
| `--cover-bg` | `#FCFAF7` | Cover background |
| `--panel` | `#F6F3EF` | Every other menu row, bag column |
| `--marquee` | `#BDB0A4` | Scrolling line on the cover |
| `--err` | `#B3261E` | Required `*`, form errors |
| `--cream` | `#FBF1E3` | Product detail picture background, photo rows |
| `--kraft` | `#D9B98E` | My orders drawer header |
| Checkout overlay | `rgba(43,20,12,.55)` | `.ov` |

## Fonts (customer page) — `css/shop.css` `:root` and `index.html`

| Variable | Font | Used for |
|---|---|---|
| (fixed in `.cv-title`, `.cv-track`) | Instrument Serif | Cover title and the scrolling line |
| `--head` | DM Sans 700–900, Chinese falls back to Noto Serif SC | Shop name, product names, prices, bag title, receipt titles |
| `--font` | Satoshi 500 (Fontshare), Chinese falls back to Noto Sans SC | Body text, buttons, receipts |

Google Fonts load in `index.html` (Instrument Serif, DM Sans, Noto Serif SC, Noto Sans SC); Satoshi loads from `api.fontshare.com`. The care-instructions image (`careImage()` in `js/shop.js`) uses Noto Sans SC 900 for titles.

## Sizes & spacing — `css/shop.css`

| Element | Selector | Current |
|---|---|---|
| Page content width | `--page-max` | 1200px |
| Page side padding | `--pad` | 16–32px (`clamp`) |
| Cover title | `.cv-title` | 72px on phones (up to 640px wide; a bit less below 380px), 13vw up to 196px on larger screens |
| Cover bread | `.cv-art` | 300–720px wide |
| Header height | `.hdr` | 72px (60px on phones) |
| Menu row | `.row` | picture : text = 1.05 : 1, radius 28px; one column under 640px |
| Bread on the tray | `.bread` | box 94% wide × 88% tall of the tray area, bottom-aligned |
| Product name / price in a row | `.row-name`, `.row-head .price` | 26px (22px on phones) |
| Bag column | `.layout` | 380px wide; moves under the menu below 900px |
| Paper bag | `.bag` | 96 × 114px |
| Checkout panel | `.aside.focus` | `min(440px, 100vw - 32px)` wide, centred |
| Product detail | `.sheet.modal` | max 940px wide, radius 28px |

## Pictures

- **Cut-outs** (transparent PNG or WebP) sit on the wooden tray (`images/tray.webp`) in the menu, inside the paper bags, and on the cover. `isCutout()` in `js/shop.js` decides by file type.
- **Cover bread:** the first 主推 (featured) product with a transparent picture (its banner picture first), otherwise the first product with one. With no transparent picture the cover shows just the name. The orange shape behind it is `images/cover-blob.webp`.
- **Normal photos** (JPEG) can't sit on the tray, so they show as a rounded 4:3 photo in the row.
- Admin uploads keep transparency (`compressImage()` in `js/api.js` saves WebP/PNG when the picture has a transparent background).

## Layout pieces — where to look

| Piece | HTML / JS | CSS |
|---|---|---|
| Cover (name, scrolling line, bread, Order Now) | `index.html` `#cover`, `js/shop.js` → `renderCover()`, `coverScroll()`, `goOrder()` | `.cover`, `.cv-*` |
| White page sliding over the cover | `index.html` `#paper` | `.paper` |
| Notice bar | `index.html` `#notice` | `.notice-bar` |
| Header (area, logo + name, My orders, 中 / EN, bag pill) | `index.html` `.site-head`, `js/shop.js` → `renderHeader()` | `.hdr`, `.hdr-loc`, `.nav`, `.lang-btn`, `.cart-pill` |
| Menu rows (tray, name, price, add / stepper, stock) | `js/shop.js` → `renderRows()`, `rowArt()`, `rowControls()` | `.row`, `.tray-area`, `.bread`, `.add-btn`, `.step` |
| Bag column (paper bags, total, Order) | `js/shop.js` → `renderBag()`, `bagRowHtml()`, `sticker()` | `.aside`, `.bag*`, `.sticker`, `.order-btn` |
| Bread flying into its bag (screens 900px and wider only) | `js/shop.js` → `fly()` | `.bag.pop` |
| Checkout (panel moves to the middle, receipt prints, pickup form) | `js/shop.js` → `startOrder()`, `openPanel()`, `renderOrderForm()`, `renderDates()`, `submitOrder()` | `.aside.focus`, `.ov`, `.printer`, `.feed`, `.rc*`, `.date-btn` |
| Order placed (stamp + "how to pick up & pay" receipt) + care popup | `js/shop.js` → `renderDone()`, `showCare()`, `careImage()` | `.stamp`, `.barcode`, `.rc-steps`, `.care-modal` |
| Phone bag bar | `index.html` `#mbar` | `.mbar` (hidden on screens 900px and wider) |
| Footer | `index.html` `.site-foot` | `.site-foot` |
| Product detail + photo gallery | `js/shop.js` → `openProduct()`, `galleryHtml()` | `.sheet.modal`, `.pd`, `.detail-pic`, `.gallery` |
| My orders | `js/shop.js` → `openMyOrders()`, `showOrderDetail()` | `.sheet.drawer`, `.order-row`, `.od-head`, `.manage`, `.receipt` |
| Pickup location + map (My orders) | `js/shop.js` → `locationHtml()` | `.loc`, `.map` |
| All customer-facing text (中文 / English) | `js/i18n.js` → `DICT` | — |
| Admin | `admin.html`, `js/admin.js` | `css/admin.css` |

## Quick recipes

- **Change the main color:** edit `--ink` (and `--accent`) in `css/shop.css`.
- **Change the accent gold:** edit `--gold` in `css/shop.css`.
- **Change a heading size:** find its selector above and edit `font-size` in `css/shop.css`.
- **Change wording:** edit `js/i18n.js` (both `zh` and `en`). The cover's scrolling line is `coverMarquee` and the line under the bread is `coverSub`. Shop name (the cover uses the English name), intro, notice and payment text are in Admin → Store settings, not in code.
