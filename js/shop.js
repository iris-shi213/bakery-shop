import { getApi, IS_DEMO, money, escapeHtml as h, safeImg, focusStyle, isOpenDate, productImages, bannerImage } from "./api.js";
import { t, pick, getLang, setLang, formatDateL, dateParts, formatDeadline } from "./i18n.js";

const BREAD_SVG = `<svg class="placeholder-bread" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 30c0-9 10-15 22-15s22 6 22 15c0 3-2 5-4 5v13a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V35c-2 0-4-2-4-5z"/><path d="M24 26l4 6M32 24l3 7M40 26l3 6"/></svg>`;
const PIN_SVG = `<svg class="pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;

// 取货地点：详细地址 + 说明 + 地图 + 打开地图 App 的按钮（只在下单后显示）
function locationHtml(o) {
  const addr = (o && o.pickup_address || "").trim();
  if (!addr) return "";
  const note = getLang() === "en" && o.pickup_note_en ? o.pickup_note_en : (o.pickup_note || "");
  const q = encodeURIComponent(addr);
  return `<div class="loc">
    <b>${h(t("pickupSpot"))}</b>
    <p class="addr">${h(addr)}</p>
    ${note ? `<p class="hint">${h(note)}</p>` : ""}
    <div class="map"><iframe title="${h(t("pickupSpot"))}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"
      src="https://www.google.com/maps?q=${q}&output=embed"></iframe></div>
    <div class="loc-btns">
      <a class="btn small secondary" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">${h(t("openGoogle"))}</a>
      <a class="btn small secondary" href="https://maps.apple.com/?q=${q}" target="_blank" rel="noopener">${h(t("openApple"))}</a>
      <button class="btn small ghost" type="button" data-copy-addr="${h(addr)}">${h(t("copyAddr"))}</button>
    </div>
  </div>`;
}
function bindLocation(root) {
  const b = root.querySelector("[data-copy-addr]");
  if (b) b.onclick = () => {
    navigator.clipboard?.writeText(b.dataset.copyAddr).then(() => toast(t("copied")), () => {});
  };
}

// A transparent PNG/WebP is treated as a cut-out: shown whole (contain) on a cream shape, slightly tilted.
// A normal photo (JPEG) is cropped to fill a rounded box like before.
const isCutout = (url) => /\.(png|webp)(\?|#|$)/i.test(url || "") || /^data:image\/(png|webp)/i.test(url || "");
const imgTag = (im, lazy = true) => isCutout(im.url)
  ? `<img class="cut" src="${h(im.url)}" alt=""${lazy ? ` loading="lazy"` : ""}>`
  : `<img class="photo" src="${h(im.url)}" alt=""${lazy ? ` loading="lazy"` : ""} style="${focusStyle(im)}">`;

// Cut-outs often have more empty (transparent) space on one side, so the bread looks off-center.
// Find where the bread actually is in the picture and shift the <img> so the bread sits in the middle.
// The shift is a % of the img's own box, so it stays right at any screen width.
const cutoutBox = new Map(); // url -> Promise<{cx, cy, iw, ih} | null>
function measureCutout(url) {
  if (!cutoutBox.has(url)) cutoutBox.set(url, new Promise((resolve) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => {
      try {
        const k = Math.min(1, 200 / Math.max(im.naturalWidth, im.naturalHeight));
        const w = Math.max(1, Math.round(im.naturalWidth * k)), hh = Math.max(1, Math.round(im.naturalHeight * k));
        const c = document.createElement("canvas");
        c.width = w; c.height = hh;
        const ctx = c.getContext("2d");
        ctx.drawImage(im, 0, 0, w, hh);
        const d = ctx.getImageData(0, 0, w, hh).data;
        let x0 = w, y0 = hh, x1 = -1, y1 = -1;
        for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) return resolve(null);
        resolve({ cx: (x0 + x1 + 1) / 2 / w, cy: (y0 + y1 + 1) / 2 / hh, bw: (x1 - x0 + 1) / w, bh: (y1 - y0 + 1) / hh, iw: im.naturalWidth, ih: im.naturalHeight });
      } catch { resolve(null); } // picture host doesn't allow reading pixels: leave it as it is
    };
    im.onerror = () => resolve(null);
    im.src = url;
  }));
  return cutoutBox.get(url);
}
const SHAPE_SCALE = 1.12; // cream oval / blob size as a share of the bread's size (a thin edge shows around the bread)
function centerCutouts(root) {
  root.querySelectorAll("img.cut").forEach(async (img) => {
    const m = await measureCutout(img.src);
    const W = img.offsetWidth, H = img.offsetHeight;
    if (!m || !W || !H) return;
    const k = Math.min(W / m.iw, H / m.ih); // object-fit: contain
    img.style.setProperty("--dx", (-(m.cx - 0.5) * m.iw * k / W * 100).toFixed(2) + "%");
    img.style.setProperty("--dy", (-(m.cy - 0.5) * m.ih * k / H * 100).toFixed(2) + "%");
    // Cream shape behind it, sized from the bread so it shows as a thin edge around it
    const box = img.parentElement;
    if (box && box.offsetWidth && box.offsetHeight) {
      // capped so a wide bread's shape doesn't run past the picture area (the hero slide would cut it off)
      box.style.setProperty("--ow", Math.min(m.bw * m.iw * k / box.offsetWidth * 100 * SHAPE_SCALE, 96).toFixed(2) + "%");
      box.style.setProperty("--oh", Math.min(m.bh * m.ih * k / box.offsetHeight * 100 * SHAPE_SCALE, 100).toFixed(2) + "%");
    }
  });
}

// Gold "score lines" (like the cuts on a loaf) used as a small icon and as a divider band
const SCORE_ICON = `<svg class="score-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M4 17l5-10M11 17l5-10M18 17l3-6"/></svg>`;
let scoreSeq = 0;
const scoreBand = (cls = "") => {
  const id = "sc" + (++scoreSeq);
  return `<svg class="score-band ${cls}" width="100%" aria-hidden="true"><defs><pattern id="${id}" width="18" height="10" patternUnits="userSpaceOnUse"><path d="M5 9L12 1" stroke-width="2.5" stroke-linecap="round"/></pattern></defs><rect width="100%" height="100%" fill="url(#${id})"/></svg>`;
};

// Soft hand-drawn blob behind each menu cut-out (same shapes as the design file)
function blobPath(seed, n) {
  let s = seed;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = 0.36 + rnd() * 0.14;
    pts.push([50 + Math.cos(a) * r * 100, 52 + Math.sin(a) * r * 100]);
  }
  const P = (k) => pts[(k + n) % n];
  let d = "M" + pts[0].map((v) => v.toFixed(1)).join(" ");
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += "C" + [c1, c2, p2].map((q) => q[0].toFixed(1) + " " + q[1].toFixed(1)).join(" ");
  }
  return d + "Z";
}
const BLOBS = [blobPath(7, 9), blobPath(23, 10), blobPath(41, 9), blobPath(88, 11)];

// Menu card picture: blob + cut-out, a rounded photo, or the bread outline when there's no picture
function artHtml(p, i) {
  const im = productImages(p)[0];
  if (im && !isCutout(im.url)) return `<div class="art-photo">${imgTag(im)}</div>`;
  const blob = `<svg class="blob" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${BLOBS[i % BLOBS.length]}"/></svg>`;
  return blob + (im ? imgTag(im) : `<div class="art-empty">${BREAD_SVG}</div>`);
}

// Cover photo (first image) for thumbnails
const picHtml = (p) => {
  const im = productImages(p)[0];
  return im ? imgTag(im) : BREAD_SVG;
};

// Swipeable gallery for the product detail; one photo shows like before
function galleryHtml(p) {
  const ims = productImages(p);
  if (ims.length <= 1) return picHtml(p);
  return `<div class="gallery" tabindex="0" aria-label="${h(pick(p, "name"))}">
      ${ims.map((im) => `<div class="slide">${imgTag(im)}</div>`).join("")}
    </div>
    <button class="gal-nav prev" type="button" aria-label="‹">‹</button>
    <button class="gal-nav next" type="button" aria-label="›">›</button>
    <span class="gal-count"><b class="gal-i">1</b> / ${ims.length}</span>`;
}
function bindGallery(root) {
  const g = root.querySelector(".gallery");
  if (!g) return;
  const n = g.children.length;
  const cur = () => Math.round(g.scrollLeft / Math.max(g.clientWidth, 1));
  const go = (i) => g.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * g.clientWidth, behavior: "smooth" });
  g.addEventListener("scroll", () => { root.querySelector(".gal-i").textContent = cur() + 1; }, { passive: true });
  root.querySelector(".gal-nav.prev").onclick = () => go(cur() - 1);
  root.querySelector(".gal-nav.next").onclick = () => go(cur() + 1);
  g.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); go(cur() - 1); }
    if (e.key === "ArrowRight") { e.preventDefault(); go(cur() + 1); }
  });
}

const CART_KEY = "bakery-cart-v1";
const CONTACT_KEY = "bakery-contact-v1";
const MY_ORDERS_KEY = "bakery-my-orders-v1";
const $ = (s) => document.querySelector(s);

let api, settings = {}, products = [], pickupDates = [];
let cart = [];
try { cart = JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { cart = []; }

const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch {} };
const available = (v) => v.stock == null || v.stock > 0;
const unitPrice = (v) => Number(v.sale_price ?? v.price);
const vName = (v) => pick(v, "name");

function findVariant(id) {
  for (const p of products) {
    const v = (p.variants || []).find((x) => x.id === id);
    if (v) return { p, v };
  }
  return null;
}

function itemLabel(variantId) {
  const f = findVariant(variantId);
  if (!f) return "";
  const vn = vName(f.v);
  return pick(f.p, "name") + (vn ? " · " + vn : "");
}

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

function priceHtml(v) {
  return v.sale_price != null && Number(v.sale_price) < Number(v.price)
    ? `${money(v.sale_price)}<s>${money(v.price)}</s>`
    : money(v.price);
}

// kind: "modal" (product detail, centered card) or "drawer" (cart / orders, slides in from the right).
// Add "kraft" for the brown-paper cart look.
function openSheet(inner, kind = "drawer") {
  closeSheet();
  const bd = document.createElement("div");
  bd.className = `sheet-backdrop ${kind}`;
  bd.id = "sheet";
  bd.innerHTML = `<div class="sheet ${kind}" role="dialog">${inner}</div>`;
  bd.addEventListener("click", (e) => { if (e.target === bd) closeSheet(); });
  document.body.appendChild(bd);
  document.body.style.overflow = "hidden";
  return bd.firstElementChild;
}
function closeSheet() {
  const s = $("#sheet");
  if (s) s.remove();
  document.body.style.overflow = "";
}

// ---------- 静态文案 + 语言切换 ----------
function renderStatic() {
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  const btn = $("#langBtn");
  btn.dataset.lang = getLang();
  btn.setAttribute("aria-label", getLang() === "en" ? "切换到中文" : "Switch to English");
}

function toggleLang() {
  setLang(getLang() === "en" ? "zh" : "en");
  closeSheet();
  renderAll();
}

// ---------- 菜单 ----------
function renderHeader() {
  const name = pick(settings, "shop_name") || t("shopFallback");
  $("#shopName").textContent = name;
  $("#footName").textContent = name;
  document.title = name;
  $("#shopIntro").textContent = pick(settings, "intro");
  const n = $("#notice");
  const notice = pick(settings, "notice");
  n.textContent = notice;
  n.classList.toggle("hidden", !notice);
  const np = $("#nextPickup");
  const next = pickupDates.find((d) => remainingFor(d) > 0);
  np.textContent = next ? t("nextPickup", { date: formatDateL(next.date) }) : "";
  np.classList.toggle("hidden", !next);
  const area = pick(settings, "pickup_area");
  const ac = $("#areaChip");
  ac.innerHTML = area ? `${PIN_SVG}<span>${h(t("pickupAreaChip", { area }))}</span>` : "";
  ac.title = area ? t("addrAfterOrder") : "";
  ac.classList.toggle("hidden", !area);
  $("#footArea").innerHTML = area ? `${PIN_SVG}<span>${h(t("pickupAreaChip", { area }))}</span>` : "";
}

// "还剩 n 份" / "现做，不限量" for a product (all its in-stock options together)
function stockInfo(vs) {
  const totalLeft = vs.every((v) => v.stock != null) ? vs.reduce((s, v) => s + v.stock, 0) : null;
  if (totalLeft == null) return { text: t("unlimited"), low: false };
  if (totalLeft <= 5) return { text: t("onlyLeft", { n: totalLeft }), low: true };
  return { text: t("left", { n: totalLeft }), low: false };
}

function renderGrid() {
  const grid = $("#grid");
  const list = products.filter((p) => (p.variants || []).some(available));
  $("#empty").classList.toggle("hidden", list.length > 0);
  $("#count").textContent = list.length || "";
  grid.innerHTML = list.map((p, i) => {
    const vs = p.variants.filter(available).sort((a, b) => unitPrice(a) - unitPrice(b));
    const cheapest = vs[0];
    const anySale = vs.some((v) => v.sale_price != null && Number(v.sale_price) < Number(v.price));
    const st = stockInfo(vs);
    return `
      <div class="card" role="button" tabindex="0" data-id="${h(p.id)}">
        <div class="art">${artHtml(p, i)}
          ${anySale ? `<span class="tag red sale-tag">${h(t("sale"))}</span>` : ""}
        </div>
        <div class="card-info">
          <div class="card-text">
            <div class="name-line">
              <h3>${h(pick(p, "name"))}</h3>
              <span class="price">${priceHtml(cheapest)}${vs.length > 1 ? `<span class="from">${h(t("from"))}</span>` : ""}</span>
            </div>
            <span class="meta${st.low ? " low" : ""}">${SCORE_ICON}${h(st.text)}</span>
          </div>
          <span class="qty-slot" data-ctl="${h(p.id)}">${controlHtml(p)}</span>
        </div>
      </div>`;
  }).join("");
  grid.querySelectorAll(".card").forEach((el) => {
    el.addEventListener("click", () => openProduct(el.dataset.id));
    el.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target === el) { e.preventDefault(); openProduct(el.dataset.id); }
    });
  });
  grid.querySelectorAll("[data-ctl]").forEach((slot) => {
    slot.addEventListener("click", (e) => {
      e.stopPropagation();
      const b = e.target.closest("button");
      if (b) onControl(slot.dataset.ctl, b.dataset.act);
    });
    slot.addEventListener("keydown", (e) => e.stopPropagation());
  });
}

// ---------- 顶部轮播大图：后台勾了「主推」、有货的产品 ----------
// 图片用后台单独上传的轮播图；没传就先用产品封面
// 每 3 秒自动换一张；手指滑动、鼠标悬停或刚点过圆点时先不自动换
const BANNER_MS = 3000;
let bannerTimer = null;

function renderBanner() {
  clearInterval(bannerTimer);
  const box = $("#banner");
  const list = products.filter((p) => p.featured && (p.variants || []).some(available) && (bannerImage(p) || productImages(p)[0]));
  box.classList.toggle("hidden", !list.length);
  if (!list.length) { box.innerHTML = ""; return; }
  // The hero already shows the next pickup date, so the small chip under the menu title isn't needed
  $("#nextPickup").classList.add("hidden");
  const next = pickupDates.find((d) => remainingFor(d) > 0);
  box.setAttribute("aria-roledescription", "carousel");
  box.setAttribute("aria-label", t("bannerLabel"));
  box.innerHTML = `
    <div class="hero-track">
      ${list.map((p, i) => {
        const im = bannerImage(p) || productImages(p)[0];
        const desc = pick(p, "description");
        const vs = p.variants.filter(available).sort((a, b) => unitPrice(a) - unitPrice(b));
        const art = isCutout(im.url)
          ? `<div class="oval"></div><img class="cut" src="${h(im.url)}" alt=""${i ? ` loading="lazy"` : ""}>`
          : `<img class="photo" src="${h(im.url)}" alt="" style="object-position:50% ${im.y}%"${i ? ` loading="lazy"` : ""}>`;
        return `<div class="hero-slide" data-id="${h(p.id)}" role="group" aria-roledescription="slide" aria-label="${h(t("slideN", { n: i + 1 }))}">
          <div class="hero-copy">
            <div class="hero-kicker">
              ${next ? `<span class="pill">${SCORE_ICON}${h(t("nextPickup", { date: formatDateL(next.date) }))}</span>` : ""}
              <span class="hero-label">${h(t("bannerLabel"))}</span>
            </div>
            <h1>${h(pick(p, "name"))}</h1>
            ${desc ? `<p class="hero-desc">${h(desc)}</p>` : ""}
            <div class="hero-buy">
              <button class="hero-cta" type="button">${h(t("bannerCta"))} · ${money(unitPrice(vs[0]))}${vs.length > 1 ? h(t("from")) : ""}</button>
              <span class="hero-meta">${h(stockInfo(vs).text)}</span>
            </div>
          </div>
          <div class="hero-art${isCutout(im.url) ? "" : " is-photo"}">${art}</div>
        </div>`;
      }).join("")}
    </div>
    ${list.length > 1 ? `<div class="hero-dots">${list.map((_, i) =>
      `<button type="button" data-dot="${i}" aria-label="${h(t("slideN", { n: i + 1 }))}"${i ? "" : ` aria-current="true"`}></button>`).join("")}</div>` : ""}
    ${scoreBand("divider")}`;

  const track = box.querySelector(".hero-track");
  track.querySelectorAll(".hero-slide").forEach((el) => el.addEventListener("click", () => openProduct(el.dataset.id)));
  if (list.length < 2) return;

  const n = list.length;
  const cur = () => Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
  const go = (i) => track.scrollTo({ left: ((i % n + n) % n) * track.clientWidth, behavior: "smooth" });
  const dots = box.querySelectorAll("[data-dot]");
  track.addEventListener("scroll", () => {
    const c = cur();
    dots.forEach((d, i) => d.toggleAttribute("aria-current", i === c));
  }, { passive: true });

  let holdUntil = 0;
  const hold = () => { holdUntil = Date.now() + BANNER_MS; };
  let hovering = false;
  track.addEventListener("pointerdown", hold);
  track.addEventListener("touchstart", hold, { passive: true });
  track.addEventListener("wheel", hold, { passive: true });
  box.addEventListener("mouseenter", () => { hovering = true; });
  box.addEventListener("mouseleave", () => { hovering = false; });
  dots.forEach((d) => d.addEventListener("click", () => { hold(); go(Number(d.dataset.dot)); }));

  bannerTimer = setInterval(() => {
    if (document.hidden || hovering || Date.now() < holdUntil || $(".sheet-backdrop")) return;
    go(cur() + 1);
  }, BANNER_MS);
}

// ---------- 卡片上的数量按钮（类似 DoorDash） ----------
// 没加过：白色 +；加过：黑色「1×」；点「1×」展开成 − 数量 +，3 秒不动自动收起
let expandedId = null;
let collapseTimer = null;

const SVG_PLUS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
const SVG_MINUS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>`;

function productQty(p) {
  return (p.variants || []).reduce((s, v) => s + inCart(v.id), 0);
}
function singleVariant(p) {
  const vs = (p.variants || []).filter(available);
  return vs.length === 1 ? vs[0] : null;
}

function controlHtml(p) {
  const n = productQty(p);
  if (!n) {
    return `<button class="plus" type="button" data-act="add" aria-label="${h(t("addToCart"))}">${SVG_PLUS}</button>`;
  }
  const v = singleVariant(p);
  if (expandedId === p.id && v) {
    const max = v.stock == null ? 99 : v.stock;
    return `<span class="stepper-pill">
      <button type="button" data-act="dec" aria-label="${h(t("minus"))}">${SVG_MINUS}</button>
      <span class="n" aria-live="polite">${n}</span>
      <button type="button" data-act="inc" aria-label="${h(t("plus"))}" ${n >= max ? "disabled" : ""}>${SVG_PLUS}</button>
    </span>`;
  }
  return `<button class="qty-pill" type="button" data-act="expand" aria-label="${h(t("inCartN", { n }))}">${n}×</button>`;
}

function updateControls() {
  document.querySelectorAll("[data-ctl]").forEach((slot) => {
    const p = products.find((x) => x.id === slot.dataset.ctl);
    if (p) slot.innerHTML = controlHtml(p);
  });
}

function armCollapse() {
  clearTimeout(collapseTimer);
  collapseTimer = setTimeout(() => { expandedId = null; updateControls(); }, 2600);
}

function changeQty(v, delta) {
  const max = v.stock == null ? 99 : v.stock;
  const line = cart.find((c) => c.variantId === v.id);
  const next = Math.min(Math.max((line?.qty || 0) + delta, 0), max);
  if (line) line.qty = next;
  else if (next > 0) cart.push({ variantId: v.id, qty: next });
  cart = cart.filter((c) => c.qty > 0);
  saveCart();
  renderCartBar();
}

function onControl(id, act) {
  const p = products.find((x) => x.id === id);
  if (!p) return;
  const v = singleVariant(p);
  // 多规格：不知道加哪个规格，打开详情让客户选
  if (!v) return openProduct(id);
  if (act === "add") {
    changeQty(v, 1);
  } else if (act === "expand") {
    expandedId = id;
    updateControls();
    armCollapse();
  } else if (act === "inc" || act === "dec") {
    changeQty(v, act === "inc" ? 1 : -1);
    if (productQty(p) === 0) expandedId = null;
    updateControls();
    if (expandedId) armCollapse();
  }
}

// 点卡片其他地方时收起展开的数量按钮
document.addEventListener("click", (e) => {
  if (expandedId && !e.target.closest(".qty-slot")) { expandedId = null; updateControls(); }
});

function inCart(variantId) {
  return cart.find((c) => c.variantId === variantId)?.qty || 0;
}

function openProduct(id) {
  const p = products.find((x) => x.id === id);
  if (!p) return;
  const vs = p.variants.filter(available).sort((a, b) => a.sort - b.sort);
  let sel = vs[0];
  let qty = 1;
  const desc = pick(p, "description");
  const anySale = vs.some((v) => v.sale_price != null && Number(v.sale_price) < Number(v.price));
  const next = pickupDates.find((d) => remainingFor(d) > 0);
  const cover = productImages(p)[0];
  const showVariants = !(vs.length === 1 && !vs[0].name);
  const sheet = openSheet(`
    <div class="pd">
      <div class="detail-pic${cover && isCutout(cover.url) ? " cut-bg" : ""}">${galleryHtml(p)}</div>
      <div class="pd-info">
        <div class="pd-head">
          <h2 class="detail-title">${h(pick(p, "name"))}</h2>
          <button class="close-x" aria-label="${h(t("close"))}">×</button>
        </div>
        ${anySale ? `<div class="detail-tags"><span class="tag red">${h(t("sale"))}</span></div>` : ""}
        <p class="pd-facts">${h(t("stock"))} <b id="left"></b>${next ? ` <span class="dot">·</span> ${h(t("pickup"))} <b>${h(formatDateL(next.date))}</b>` : ""}</p>
        ${desc ? `<p class="detail-desc">${h(desc)}</p>` : ""}
        ${scoreBand("small")}
        <div class="${showVariants ? "" : "hidden"}">
          <div class="section-title">${h(t("choose"))}</div>
          <div class="variants">
            ${vs.map((v) => `
              <button class="variant" data-v="${h(v.id)}">
                <span class="vn">${h(vName(v) || t("standard"))}</span>
                <span class="vp price">${priceHtml(v)}</span>
              </button>`).join("")}
          </div>
        </div>
        <div class="section-title">${h(t("qty"))}</div>
        <div class="buy-row">
          <div class="stepper big"><button data-d="-1" aria-label="${h(t("minus"))}">−</button><span id="q">1</span><button data-d="1" aria-label="${h(t("plus"))}">+</button></div>
          <button class="btn" id="addBtn"></button>
        </div>
      </div>
    </div>`, "modal");
  sheet.querySelector(".close-x").onclick = closeSheet;
  bindGallery(sheet);
  centerCutouts(sheet);

  const maxQty = () => {
    const cap = sel.stock == null ? 99 : sel.stock;
    return Math.max(cap - inCart(sel.id), 0);
  };
  const refresh = () => {
    sheet.querySelectorAll(".variant").forEach((b) => b.classList.toggle("on", b.dataset.v === sel.id));
    const m = maxQty();
    qty = Math.min(Math.max(qty, m ? 1 : 0), m);
    sheet.querySelector("#q").textContent = qty;
    sheet.querySelector('[data-d="-1"]').disabled = qty <= 1;
    sheet.querySelector('[data-d="1"]').disabled = qty >= m;
    sheet.querySelector("#left").textContent = sel.stock != null
      ? (m === 0 ? t("allInCart") : t("pcs", { n: sel.stock }))
      : t("unlimited");
    const btn = sheet.querySelector("#addBtn");
    btn.disabled = m === 0;
    btn.textContent = `${t("addToCart")} · ${money(unitPrice(sel) * Math.max(qty, 1))}`;
  };
  sheet.querySelectorAll(".variant").forEach((b) => b.addEventListener("click", () => {
    sel = vs.find((v) => v.id === b.dataset.v);
    qty = 1;
    refresh();
  }));
  sheet.querySelectorAll("[data-d]").forEach((b) => b.addEventListener("click", () => {
    qty += Number(b.dataset.d);
    refresh();
  }));
  sheet.querySelector("#addBtn").onclick = () => {
    if (!qty) return;
    const line = cart.find((c) => c.variantId === sel.id);
    if (line) line.qty += qty;
    else cart.push({ variantId: sel.id, qty });
    saveCart();
    renderCartBar();
    closeSheet();
    toast(t("added"));
  };
  refresh();
}

// ---------- 购物车 ----------
function reconcileCart() {
  // 刷新后如果有商品下架、卖完或库存变少，购物车自动跟着调整
  let changed = false;
  cart = cart.filter((c) => {
    const f = findVariant(c.variantId);
    if (!f || !available(f.v)) { changed = true; return false; }
    if (f.v.stock != null && c.qty > f.v.stock) { c.qty = f.v.stock; changed = true; }
    return c.qty > 0;
  });
  if (changed) saveCart();
  return changed;
}

function cartTotals() {
  let count = 0, total = 0;
  cart.forEach((c) => {
    const f = findVariant(c.variantId);
    if (f) { count += c.qty; total += unitPrice(f.v) * c.qty; }
  });
  return { count, total };
}

function renderCartBar() {
  const { count, total } = cartTotals();
  $("#cartBar").classList.toggle("hidden", count === 0);
  $("#cartCount").textContent = count;
  $("#cartTotal").textContent = money(total);
  const b = $("#cartBadge");
  b.textContent = count;
  b.classList.toggle("hidden", count === 0);
  updateControls();
}

function remainingFor(d) {
  return d.capacity == null ? Infinity : Math.max(d.capacity - d.booked, 0);
}

let chosenDate = null;

function openCheckout() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(CONTACT_KEY)) || {}; } catch {}
  const sheet = openSheet(`
    <div class="dr-head"><div class="dr-title"><h2>${h(t("confirmOrder"))}</h2><span class="hand" id="cnt"></span></div><button class="close-x" aria-label="${h(t("close"))}">×</button></div>
    <div class="dr-body">
      <div id="lines"></div>
      <div class="section-title">${h(t("pickupDate"))}</div>
      <div id="dates"></div>
      <div class="section-title">${h(t("contactInfo"))}</div>
      <label class="field"><span>${h(t("yourName"))}</span><input id="fName" maxlength="50" autocomplete="name" value="${h(saved.name || "")}"></label>
      <label class="field"><span>${h(t("contact"))}</span><input id="fContact" maxlength="100" value="${h(saved.contact || "")}"></label>
      <label class="field"><span>${h(t("note"))}</span><textarea id="fNote" maxlength="500" placeholder="${h(t("notePh"))}"></textarea></label>
      <div id="err" class="err hidden"></div>
    </div>
    <div class="dr-foot">
      <div class="total-row"><span>${h(t("total"))}</span><span class="price" id="sum"></span></div>
      <button class="btn block" id="submitBtn">${h(t("submit"))}</button>
      <p class="hint">${h(t("payHint"))}</p>
    </div>`, "drawer kraft");
  sheet.querySelector(".close-x").onclick = closeSheet;

  const render = () => {
    const { count, total } = cartTotals();
    if (!count) { closeSheet(); renderCartBar(); return; }
    sheet.querySelector("#lines").innerHTML = cart.map((c) => {
      const { p, v } = findVariant(c.variantId);
      const max = v.stock == null ? 99 : v.stock;
      return `
        <div class="cart-line">
          <div class="thumb">${picHtml(p)}</div>
          <div class="info"><b>${h(pick(p, "name"))}</b><small>${h(vName(v))} ${money(unitPrice(v))}</small></div>
          <div class="stepper"><button data-c="${h(c.variantId)}" data-d="-1" aria-label="${h(t("minus"))}">−</button><span>${c.qty}</span><button data-c="${h(c.variantId)}" data-d="1" ${c.qty >= max ? "disabled" : ""} aria-label="${h(t("plus"))}">+</button></div>
        </div>`;
    }).join("");
    sheet.querySelectorAll("#lines [data-c]").forEach((b) => b.addEventListener("click", () => {
      const line = cart.find((x) => x.variantId === b.dataset.c);
      line.qty += Number(b.dataset.d);
      cart = cart.filter((x) => x.qty > 0);
      saveCart();
      renderCartBar();
      render();
    }));

    if (chosenDate && !pickupDates.some((d) => d.id === chosenDate && remainingFor(d) >= count)) chosenDate = null;
    const dates = sheet.querySelector("#dates");
    if (!pickupDates.length) {
      dates.innerHTML = `<div class="hint">${h(t("noDates"))}</div>`;
    } else {
      if (!chosenDate) {
        const first = pickupDates.find((d) => remainingFor(d) >= count);
        if (first) chosenDate = first.id;
      }
      const chips = pickupDates.map((d) => {
        const ok = remainingFor(d) >= count;
        const dp = dateParts(d.date);
        return `<button class="day ${chosenDate === d.id ? "on" : ""}" data-date="${h(d.id)}" ${ok ? "" : "disabled"}>
          <span class="wd">${h(dp.wd)}</span><span class="dn">${h(dp.day)}</span><span class="mon">${h(dp.mon)}</span>
        </button>`;
      }).join("");
      const cur = pickupDates.find((d) => d.id === chosenDate);
      let info = "";
      if (cur) {
        const rem = remainingFor(cur);
        const label = pick(cur, "label");
        const status = cur.capacity == null ? "" :
          rem <= 5 ? `<span class="tag">${h(t("remain", { n: rem }))}</span>` : `<span class="tag ok">${h(t("available"))}</span>`;
        info = `<span class="lbl">${h(formatDateL(cur.date))}${label ? " · " + h(label) : ""}</span>${status}`;
      } else {
        info = `<span class="lbl">${h(t("full"))}</span>`;
      }
      dates.innerHTML = `<div class="day-scroll">${chips}</div><div class="day-info">${info}</div>`
        + (cur ? `<p class="hint" style="margin:6px 0 0">${h(t("changeBy", { deadline: formatDeadline(cur.date) }))}</p>` : "");
      dates.querySelectorAll("[data-date]").forEach((b) => b.addEventListener("click", () => {
        chosenDate = b.dataset.date;
        render();
      }));
    }
    sheet.querySelector("#sum").textContent = money(total);
    sheet.querySelector("#cnt").textContent = `${count} ${t("items")}`;
  };
  render();

  sheet.querySelector("#submitBtn").onclick = async () => {
    const err = sheet.querySelector("#err");
    const name = sheet.querySelector("#fName").value.trim();
    const contact = sheet.querySelector("#fContact").value.trim();
    const note = sheet.querySelector("#fNote").value.trim();
    const show = (m) => { err.textContent = m; err.classList.remove("hidden"); err.scrollIntoView({ block: "center", behavior: "smooth" }); };
    err.classList.add("hidden");
    if (!chosenDate) return show(t("needDate"));
    if (!name) return show(t("needName"));
    if (!contact) return show(t("needContact"));
    const btn = sheet.querySelector("#submitBtn");
    btn.disabled = true;
    btn.textContent = t("submitting");
    try {
      const res = await api.placeOrder({ name, contact, note, pickupId: chosenDate, items: cart });
      try { localStorage.setItem(CONTACT_KEY, JSON.stringify({ name, contact })); } catch {}
      rememberOrder(res.order_no, contact);
      const snapshot = cart.map((c) => ({ ...findVariant(c.variantId), qty: c.qty }));
      cart = [];
      saveCart();
      renderCartBar();
      showDone(res, snapshot, name, contact);
      load(); // 刷新库存
    } catch (e) {
      // 先按旧数据把错误翻译好（商品名要用刷新前的），再刷新库存
      const msg = errorText(e && e.message);
      btn.disabled = false;
      btn.textContent = t("submit");
      await load(true); // 拿最新库存和名额，更新购物车和日期
      if ($("#sheet")) render();
      show(msg);
    }
  };
}

// 服务器返回 E_XXX|参数 形式的错误代码，这里按当前语言翻译
function errorText(raw) {
  const m = String(raw || "").match(/E_[A-Z_]+(?:\|[^\s"]*)?/);
  if (!m) return t("E_UNKNOWN");
  const [code, a, b] = m[0].split("|");
  switch (code) {
    case "E_INACTIVE":
    case "E_SOLDOUT":
      return t(code, { item: itemLabel(a) || "…" });
    case "E_STOCK":
      return t(code, { item: itemLabel(a) || "…", n: b });
    case "E_CAPACITY":
      return t(code, { date: formatDateL(a), n: b });
    default:
      return t(code) === code ? t("E_UNKNOWN") : t(code);
  }
}

function showDone(res, lines, name, contact) {
  const payInfo = pick(settings, "payment_info");
  const label = getLang() === "en" && res.pickup_label_en ? res.pickup_label_en : (res.pickup_label || "");
  const shopName = pick(settings, "shop_name") || t("shopFallback");
  const sheet = openSheet(`
    <div class="dr-head"><div class="dr-title"><h2>${h(t("submitted"))}</h2></div><button class="close-x" aria-label="${h(t("close"))}">×</button></div>
    <div class="dr-body">
      <p class="hint done-hint">${h(t("screenshot"))}</p>
      <div class="receipt ticket">
        <div class="tk-top"><img src="logo.svg" alt="" width="36" height="36"><b>${h(shopName)}</b></div>
        <div class="r"><span>${h(t("orderNo"))}</span><b>#${h(res.order_no)}</b></div>
        <div class="r"><span>${h(t("name"))}</span><span>${h(name)}</span></div>
        <div class="r"><span>${h(t("pickup"))}</span><span>${h(formatDateL(res.pickup_date))} ${h(label)}</span></div>
        <div class="rule"></div>
        ${lines.map((l) => `<div class="r"><span>${h(pick(l.p, "name"))}${vName(l.v) ? " · " + h(vName(l.v)) : ""} ×${l.qty}</span><span>${money(unitPrice(l.v) * l.qty)}</span></div>`).join("")}
        <div class="r total"><span>${h(t("total"))}</span><b class="price">${money(res.total)}</b></div>
      </div>
      ${payInfo ? `<div class="pay"><b>${h(t("payment"))}</b>${h(payInfo)}</div>` : ""}
      <div id="doneLoc"></div>
      <p class="hint" style="text-align:center;margin:14px 0 0">${h(t("seeMyOrders"))}</p>
      <button class="btn block" style="margin-top:12px" id="okBtn">${h(t("ok"))}</button>
    </div>`, "drawer kraft");
  sheet.querySelector("#okBtn").onclick = closeSheet;
  sheet.querySelector(".close-x").onclick = closeSheet;
  // 稍等一下再弹出食用说明，让客户先看到「订单已提交」
  setTimeout(() => showCare(lines.map((l) => l.p), res.order_no), 700);
  // 详细地址不公开，下单成功后用订单号+联系方式去拿
  api.lookupOrder(res.order_no, contact).then((o) => {
    const box = sheet.querySelector("#doneLoc");
    if (o && box && box.isConnected) { box.innerHTML = locationHtml(o); bindLocation(box); }
  }).catch(() => {});
}

// ---------- 食用和存放说明 ----------
// 下单后弹窗：把这单里有说明的产品排成一张图片，客户可以保存
const IN_WECHAT = /MicroMessenger/i.test(navigator.userAgent);

function careItems(prods) {
  const seen = new Set();
  return prods.filter((p) => p && !seen.has(p.id) && seen.add(p.id))
    .map((p) => ({ name: pick(p, "name"), text: pick(p, "care").trim() }))
    .filter((x) => x.text);
}

// 按宽度断行：中文按字，英文按词
function wrapText(ctx, text, maxW) {
  const out = [];
  text.split(/\n/).forEach((para) => {
    if (!para.trim()) { out.push(""); return; }
    const tokens = para.match(/[A-Za-z0-9'’.,;:!?()%°/–-]+\s*|\s+|./g) || [];
    let line = "";
    tokens.forEach((tk) => {
      if (ctx.measureText(line + tk).width > maxW && line) { out.push(line.trimEnd()); line = tk.trimStart(); }
      else line += tk;
    });
    if (line) out.push(line.trimEnd());
  });
  return out;
}

async function careImage(items, orderNo) {
  try { await document.fonts.ready; } catch {}
  const W = 1080, P = 80, cs = getComputedStyle(document.documentElement);
  const ink = cs.getPropertyValue("--ink").trim() || "#2a140c";
  const muted = cs.getPropertyValue("--muted").trim() || "#7d6558";
  const accent = cs.getPropertyValue("--blue").trim() || "#8c3323";
  const bg = cs.getPropertyValue("--bg").trim() || "#fbf8f4";
  const card = cs.getPropertyValue("--tint-1").trim() || "#f8efe7";
  const serif = '"Noto Sans SC", "PingFang SC", sans-serif';
  const sans = '-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  // 先算高度
  ctx.font = `34px ${sans}`;
  const blocks = items.map((it) => ({ ...it, lines: wrapText(ctx, it.text, W - P * 2 - 64) }));
  const blockH = (b) => 32 + 52 + 18 + b.lines.length * 54 + 32;
  const H = 286 + blocks.reduce((n, b) => n + blockH(b) + 28, 0) + 90;
  c.width = W; c.height = H;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = accent; ctx.fillRect(0, 0, W, 16);
  let y = 120;
  ctx.fillStyle = muted; ctx.font = `30px ${sans}`;
  ctx.fillText(pick(settings, "shop_name") || "", P, y);
  if (orderNo) { const t = `#${orderNo}`; ctx.fillText(t, W - P - ctx.measureText(t).width, y); }
  y += 96;
  ctx.fillStyle = ink; ctx.font = `900 64px ${serif}`;
  ctx.fillText(t("careTitle"), P, y);
  y += 70;
  blocks.forEach((b) => {
    const h0 = blockH(b);
    ctx.fillStyle = card;
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(P, y, W - P * 2, h0, 28); ctx.fill(); } else ctx.fillRect(P, y, W - P * 2, h0);
    let yy = y + 32 + 44;
    ctx.fillStyle = ink; ctx.font = `700 42px ${serif}`;
    ctx.fillText(b.name, P + 32, yy);
    yy += 18;
    ctx.font = `34px ${sans}`; ctx.fillStyle = ink;
    b.lines.forEach((ln) => { yy += 54; ctx.fillText(ln, P + 32, yy - 12); });
    y += h0 + 28;
  });
  ctx.fillStyle = muted; ctx.font = `26px ${sans}`;
  ctx.fillText(location.host || "", P, H - 46);
  return c.toDataURL("image/png");
}

async function showCare(prods, orderNo) {
  const items = careItems(prods);
  if (!items.length) return false;
  document.getElementById("careModal")?.remove();
  const m = document.createElement("div");
  m.id = "careModal";
  m.className = "care-modal";
  m.innerHTML = `<div class="care-box" role="dialog" aria-label="${h(t("careTitle"))}">
    <div class="sheet-head"><h2>${h(t("careTitle"))}</h2><button class="close-x" aria-label="${h(t("close"))}">×</button></div>
    <div class="care-img"><div class="loading">…</div></div>
    <p class="hint" style="text-align:center;margin:10px 0 0">${h(IN_WECHAT ? t("careLongPress") : t("careLater"))}</p>
    <div class="care-btns">
      ${IN_WECHAT ? "" : `<a class="btn" id="careDl" download="care-${h(orderNo || "info")}.png">${h(t("careSave"))}</a>`}
      <button class="btn secondary" id="careOk">${h(t("careGot"))}</button>
    </div>
  </div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.addEventListener("click", (e) => { if (e.target === m) close(); });
  m.querySelector(".close-x").onclick = close;
  m.querySelector("#careOk").onclick = close;
  const url = await careImage(items, orderNo);
  if (!m.isConnected) return true;
  m.querySelector(".care-img").innerHTML = `<img src="${url}" alt="${h(t("careTitle"))}">`;
  const dl = m.querySelector("#careDl");
  if (dl) dl.href = url;
  return true;
}

// 订单详情里的商品名 → 现在菜单里的产品（用来找说明）
function productsForItems(items) {
  return (items || []).map((it) => products.find((p) => p.name === it.product_name)).filter(Boolean);
}

// ---------- 我的订单 ----------
// 本机记住下过的订单号和联系方式；每次打开都向服务器查最新状态
function myOrders() {
  try { return JSON.parse(localStorage.getItem(MY_ORDERS_KEY)) || []; } catch { return []; }
}
function saveMyOrders(list) {
  try { localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(list.slice(0, 30))); } catch {}
}
function rememberOrder(orderNo, contact) {
  const list = myOrders().filter((o) => o.order_no !== orderNo);
  list.unshift({ order_no: orderNo, contact, saved_at: new Date().toISOString() });
  saveMyOrders(list);
}
function forgetOrder(orderNo) {
  saveMyOrders(myOrders().filter((o) => o.order_no !== orderNo));
}

const itemName = (it) => {
  const en = getLang() === "en";
  const pn = (en && it.product_name_en) || it.product_name;
  const vn = (en && it.variant_name_en) || it.variant_name;
  return pn + (vn ? " · " + vn : "");
};
const pickupText = (o) => {
  const label = getLang() === "en" && o.pickup_label_en ? o.pickup_label_en : (o.pickup_label || "");
  return formatDateL(o.pickup_date) + (label ? " " + label : "");
};
const statusTag = (st) => {
  const cls = { pending: "", paid: "ok", done: "grey", cancelled: "red" }[st] ?? "grey";
  return `<span class="tag ${cls}">${h(t("status_" + st))}</span>`;
};

async function openMyOrders() {
  const saved = myOrders();
  let contact = "";
  try { contact = (JSON.parse(localStorage.getItem(CONTACT_KEY)) || {}).contact || ""; } catch {}
  const sheet = openSheet(`
    <div class="dr-head"><div class="dr-title"><h2>${h(t("myOrders"))}</h2></div><button class="close-x" aria-label="${h(t("close"))}">×</button></div>
    <div class="dr-body">
    <div id="olist">${saved.length
      ? saved.map((o) => `<div class="order-row" data-no="${h(o.order_no)}"><div><b>#${h(o.order_no)}</b><small>${h(t("lookingUp"))}</small></div></div>`).join("")
      : `<p class="hint">${h(t("noOrdersYet"))}</p>`}</div>
    <div class="lookup">
      <div class="section-title">${h(t("lookupTitle"))}</div>
      <p class="hint" style="margin:-4px 0 10px">${h(t("lookupHint"))}</p>
      <label class="field"><span>${h(t("orderNo"))}</span><input id="lkNo" inputmode="numeric" maxlength="10" placeholder="${h(t("orderNoPh"))}"></label>
      <label class="field"><span>${h(t("contact"))}</span><input id="lkContact" maxlength="100" value="${h(contact)}"></label>
      <div id="lkErr" class="err hidden"></div>
      <button class="btn block" id="lkBtn">${h(t("lookup"))}</button>
    </div>
    </div>`);
  sheet.querySelector(".close-x").onclick = closeSheet;

  // 逐个查最新状态
  saved.forEach(async (s) => {
    let o = null;
    try { o = await api.lookupOrder(s.order_no, s.contact); } catch {}
    const row = sheet.querySelector(`.order-row[data-no="${CSS.escape(s.order_no)}"]`);
    if (!row) return;
    if (!o) {
      row.innerHTML = `<div><b>#${h(s.order_no)}</b><small>${h(t("notFoundShort"))}</small></div><button class="btn small ghost" data-rm>${h(t("remove"))}</button>`;
      row.querySelector("[data-rm]").onclick = (e) => { e.stopPropagation(); forgetOrder(s.order_no); row.remove(); };
      return;
    }
    row.innerHTML = `<div><b>#${h(o.order_no)}</b><small>${h(t("pickup"))} ${h(pickupText(o))}</small></div>
      <div class="r-right">${statusTag(o.status)}<span class="price">${money(o.total)}</span></div>`;
    row.classList.add("tap");
    row.onclick = () => showOrderDetail(o, s.contact);
  });

  sheet.querySelector("#lkBtn").onclick = async () => {
    const no = sheet.querySelector("#lkNo").value.trim();
    const c = sheet.querySelector("#lkContact").value.trim();
    const err = sheet.querySelector("#lkErr");
    err.classList.add("hidden");
    if (!no || !c) { err.textContent = t("notFound"); err.classList.remove("hidden"); return; }
    const btn = sheet.querySelector("#lkBtn");
    btn.disabled = true; btn.textContent = t("lookingUp");
    let o = null;
    try { o = await api.lookupOrder(no, c); } catch {}
    btn.disabled = false; btn.textContent = t("lookup");
    if (!o) { err.textContent = t("notFound"); err.classList.remove("hidden"); return; }
    rememberOrder(o.order_no, c);
    showOrderDetail(o, c);
  };
}

function showOrderDetail(o, contact) {
  const payInfo = pick(settings, "payment_info");
  const created = new Date(o.created_at);
  const createdText = created.toLocaleString(getLang() === "en" ? "en-US" : "zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const active = o.status === "pending" || o.status === "paid";
  const open = active && isOpenDate(o.pickup_date);
  const deadline = o.pickup_date ? formatDeadline(o.pickup_date) : "";
  let manage = "";
  if (active) {
    if (open) {
      manage = `<div class="manage">
        <p class="hint">${h(t(o.status === "paid" ? "changeByPaid" : "changeBy", { deadline }))}</p>
        <div class="manage-btns">
          <button class="btn small secondary" id="chgBtn">${h(t("changeDate"))}</button>
          ${o.status === "pending" ? `<button class="btn small ghost" id="cxlBtn">${h(t("cancelOrder"))}</button>` : ""}
        </div>
        ${o.status === "paid" ? `<p class="hint">${h(t("paidNoCancel"))}</p>` : ""}
        <div id="chgBox"></div>
        <div id="mErr" class="err hidden"></div>
      </div>`;
    } else {
      manage = `<div class="manage"><p class="hint">${h(t("pastDeadline", { deadline }))}</p></div>`;
    }
  }
  const sheet = openSheet(`
    <div class="dr-head"><button class="back-btn" id="backBtn">‹ ${h(t("back"))}</button><button class="close-x" aria-label="${h(t("close"))}">×</button></div>
    <div class="dr-body">
    <div class="od-head"><h2 class="serif">#${h(o.order_no)}</h2>${statusTag(o.status)}</div>
    <p class="hint" style="margin:4px 0 0">${h(t("hint_" + o.status))}</p>
    <div class="receipt">
      <div class="r"><span>${h(t("pickup"))}</span><span>${h(pickupText(o))}</span></div>
      <div class="r"><span>${h(t("orderedAt"))}</span><span>${h(createdText)}</span></div>
      ${(o.items || []).map((it) => `<div class="r"><span>${h(itemName(it))} ×${it.qty}</span><span>${money(it.unit_price * it.qty)}</span></div>`).join("")}
      <div class="r total"><span>${h(t("total"))}</span><b class="price">${money(o.total)}</b></div>
    </div>
    ${careItems(productsForItems(o.items)).length && o.status !== "cancelled" ? `<button class="btn small secondary" id="careBtn" style="margin:4px 0 12px">${h(t("careOpen"))}</button>` : ""}
    ${manage}
    ${o.status === "pending" && payInfo ? `<div class="pay"><b>${h(t("payment"))}</b>${h(payInfo)}</div>` : ""}
    ${active ? locationHtml(o) : ""}
    </div>`);
  bindLocation(sheet);
  sheet.querySelector(".close-x").onclick = closeSheet;
  sheet.querySelector("#backBtn").onclick = openMyOrders;
  const cb = sheet.querySelector("#careBtn");
  if (cb) cb.onclick = () => showCare(productsForItems(o.items), o.order_no);
  if (!open) return;

  const errBox = sheet.querySelector("#mErr");
  const showErr = (e) => { errBox.textContent = errorText(e && e.message); errBox.classList.remove("hidden"); };
  const refresh = async (msg) => {
    let fresh = null;
    try { fresh = await api.lookupOrder(o.order_no, contact); } catch {}
    load(true); // 名额和库存变了，刷新菜单
    if (fresh) showOrderDetail(fresh, contact);
    if (msg) toast(msg);
  };

  // 改期：列出其他还没截单、名额够的日期
  sheet.querySelector("#chgBtn").onclick = () => {
    const box = sheet.querySelector("#chgBox");
    const need = o.item_count || (o.items || []).reduce((n, it) => n + it.qty, 0);
    const options = pickupDates.filter((d) => d.id !== o.pickup_date_id && remainingFor(d) >= need);
    if (!options.length) { box.innerHTML = `<p class="hint">${h(t("noOtherDates"))}</p>`; return; }
    let chosen = null;
    const render = () => {
      const cur = options.find((d) => d.id === chosen);
      box.innerHTML = `<div class="section-title">${h(t("chooseNewDate"))}</div>
        <div class="day-scroll">${options.map((d) => {
          const dp = dateParts(d.date);
          return `<button class="day ${chosen === d.id ? "on" : ""}" data-nd="${h(d.id)}"><span class="wd">${h(dp.wd)}</span><span class="dn">${h(dp.day)}</span><span class="mon">${h(dp.mon)}</span></button>`;
        }).join("")}</div>
        ${cur ? `<p class="hint" style="margin:8px 0">${h(formatDateL(cur.date))}${pick(cur, "label") ? " · " + h(pick(cur, "label")) : ""}</p>
        <button class="btn block" id="moveBtn">${h(t("moveTo", { date: formatDateL(cur.date) }))}</button>` : ""}`;
      box.querySelectorAll("[data-nd]").forEach((b) => b.onclick = () => { chosen = b.dataset.nd; render(); });
      const mv = box.querySelector("#moveBtn");
      if (mv) mv.onclick = async () => {
        mv.disabled = true;
        errBox.classList.add("hidden");
        try {
          await api.changePickup(o.order_no, contact, chosen);
          await refresh(t("dateChanged"));
        } catch (e) { mv.disabled = false; showErr(e); }
      };
    };
    render();
  };

  // 取消：点两次确认（避免误触）
  const cx = sheet.querySelector("#cxlBtn");
  if (cx) {
    let armed = false;
    cx.onclick = async () => {
      if (!armed) {
        armed = true;
        cx.textContent = t("confirmCancel");
        cx.classList.add("danger");
        setTimeout(() => { if (armed && cx.isConnected) { armed = false; cx.textContent = t("cancelOrder"); cx.classList.remove("danger"); } }, 4000);
        return;
      }
      cx.disabled = true;
      errBox.classList.add("hidden");
      try {
        await api.cancelOrder(o.order_no, contact);
        await refresh(t("orderCancelled"));
      } catch (e) { cx.disabled = false; showErr(e); }
    };
  }
}

// ---------- 启动 ----------
let loaded = false;
function renderAll() {
  renderStatic();
  if (!loaded) return;
  renderHeader();
  renderBanner();
  renderGrid();
  renderCartBar();
  centerCutouts(document);
}

async function load(quiet) {
  try {
    const [s, shop] = await Promise.all([api.getSettings(), api.getShop()]);
    settings = s || {};
    products = shop.products || [];
    // 过了截单时间（取货日前的周五下午 2 点）的日期不给顾客选
    pickupDates = (shop.pickupDates || []).filter((d) => isOpenDate(d.date));
    loaded = true;
    const changed = reconcileCart();
    renderAll();
    if (changed && quiet) toast(t("cartUpdated"));
  } catch (e) {
    if (!quiet) $("#grid").innerHTML = `<div class="loading">${h(t("loadFailed"))}</div>`;
    console.error(e);
  }
}

(async () => {
  renderStatic();
  $("#langBtn").onclick = toggleLang;
  api = await getApi();
  if (IS_DEMO) $("#demoBar").classList.remove("hidden");
  $("#checkoutBtn").onclick = openCheckout;
  $("#cartSum").onclick = openCheckout;
  $("#ordersBtn").onclick = openMyOrders;
  $("#cartBtn").onclick = () => { if (cartTotals().count) openCheckout(); else toast(t("E_EMPTY")); };
  await load();
})();
