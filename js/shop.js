import { getApi, IS_DEMO, money, escapeHtml as h, safeImg } from "./api.js";
import { t, pick, getLang, setLang, formatDateL } from "./i18n.js";

const CART_KEY = "bakery-cart-v1";
const CONTACT_KEY = "bakery-contact-v1";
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

function openSheet(inner) {
  closeSheet();
  const bd = document.createElement("div");
  bd.className = "sheet-backdrop";
  bd.id = "sheet";
  bd.innerHTML = `<div class="sheet" role="dialog">${inner}</div>`;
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
  btn.textContent = getLang() === "en" ? "中文" : "EN";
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
  document.title = name;
  $("#shopIntro").textContent = pick(settings, "intro");
  const n = $("#notice");
  const notice = pick(settings, "notice");
  n.textContent = notice;
  n.classList.toggle("hidden", !notice);
}

function renderGrid() {
  const grid = $("#grid");
  const list = products.filter((p) => (p.variants || []).some(available));
  $("#empty").classList.toggle("hidden", list.length > 0);
  grid.innerHTML = list.map((p) => {
    const vs = p.variants.filter(available).sort((a, b) => unitPrice(a) - unitPrice(b));
    const cheapest = vs[0];
    const totalLeft = vs.every((v) => v.stock != null) ? vs.reduce((s, v) => s + v.stock, 0) : null;
    const anySale = vs.some((v) => v.sale_price != null && Number(v.sale_price) < Number(v.price));
    return `
      <button class="card" data-id="${h(p.id)}">
        ${safeImg(p.image_url) ? `<img class="ph" src="${h(safeImg(p.image_url))}" alt="" loading="lazy">` : `<div class="ph"></div>`}
        <div class="body">
          <h3>${h(pick(p, "name"))}</h3>
          <div>
            ${anySale ? `<span class="tag red">${h(t("sale"))}</span> ` : ""}
            ${totalLeft != null && totalLeft <= 5 ? `<span class="tag">${h(t("onlyLeft", { n: totalLeft }))}</span>` : ""}
          </div>
          <div class="row">
            <span class="price">${priceHtml(cheapest)}${vs.length > 1 ? `<span class="from">${h(t("from"))}</span>` : ""}</span>
            <span class="add">+</span>
          </div>
        </div>
      </button>`;
  }).join("");
  grid.querySelectorAll(".card").forEach((el) =>
    el.addEventListener("click", () => openProduct(el.dataset.id)));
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
  const sheet = openSheet(`
    ${safeImg(p.image_url) ? `<img class="detail-img" src="${h(safeImg(p.image_url))}" alt="">` : ""}
    <div class="sheet-head"><h2>${h(pick(p, "name"))}</h2><button class="close-x" aria-label="${h(t("close"))}">×</button></div>
    ${desc ? `<p class="detail-desc">${h(desc)}</p>` : ""}
    <div class="variants ${vs.length === 1 && !vs[0].name ? "hidden" : ""}">
      ${vs.map((v) => `
        <button class="variant" data-v="${h(v.id)}">
          <div class="vn">${h(vName(v) || t("standard"))}</div>
          <div class="vp price">${priceHtml(v)}</div>
        </button>`).join("")}
    </div>
    <div class="buy-row">
      <div>
        <div class="stepper"><button data-d="-1" aria-label="${h(t("minus"))}">−</button><span id="q">1</span><button data-d="1" aria-label="${h(t("plus"))}">+</button></div>
        <div class="hint" id="left"></div>
      </div>
      <button class="btn" id="addBtn"></button>
    </div>`);
  sheet.querySelector(".close-x").onclick = closeSheet;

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
      ? (m === 0 ? t("allInCart") : t("left", { n: sel.stock }))
      : "";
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
}

function remainingFor(d) {
  return d.capacity == null ? Infinity : Math.max(d.capacity - d.booked, 0);
}

let chosenDate = null;

function openCheckout() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(CONTACT_KEY)) || {}; } catch {}
  const sheet = openSheet(`
    <div class="sheet-head"><h2>${h(t("confirmOrder"))}</h2><button class="close-x" aria-label="${h(t("close"))}">×</button></div>
    <div id="lines"></div>
    <div class="section-title">${h(t("pickupDate"))}</div>
    <div class="dates" id="dates"></div>
    <div class="section-title">${h(t("contactInfo"))}</div>
    <label class="field"><span>${h(t("yourName"))}</span><input id="fName" maxlength="50" autocomplete="name" value="${h(saved.name || "")}"></label>
    <label class="field"><span>${h(t("contact"))}</span><input id="fContact" maxlength="100" value="${h(saved.contact || "")}"></label>
    <label class="field"><span>${h(t("note"))}</span><textarea id="fNote" maxlength="500" placeholder="${h(t("notePh"))}"></textarea></label>
    <div id="err" class="err hidden"></div>
    <div class="total-row"><span>${h(t("total"))}</span><span class="price" id="sum"></span></div>
    <button class="btn block" id="submitBtn">${h(t("submit"))}</button>
    <p class="hint" style="text-align:center;margin-top:10px">${h(t("payHint"))}</p>`);
  sheet.querySelector(".close-x").onclick = closeSheet;

  const render = () => {
    const { count, total } = cartTotals();
    if (!count) { closeSheet(); renderCartBar(); return; }
    sheet.querySelector("#lines").innerHTML = cart.map((c) => {
      const { p, v } = findVariant(c.variantId);
      const max = v.stock == null ? 99 : v.stock;
      return `
        <div class="cart-line">
          ${safeImg(p.image_url) ? `<img src="${h(safeImg(p.image_url))}" alt="">` : `<img alt="">`}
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
      dates.innerHTML = pickupDates.map((d) => {
        const rem = remainingFor(d);
        const ok = rem >= count;
        const label = pick(d, "label");
        const status = d.capacity == null ? "" :
          rem === 0 ? `<span class="tag grey">${h(t("full"))}</span>` :
          !ok ? `<span class="tag grey">${h(t("remainOnly", { n: rem }))}</span>` :
          rem <= 5 ? `<span class="tag">${h(t("remain", { n: rem }))}</span>` : `<span class="tag ok">${h(t("available"))}</span>`;
        return `<button class="date-opt ${chosenDate === d.id ? "on" : ""}" data-date="${h(d.id)}" ${ok ? "" : "disabled"}>
          <span><b>${h(formatDateL(d.date))}</b>${label ? `<small>${h(label)}</small>` : ""}</span>${status}
        </button>`;
      }).join("");
      dates.querySelectorAll("[data-date]").forEach((b) => b.addEventListener("click", () => {
        chosenDate = b.dataset.date;
        render();
      }));
    }
    sheet.querySelector("#sum").textContent = money(total);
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
      const snapshot = cart.map((c) => ({ ...findVariant(c.variantId), qty: c.qty }));
      cart = [];
      saveCart();
      renderCartBar();
      showDone(res, snapshot, name);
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

function showDone(res, lines, name) {
  const payInfo = pick(settings, "payment_info");
  const label = getLang() === "en" && res.pickup_label_en ? res.pickup_label_en : (res.pickup_label || "");
  const sheet = openSheet(`
    <div class="done">
      <div class="big">🧁</div>
      <h2>${h(t("submitted"))}</h2>
      <div class="hint">${h(t("screenshot"))}</div>
    </div>
    <div class="receipt">
      <div class="r"><span>${h(t("orderNo"))}</span><b>#${h(res.order_no)}</b></div>
      <div class="r"><span>${h(t("name"))}</span><span>${h(name)}</span></div>
      <div class="r"><span>${h(t("pickup"))}</span><span>${h(formatDateL(res.pickup_date))} ${h(label)}</span></div>
      ${lines.map((l) => `<div class="r"><span>${h(pick(l.p, "name"))}${vName(l.v) ? " · " + h(vName(l.v)) : ""} ×${l.qty}</span><span>${money(unitPrice(l.v) * l.qty)}</span></div>`).join("")}
      <div class="r" style="border-top:1px solid var(--line);margin-top:6px;padding-top:8px"><span>${h(t("total"))}</span><b class="price">${money(res.total)}</b></div>
    </div>
    ${payInfo ? `<div class="pay"><b>${h(t("payment"))}</b>${h(payInfo)}</div>` : ""}
    <button class="btn block secondary" style="margin-top:16px" id="okBtn">${h(t("ok"))}</button>`);
  sheet.querySelector("#okBtn").onclick = closeSheet;
}

// ---------- 启动 ----------
let loaded = false;
function renderAll() {
  renderStatic();
  if (!loaded) return;
  renderHeader();
  renderGrid();
  renderCartBar();
}

async function load(quiet) {
  try {
    const [s, shop] = await Promise.all([api.getSettings(), api.getShop()]);
    settings = s || {};
    products = shop.products || [];
    pickupDates = shop.pickupDates || [];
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
  await load();
})();
