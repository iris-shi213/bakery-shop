import { getApi, IS_DEMO, money, escapeHtml as h, safeImg, focusStyle, isOpenDate, productImages, bannerImage, variantImage } from "./api.js";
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

// Gold "score lines" (like the cuts on a loaf) used as a divider band in the product detail
let scoreSeq = 0;
const scoreBand = (cls = "") => {
  const id = "sc" + (++scoreSeq);
  return `<svg class="score-band ${cls}" width="100%" aria-hidden="true"><defs><pattern id="${id}" width="18" height="10" patternUnits="userSpaceOnUse"><path d="M5 9L12 1" stroke-width="2.5" stroke-linecap="round"/></pattern></defs><rect width="100%" height="100%" fill="url(#${id})"/></svg>`;
};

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

const reduceMotion = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
const shopName = () => pick(settings, "shop_name") || t("shopFallback");
const breadsN = (n) => (n === 1 && getLang() === "en" ? t("breadsOne") : t("breadsN", { n }));
const sel = (attr, val) => `[${attr}="${window.CSS && CSS.escape ? CSS.escape(String(val)) : String(val)}"]`;
const TRASH_SVG = `<svg class="trash" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>`;
const BAG_SVG = `<svg aria-hidden="true" width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h4l3 14h14l3-10H9"/><circle cx="12" cy="25" r="2" fill="currentColor"/><circle cx="22" cy="25" r="2" fill="currentColor"/><circle cx="25" cy="18" r="6" fill="currentColor" stroke="none"/><path class="plus-mark" d="M25 15v6M22 18h6" stroke-width="2"/></svg>`;

// ---------- 顶部 ----------
function renderHeader() {
  const name = shopName();
  $("#shopName").textContent = name;
  $("#footName").textContent = name;
  document.title = name;
  $("#shopIntro").textContent = pick(settings, "intro");
  const n = $("#notice");
  const notice = pick(settings, "notice");
  n.textContent = notice;
  n.classList.toggle("hidden", !notice);
  const area = pick(settings, "pickup_area");
  const loc = $("#hdrLoc");
  loc.innerHTML = area ? `${PIN_SVG}<span>${h(area)}</span>` : "";
  loc.title = area ? t("addrAfterOrder") : "";
  loc.classList.toggle("hidden", !area);
  $("#footArea").innerHTML = area ? `${PIN_SVG}<span>${h(t("pickupAreaChip", { area }))}</span>` : "";
}

// ---------- 封面：店名在面包后面，一行字在后面循环滚动 ----------
// 面包图：后台勾了「主推」的产品的透明底图（轮播图优先），没有就用第一个有透明底图的产品
function coverImage() {
  const live = products.filter((p) => (p.variants || []).some(available));
  for (const p of [...live.filter((x) => x.featured), ...live]) {
    for (const im of [bannerImage(p), productImages(p)[0]]) if (im && isCutout(im.url)) return im.url;
  }
  return "";
}
function renderCover() {
  const title = (settings.shop_name_en || "").trim() || shopName();
  $("#cvTitle").textContent = title;
  $("#cover").setAttribute("aria-label", title);
  const m = t("coverMarquee");
  $("#cvMarqSr").textContent = m;
  const unit = `<span>${m.split("·").map((x) => h(x.trim())).join("<i>·</i>")}<i>·</i></span>`;
  $("#cvTrack").innerHTML = unit.repeat(4);
  const url = coverImage();
  $("#cvArt").classList.toggle("hidden", !url);
  const img = $("#cvBread");
  if (url && img.getAttribute("src") !== url) img.src = url;
}

// 往下滚时，封面稍微上移、缩小、变淡；面包跟着放大一点、转一点
let cvRaf = 0;
function coverScroll() {
  if (cvRaf) return;
  cvRaf = requestAnimationFrame(() => {
    cvRaf = 0;
    const el = $("#coverIn");
    if (!el || reduceMotion()) return;
    const vh = window.innerHeight || 1;
    const k = Math.min(1, window.scrollY / vh);
    el.style.transform = `translateY(${(-k * 40).toFixed(1)}px) scale(${(1 - k * 0.06).toFixed(4)})`;
    el.style.opacity = (1 - k * 0.55).toFixed(3);
    el.style.setProperty("--cvk", Math.min(1, window.scrollY / (vh * 0.35)).toFixed(3));
  });
}

// Order Now：平滑滚到商品区，白色的一层整个盖住封面
let wRaf = 0;
function goOrder() {
  const paper = $("#paper");
  const to = paper.getBoundingClientRect().top + window.scrollY + 28; // 跳过上面的圆角边
  const from = window.scrollY, dist = Math.abs(to - from);
  if (reduceMotion() || dist < 4) { window.scrollTo(0, to); return; }
  const dur = Math.min(1200, Math.max(700, 400 + dist * 0.5));
  const ease = (x) => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const t0 = performance.now();
  cancelAnimationFrame(wRaf);
  const stop = () => cancelAnimationFrame(wRaf);
  window.addEventListener("wheel", stop, { once: true, passive: true });
  window.addEventListener("touchstart", stop, { once: true, passive: true });
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    window.scrollTo(0, from + (to - from) * ease(k));
    if (k < 1) wRaf = requestAnimationFrame(step);
  };
  wRaf = requestAnimationFrame(step);
}

// ---------- 菜单：一行一个面包，透明底图放在木托盘上 ----------
// "还剩 n 份" / "现做，不限量" for a product (all its in-stock options together)
function stockInfo(vs) {
  const totalLeft = vs.every((v) => v.stock != null) ? vs.reduce((s, v) => s + v.stock, 0) : null;
  if (totalLeft == null) return { text: t("unlimited"), low: false };
  if (totalLeft <= 5) return { text: t("onlyLeft", { n: totalLeft }), low: true };
  return { text: t("left", { n: totalLeft }), low: false };
}

function rowArt(p, label) {
  const im = productImages(p)[0];
  if (im && isCutout(im.url)) {
    return `<div class="tray-area">
      <div class="tray-shadow" aria-hidden="true"></div>
      <img class="tray" src="images/tray.webp" alt="" draggable="false">
      <button class="bread" type="button" data-open data-fly aria-label="${h(label)}"><img src="${h(im.url)}" alt="" draggable="false" loading="lazy"></button>
    </div>`;
  }
  // 普通照片（JPEG）放不上托盘，就用圆角照片
  return `<button class="row-photo" type="button" data-open data-fly aria-label="${h(label)}">${im ? imgTag(im) : BREAD_SVG}</button>`;
}

function productQty(p) {
  return (p.variants || []).reduce((s, v) => s + inCart(v.id), 0);
}
function singleVariant(p) {
  const vs = (p.variants || []).filter(available);
  return vs.length === 1 ? vs[0] : null;
}

// 没装过：「装进纸袋 +」；装过：深色的 − 数量 +（只剩 1 个时减号变成垃圾桶）
// 有多个规格的产品点按钮会打开详情，让客户先选规格
function rowControls(p) {
  const name = pick(p, "name");
  const v = singleVariant(p);
  const n = productQty(p);
  if (v && n > 0) {
    const max = v.stock == null ? 99 : v.stock;
    return `<div class="step" role="group" aria-label="${h(name)}">
      <button type="button" data-act="dec" aria-label="${h(t(n === 1 ? "removeItem" : "oneLess", { item: name }))}">${n === 1 ? TRASH_SVG : "−"}</button>
      <span class="n" aria-live="polite">${n}</span>
      <button type="button" data-act="inc" aria-label="${h(t("oneMore", { item: name }))}" ${n >= max ? "disabled" : ""}>+</button>
    </div>`;
  }
  return `<button class="add-btn" type="button" data-act="add">${h(t("addToCart"))}<span aria-hidden="true">+</span></button>`
    + (n ? `<span class="in-bag">${h(t("inBagN", { n }))}</span>` : "");
}

function renderRows() {
  const grid = $("#grid");
  const list = products.filter((p) => (p.variants || []).some(available));
  $("#empty").classList.toggle("hidden", list.length > 0);
  grid.setAttribute("aria-label", t("menuLabel"));
  grid.innerHTML = list.map((p) => {
    const name = pick(p, "name");
    const vs = p.variants.filter(available).sort((a, b) => unitPrice(a) - unitPrice(b));
    const cheapest = vs[0];
    const anySale = vs.some((v) => v.sale_price != null && Number(v.sale_price) < Number(v.price));
    const st = stockInfo(vs);
    const desc = pick(p, "description");
    const label = `${name}, ${money(unitPrice(cheapest))}`;
    return `<div class="row" data-id="${h(p.id)}">
      ${rowArt(p, label)}
      <div class="row-info">
        <div class="row-head">
          <h3><button class="row-name" type="button" data-open>${h(name)}</button></h3>
          <span class="price">${priceHtml(cheapest)}${vs.length > 1 ? `<span class="from">${h(t("from"))}</span>` : ""}</span>
        </div>
        ${anySale ? `<span class="tag red sale-tag">${h(t("sale"))}</span>` : ""}
        ${desc ? `<p class="row-desc">${h(desc)}</p>` : ""}
        <div class="row-buy">
          <span class="row-ctl" data-ctl="${h(p.id)}">${rowControls(p)}</span>
          <span class="row-left${st.low ? " low" : ""}">${h(st.text)}</span>
        </div>
      </div>
    </div>`;
  }).join("");
  grid.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => openProduct(b.closest(".row").dataset.id)));
  grid.querySelectorAll("[data-ctl]").forEach((slot) => slot.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) onControl(slot.dataset.ctl, b.dataset.act);
  }));
}

function updateControls() {
  document.querySelectorAll("[data-ctl]").forEach((slot) => {
    const p = products.find((x) => String(x.id) === slot.dataset.ctl);
    if (p) slot.innerHTML = rowControls(p);
  });
}

function changeQty(v, delta) {
  const max = v.stock == null ? 99 : v.stock;
  const line = cart.find((c) => c.variantId === v.id);
  const before = line?.qty || 0;
  const next = Math.min(Math.max(before + delta, 0), max);
  if (line) line.qty = next;
  else if (next > 0) cart.push({ variantId: v.id, qty: next });
  cart = cart.filter((c) => c.qty > 0);
  saveCart();
  renderBag();
  return next > before;
}

function onControl(id, act) {
  const p = products.find((x) => String(x.id) === id);
  if (!p) return;
  const v = singleVariant(p);
  if (!v) return openProduct(p.id);
  const added = changeQty(v, act === "dec" ? -1 : 1);
  if (added) fly(p.id, v.id);
  // 按钮重画过了，键盘焦点放回同一个位置
  const slot = document.querySelector(sel("data-ctl", id));
  const again = slot && (slot.querySelector(`[data-act="${act}"]`) || slot.querySelector("button"));
  if (again && document.activeElement === document.body) again.focus();
}

// 面包飞进纸袋（只在电脑上：纸袋栏在右边看得到时）
// 手机上纸袋在页面下面，不做这个动画
const NARROW = window.matchMedia ? matchMedia("(max-width: 899px)") : { matches: false };
function fly(productId, variantId) {
  if (NARROW.matches) return;
  const bag = document.querySelector(`#bags ${sel("data-bag", variantId)}`);
  if (!bag) return;
  const pop = () => { bag.classList.remove("pop"); void bag.offsetWidth; bag.classList.add("pop"); };
  const row = document.querySelector(`#grid ${sel("data-id", productId)}`);
  const src = row && row.querySelector("[data-fly] img");
  if (!src || reduceMotion() || !src.animate) { pop(); return; }
  const a = src.getBoundingClientRect();
  const b = bag.getBoundingClientRect();
  if (a.bottom < 0 || a.top > window.innerHeight) { pop(); return; }
  const clone = src.cloneNode();
  clone.removeAttribute("loading");
  const f = findVariant(variantId);
  const vim = f && variantImage(f.p, f.v);
  if (vim) clone.src = vim.url;
  Object.assign(clone.style, { position: "fixed", left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px", zIndex: 60, pointerEvents: "none", margin: 0, objectFit: getComputedStyle(src).objectFit });
  document.body.appendChild(clone);
  bag.style.opacity = "0";
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height * 0.6 - (a.top + a.height / 2);
  const s = Math.min(1, (b.width * 0.85) / a.width);
  const anim = clone.animate([
    { transform: "translate(0,0) scale(1) rotate(0deg)" },
    { transform: `translate(${dx * 0.45}px,${dy * 0.15 - 90}px) scale(${(1 + s) / 2}) rotate(-12deg)`, offset: 0.45 },
    { transform: `translate(${dx}px,${dy}px) scale(${s}) rotate(4deg)`, opacity: 0.9 },
  ], { duration: 700, easing: "cubic-bezier(.45,.05,.45,1)" });
  anim.onfinish = () => { clone.remove(); bag.style.opacity = ""; pop(); };
}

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
  // 选规格时，照片滑到这个规格的图（后台没给规格选图就是封面）
  const ims = productImages(p);
  const showVariantPic = (smooth) => {
    const g = sheet.querySelector(".gallery");
    const im = variantImage(p, sel);
    const i = im ? ims.findIndex((x) => x.url === im.url) : -1;
    if (!g || i < 0) return;
    g.scrollTo({ left: i * g.clientWidth, behavior: smooth && !reduceMotion() ? "smooth" : "auto" });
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
    showVariantPic(true);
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
    closeSheet();
    renderBag();
    fly(p.id, sel.id);
  };
  refresh();
  if (sel.image_url) requestAnimationFrame(() => showVariantPic(false));
}

// ---------- 纸袋 ----------
function reconcileCart() {
  // 刷新后如果有商品下架、卖完或库存变少，纸袋自动跟着调整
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

function remainingFor(d) {
  return d.capacity == null ? Infinity : Math.max(d.capacity - d.booked, 0);
}

// 纸袋栏有三个阶段：idle（挑面包）→ order（移到页面中间，打印小票，填取货信息）→ done（下单成功）
let phase = "idle";
let chosenDate = null;
let orderTime = "";
let doneData = null;
let stTimer = 0, sRaf = 0;
const BAG_ROT = ["-3deg", "2deg", "-1deg", "3deg"];

function sticker() {
  const en = (settings.shop_name_en || "").trim();
  const words = en.split(/\s+/).slice(0, 2);
  // shrink the text so the longest word fits inside the round sticker
  const fs = Math.max(6, Math.min(10, 31 / (Math.max(...words.map((w) => w.length)) * 0.6))).toFixed(1);
  return en
    ? `<span class="sticker" aria-hidden="true" style="font-size:${fs}px">${words.map(h).join("<br>")}</span>`
    : `<img class="sticker logo-st" src="logo.svg" alt="">`;
}

function bagRowHtml() {
  if (!cart.length) return `<div class="bag-empty"><span class="wide-only">${h(t("bagEmpty"))}</span><span class="narrow-only">${h(t("bagEmptyM"))}</span></div>`;
  return cart.map((c, i) => {
    const f = findVariant(c.variantId);
    if (!f) return "";
    const { p, v } = f;
    const im = variantImage(p, v);
    const name = itemLabel(v.id);
    const max = v.stock == null ? 99 : v.stock;
    const pic = im ? `<img class="${isCutout(im.url) ? "in-cut" : "in-photo"}" src="${h(im.url)}" alt="">` : BREAD_SVG;
    return `<div class="bag-item">
      <div class="bag" data-bag="${h(v.id)}" style="--rot:${BAG_ROT[i % 4]}">
        <div class="bag-top"></div>
        <div class="bag-body">${pic}</div>
        ${sticker()}
        <span class="bag-q">×${c.qty}</span>
      </div>
      <span class="bag-name">${h(name)}</span>
      <div class="bag-step">
        <button type="button" data-c="${h(v.id)}" data-d="-1" aria-label="${h(t(c.qty === 1 ? "removeItem" : "oneLess", { item: name }))}">${c.qty === 1 ? TRASH_SVG : "−"}</button>
        <span>${c.qty}</span>
        <button type="button" data-c="${h(v.id)}" data-d="1" aria-label="${h(t("oneMore", { item: name }))}" ${c.qty >= max ? "disabled" : ""}>+</button>
      </div>
    </div>`;
  }).join("");
}

function bumpLine(variantId, d) {
  const f = findVariant(variantId);
  if (f) changeQty(f.v, d);
}

// 纸袋栏的外框（关闭按钮、标题、纸袋、下面一栏）只在换阶段时整个重画；
// 下单时改数量只更新纸袋和小票上的几行，正在填的表单和打印动画不受影响
function renderAsideShell() {
  const aside = $("#bags");
  aside.innerHTML = `
    ${phase !== "idle" ? `<div class="close-wrap"><button class="panel-x" type="button" id="panelX" aria-label="${h(t("close"))}"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>` : ""}
    <div class="bag-head"><span class="bag-title" id="bagTitle"></span><span class="bag-n" id="bagN"></span></div>
    <div class="bag-row" id="bagRow"></div>
    <div class="order-col" id="orderCol"></div>`;
  aside.classList.toggle("is-done", phase === "done");
  const x = $("#panelX");
  if (x) x.onclick = closePanel;
  aside.querySelector("#bagRow").addEventListener("click", (e) => {
    const b = e.target.closest("[data-c]");
    if (b) bumpLine(b.dataset.c, Number(b.dataset.d));
  });
}

function renderBag() {
  const { count, total } = cartTotals();
  const badge = $("#cartBadge");
  badge.textContent = count;
  badge.classList.toggle("hidden", count === 0);
  $("#mbar").classList.toggle("hidden", !(count > 0 && phase === "idle"));
  $("#mbarN").textContent = `${t("cart")} · ${breadsN(count)}`;
  $("#mbarTotal").textContent = money(total);
  updateControls();

  if (phase === "order" && !count) { closePanel(); return; }
  const aside = $("#bags");
  if (!aside.querySelector("#orderCol")) renderAsideShell();
  $("#bagTitle").textContent = t("myBag");
  $("#bagN").textContent = breadsN(count);
  $("#bagRow").innerHTML = bagRowHtml();

  if (phase === "idle") {
    $("#orderCol").innerHTML = `
      <div class="order-line">
        <div class="total-box"><span>${h(t("total"))}</span><span class="price">${money(total)}</span></div>
        <button class="order-btn" type="button" id="orderBtn" ${count ? "" : "disabled"}>${h(t("order"))}${BAG_SVG}</button>
      </div>`;
    $("#orderBtn").onclick = startOrder;
  } else if (phase === "order") {
    renderReceiptLines();
    renderDates();
  }
}

// ---------- 下单：纸袋栏移到页面中间，打印出一张小票 ----------
const pad2 = (n) => String(n).padStart(2, "0");

function startOrder() {
  if (!cartTotals().count) { toast(t("E_EMPTY")); return; }
  if (phase !== "idle") return;
  const aside = $("#bags");
  const r = aside.getBoundingClientRect();
  // 纸袋栏不在屏幕里（手机上在页面下面）就不做移动动画，直接出现在中间
  const from = r.bottom > 0 && r.top < window.innerHeight ? r : null;
  const now = new Date();
  orderTime = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  phase = "order";
  renderAsideShell();
  renderOrderForm();
  setFocusMode(true);
  renderBag();
  openPanel(from);
}

function setFocusMode(on) {
  const aside = $("#bags");
  aside.classList.toggle("focus", on);
  if (on) { aside.setAttribute("role", "dialog"); aside.setAttribute("aria-modal", "true"); }
  else { aside.removeAttribute("role"); aside.removeAttribute("aria-modal"); }
  $("#ov").classList.toggle("hidden", !on);
  // 下单时后面的页面点不到，键盘也跳过它们
  ["#cover", "#notice", "#siteHead", "#demoBar", "#shopIntro", ".left", "#siteFoot", "#mbar"].forEach((s) => {
    const el = $(s);
    if (el) el.toggleAttribute("inert", on);
  });
  document.body.style.overflow = on ? "hidden" : "";
}

function openPanel(from) {
  const aside = $("#bags");
  aside.scrollTop = 0;
  const reduce = reduceMotion();
  const MOVE = reduce || !from || !aside.animate ? 0 : 520;
  if (MOVE) {
    const to = aside.getBoundingClientRect();
    aside.animate([
      { transform: `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${(from.width / to.width).toFixed(3)})`, transformOrigin: "top left" },
      { transform: "none", transformOrigin: "top left" },
    ], { duration: MOVE, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  // 移到中间后，面板里滚到出纸口，然后开始打印
  const SCROLL = reduce ? 0 : 450;
  const wait = ((MOVE + SCROLL) / 1000 + 0.15).toFixed(2) + "s";
  aside.querySelectorAll(".feed, .buzz").forEach((el) => { el.style.animationDelay = wait; });
  clearTimeout(stTimer);
  stTimer = setTimeout(() => {
    const printer = aside.querySelector(".printer");
    if (printer) panelScroll(printer.offsetTop - 60, SCROLL); // 给右上角的关闭按钮留出位置
    const first = $("#panelX");
    if (first) first.focus({ preventScroll: true });
  }, MOVE);
}

function panelScroll(to, dur) {
  const aside = $("#bags");
  to = Math.max(0, Math.min(to, aside.scrollHeight - aside.clientHeight));
  if (!dur) { aside.scrollTop = to; return; }
  const from = aside.scrollTop, t0 = performance.now();
  const ease = (x) => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  cancelAnimationFrame(sRaf);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    aside.scrollTop = from + (to - from) * ease(k);
    if (k < 1) sRaf = requestAnimationFrame(step);
  };
  sRaf = requestAnimationFrame(step);
}

// 点遮罩、关闭按钮或按 Esc：还在填单就收起（纸袋保留）；已经下好单就回到菜单
function closePanel() {
  if (phase === "idle") return;
  clearTimeout(stTimer);
  cancelAnimationFrame(sRaf);
  phase = "idle";
  doneData = null;
  setFocusMode(false);
  renderAsideShell();
  renderBag();
}

const zigzag = (cls) => `<div class="zz ${cls}" aria-hidden="true"></div>`;

function renderOrderForm() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(CONTACT_KEY)) || {}; } catch {}
  $("#orderCol").innerHTML = `
    <div class="printer buzz" aria-hidden="true"></div>
    <div class="paper-out">
      <div class="paper-shade"></div>
      <div class="feed" role="region" aria-label="${h(t("confirmOrder"))}">
        <div class="rc">
          <div class="rc-top"><img src="logo.svg" alt="" width="28" height="28"><b>${h(shopName())}</b><span>${h(t("confirmOrder"))}</span><small>${h(orderTime)}</small></div>
          <div class="rc-rule"></div>
          <div class="rc-lines" id="rcLines"></div>
          <div class="rc-rule"></div>
          <div class="rc-total"><span>${h(t("totalCaps"))}</span><span class="price" id="rcTotal"></span></div>
          <div class="rc-form">
            <div class="rc-form-h"><span>${h(t("pickupInfo"))}</span><small><span class="req">*</span> ${h(t("required"))}</small></div>
            <div class="f-group" role="group" aria-labelledby="pdLabel">
              <span class="f-lbl" id="pdLabel">${h(t("pickupDate"))}<span class="req" aria-hidden="true">*</span></span>
              <div id="rcDates"></div>
              <span class="f-err" id="errDate" aria-live="polite"></span>
            </div>
            <label class="f-label"><span>${h(t("yourName"))}<span class="req" aria-hidden="true">*</span></span>
              <input id="fName" class="rc-in" maxlength="50" autocomplete="name" required aria-required="true" aria-describedby="errName" value="${h(saved.name || "")}">
              <span class="f-err" id="errName" aria-live="polite"></span></label>
            <label class="f-label"><span>${h(t("contact"))}<span class="req" aria-hidden="true">*</span></span>
              <input id="fContact" class="rc-in" maxlength="100" required aria-required="true" aria-describedby="errContact" value="${h(saved.contact || "")}">
              <span class="f-err" id="errContact" aria-live="polite"></span></label>
            <label class="f-label"><span>${h(t("note"))}</span>
              <textarea id="fNote" class="rc-in rc-ta" maxlength="500"></textarea></label>
            <p class="rc-note">${h(t("payHint"))}</p>
            <div class="srv-err hidden" id="errSrv" role="alert"></div>
            <button class="rc-submit" type="button" id="submitBtn">${h(t("submit"))} <span aria-hidden="true">→</span></button>
            <button class="rc-cancel" type="button" id="cancelBtn">${h(t("notYet"))}</button>
          </div>
        </div>
        ${zigzag("down")}
      </div>
    </div>`;
  $("#submitBtn").onclick = submitOrder;
  $("#cancelBtn").onclick = closePanel;
  const clear = (id) => () => setErr(id, "");
  $("#fName").addEventListener("input", clear("errName"));
  $("#fContact").addEventListener("input", clear("errContact"));
}

function setErr(id, msg) {
  const el = $("#" + id);
  if (!el) return;
  el.textContent = msg;
  const input = { errName: "#fName", errContact: "#fContact" }[id];
  if (input) {
    $(input).classList.toggle("bad", !!msg);
    $(input).setAttribute("aria-invalid", msg ? "true" : "false");
  }
  if (id === "errDate") document.querySelectorAll("#rcDates .date-btn").forEach((b) => b.classList.toggle("bad", !!msg));
}

function renderReceiptLines() {
  const box = $("#rcLines");
  if (!box) return;
  box.innerHTML = cart.map((c) => {
    const f = findVariant(c.variantId);
    if (!f) return "";
    const name = itemLabel(c.variantId);
    const max = f.v.stock == null ? 99 : f.v.stock;
    return `<div class="rc-line">
      <span class="rc-item">${c.qty} × ${h(name)}</span>
      <span class="rc-qty">
        <button type="button" data-c="${h(c.variantId)}" data-d="-1" aria-label="${h(t(c.qty === 1 ? "removeItem" : "oneLess", { item: name }))}">${c.qty === 1 ? TRASH_SVG : "−"}</button>
        <button type="button" data-c="${h(c.variantId)}" data-d="1" aria-label="${h(t("oneMore", { item: name }))}" ${c.qty >= max ? "disabled" : ""}>+</button>
      </span>
      <span class="rc-amt">${money(unitPrice(f.v) * c.qty)}</span>
    </div>`;
  }).join("");
  box.querySelectorAll("[data-c]").forEach((b) => b.addEventListener("click", () => bumpLine(b.dataset.c, Number(b.dataset.d))));
  $("#rcTotal").textContent = money(cartTotals().total);
}

function renderDates() {
  const box = $("#rcDates");
  if (!box) return;
  const { count } = cartTotals();
  if (chosenDate && !pickupDates.some((d) => d.id === chosenDate && remainingFor(d) >= count)) chosenDate = null;
  if (!pickupDates.length) { box.innerHTML = `<p class="rc-note">${h(t("noDates"))}</p>`; return; }
  if (!chosenDate && pickupDates.length === 1 && remainingFor(pickupDates[0]) >= count) chosenDate = pickupDates[0].id;
  const cur = pickupDates.find((d) => d.id === chosenDate);
  box.innerHTML = `<div class="date-grid">${pickupDates.map((d) => {
    const rem = remainingFor(d);
    const ok = rem >= count;
    const label = pick(d, "label");
    const tag = !ok ? t("full") : d.capacity != null && rem <= 5 ? t("remain", { n: rem }) : "";
    return `<button type="button" class="date-btn${d.id === chosenDate ? " on" : ""}" data-date="${h(d.id)}" aria-pressed="${d.id === chosenDate}" ${ok ? "" : "disabled"}>
      <b>${h(formatDateL(d.date))}</b>${label ? `<span>${h(label)}</span>` : ""}${tag ? `<span class="dtag">${h(tag)}</span>` : ""}
    </button>`;
  }).join("")}</div>${cur ? `<p class="rc-note">${h(t("changeBy", { deadline: formatDeadline(cur.date) }))}</p>` : ""}`;
  box.querySelectorAll("[data-date]").forEach((b) => b.addEventListener("click", () => {
    chosenDate = b.dataset.date;
    setErr("errDate", "");
    renderDates();
    const again = box.querySelector(sel("data-date", chosenDate));
    if (again) again.focus();
  }));
}

async function submitOrder() {
  const name = $("#fName").value.trim();
  const contact = $("#fContact").value.trim();
  const note = $("#fNote").value.trim();
  const srv = $("#errSrv");
  srv.classList.add("hidden");
  const errs = {};
  if (!chosenDate) errs.errDate = t("needDate");
  if (!name) errs.errName = t("needName");
  if (!contact) errs.errContact = t("needContact");
  ["errDate", "errName", "errContact"].forEach((id) => setErr(id, errs[id] || ""));
  if (Object.keys(errs).length) {
    const first = errs.errDate ? $("#rcDates button:not(:disabled)") : errs.errName ? $("#fName") : $("#fContact");
    if (first) first.focus();
    return;
  }
  const btn = $("#submitBtn");
  btn.disabled = true;
  btn.textContent = t("submitting");
  try {
    const res = await api.placeOrder({ name, contact, note, pickupId: chosenDate, items: cart });
    try { localStorage.setItem(CONTACT_KEY, JSON.stringify({ name, contact })); } catch {}
    rememberOrder(res.order_no, contact);
    const lines = cart.map((c) => ({ ...findVariant(c.variantId), qty: c.qty }));
    cart = [];
    saveCart();
    chosenDate = null;
    phase = "done";
    doneData = { res, lines, name, contact };
    renderAsideShell();
    renderDone();
    renderBag();
    load(); // 刷新库存
  } catch (e) {
    // 先按旧数据把错误翻译好（商品名要用刷新前的），再刷新库存
    const msg = errorText(e && e.message);
    btn.disabled = false;
    btn.innerHTML = `${h(t("submit"))} <span aria-hidden="true">→</span>`;
    await load(true); // 拿最新库存和名额，更新纸袋和日期
    if (phase === "order") {
      srv.textContent = msg;
      srv.classList.remove("hidden");
      srv.scrollIntoView({ block: "center", behavior: reduceMotion() ? "auto" : "smooth" });
    } else {
      toast(msg);
    }
  }
}

// ---------- 下单成功：小票盖章，再打印一张「怎么取货和付款」 ----------
function renderDone() {
  const { res, lines, name, contact } = doneData;
  const label = getLang() === "en" && res.pickup_label_en ? res.pickup_label_en : (res.pickup_label || "");
  const when = `${formatDateL(res.pickup_date)}${label ? " " + label : ""}`;
  const pay = pick(settings, "payment_info");
  $("#orderCol").innerHTML = `
    <div class="printer" aria-hidden="true"></div>
    <div class="paper-out">
      <div class="paper-shade"></div>
      <div class="fed" role="region" aria-label="${h(t("submitted"))}">
        <div class="rc">
          <div class="rc-top"><img src="logo.svg" alt="" width="28" height="28"><b>${h(shopName())}</b><span>${h(t("orderNo"))} #${h(res.order_no)}</span><small>${h(orderTime)}</small></div>
          <div class="rc-rule"></div>
          <div class="rc-lines">${lines.map((l) => `<div class="rc-line"><span class="rc-item">${l.qty} × ${h(pick(l.p, "name"))}${vName(l.v) ? " · " + h(vName(l.v)) : ""}</span><span class="rc-amt">${money(unitPrice(l.v) * l.qty)}</span></div>`).join("")}</div>
          <div class="rc-rule"></div>
          <div class="rc-total"><span>${h(t("totalCaps"))}</span><span class="price">${money(res.total)}</span></div>
          <div class="rc-done" role="status">
            <p class="rc-sr">${h(t("submitted"))}</p>
            <div class="rc-kv"><span>${h(t("pickup"))}</span><span>${h(when)}</span></div>
            <div class="rc-kv"><span>${h(t("name"))}</span><span>${h(name)}</span></div>
            <div class="rc-rule"></div>
            <div class="barcode" aria-hidden="true"></div>
            <div class="stamp" aria-hidden="true">${h(t("stamp"))}</div>
          </div>
        </div>
        ${zigzag("down")}
      </div>
    </div>
    <div class="paper-out second">
      <div class="feed" role="region" aria-label="${h(t("howTitle"))}" style="animation-delay:.7s">
        ${zigzag("up")}
        <div class="rc">
          <div class="rc-top small"><b>${h(t("howTitle"))}</b><small>${h(shopName())} · #${h(res.order_no)}</small></div>
          <div class="rc-rule"></div>
          <div id="doneAddr" class="rc-addr"><p class="rc-note">${h(t("addrLater"))}</p></div>
          <div class="rc-rule"></div>
          <ol class="rc-steps">
            ${pay ? `<li><b>${h(t("stepPay"))}</b><span class="pre">${h(pay)}</span></li>` : ""}
            <li>${h(t("stepPickup", { date: when }))}</li>
            <li>${h(t("stepShow", { no: res.order_no }))}</li>
          </ol>
          <p class="rc-note">${h(t("changeBy", { deadline: formatDeadline(res.pickup_date) }))}</p>
        </div>
        ${zigzag("down")}
      </div>
    </div>
    <div class="after">
      <p class="rc-note">${h(t("screenshot"))}<br>${h(t("seeMyOrders"))}</p>
      <button class="again-btn" type="button" id="againBtn">${h(t("again"))}</button>
    </div>`;
  $("#againBtn").onclick = closePanel;
  clearTimeout(stTimer);
  stTimer = setTimeout(() => {
    const a = $("#bags");
    panelScroll(a.querySelector(".fed").offsetTop - 60, reduceMotion() ? 0 : 900);
  }, reduceMotion() ? 0 : 300);
  // 打印完再弹出食用说明
  setTimeout(() => { if (doneData && doneData.res === res) showCare(lines.map((l) => l.p), res.order_no); }, reduceMotion() ? 600 : 3800);
  // 详细地址不公开，下单成功后用订单号+联系方式去拿
  api.lookupOrder(res.order_no, contact).then((o) => {
    const box = $("#doneAddr");
    const addr = (o && o.pickup_address || "").trim();
    if (!box || !addr) return;
    const note = getLang() === "en" && o.pickup_note_en ? o.pickup_note_en : (o.pickup_note || "");
    const q = encodeURIComponent(addr);
    box.innerHTML = `<span class="f-lbl">${h(t("pickupSpot"))}</span><span class="addr">${h(addr)}</span>${note ? `<span class="rc-note">${h(note)}</span>` : ""}
      <div class="addr-btns">
        <button type="button" class="addr-copy">${h(t("copyAddr"))}</button>
        <a class="addr-map" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">${h(t("viewMap"))}</a>
      </div>`;
    const cb = box.querySelector(".addr-copy");
    cb.onclick = () => navigator.clipboard?.writeText(addr).then(() => { cb.textContent = t("copied") + " ✓"; setTimeout(() => { cb.textContent = t("copyAddr"); }, 2000); }, () => {});
  }).catch(() => {});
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
// 已取消的订单分两种：店主在后台取消（"店主已取消"）和顾客自己取消（"已取消"）
const statusKey = (o) => (o.status === "cancelled" && o.cancelled_by === "owner" ? "cancelled_owner" : o.status);
const statusTag = (o) => {
  const cls = { pending: "", paid: "ok", done: "grey", cancelled: "red" }[o.status] ?? "grey";
  return `<span class="tag ${cls}">${h(t("status_" + statusKey(o)))}</span>`;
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
      <div class="r-right">${statusTag(o)}<span class="price">${money(o.total)}</span></div>`;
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
    <div class="od-head"><h2 class="serif">#${h(o.order_no)}</h2>${statusTag(o)}</div>
    <p class="hint" style="margin:4px 0 0">${h(t("hint_" + statusKey(o)))}</p>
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
  renderCover();
  renderRows();
  renderBag();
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
  $("#orderNow").onclick = goOrder;
  $("#ov").onclick = closePanel;
  $("#mbar").onclick = startOrder;
  $("#cartBtn").onclick = () => $("#bags").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
  const bread = $("#cvBread");
  bread.addEventListener("mouseenter", () => bread.classList.add("hov"));
  bread.addEventListener("mouseleave", () => bread.classList.remove("hov"));
  window.addEventListener("scroll", coverScroll, { passive: true });
  window.addEventListener("resize", coverScroll, { passive: true });
  coverScroll();
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if ($("#careModal")) { $("#careModal").remove(); return; }
    if ($("#sheet")) { closeSheet(); return; }
    closePanel();
  });
  api = await getApi();
  if (IS_DEMO) $("#demoBar").classList.remove("hidden");
  $("#ordersBtn").onclick = openMyOrders;
  await load();
})();
