import { getApi, IS_DEMO, money, formatDate, escapeHtml as h, safeImg } from "./api.js";

const CART_KEY = "bakery-cart-v1";
const CONTACT_KEY = "bakery-contact-v1";
const $ = (s) => document.querySelector(s);

let api, settings = {}, products = [], pickupDates = [];
let cart = [];
try { cart = JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { cart = []; }

const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch {} };
const available = (v) => v.stock == null || v.stock > 0;
const unitPrice = (v) => Number(v.sale_price ?? v.price);

function findVariant(id) {
  for (const p of products) {
    const v = (p.variants || []).find((x) => x.id === id);
    if (v) return { p, v };
  }
  return null;
}

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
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

// ---------- 菜单 ----------
function renderHeader() {
  $("#shopName").textContent = settings.shop_name || "烘焙小店";
  $("#shopIntro").textContent = settings.intro || "";
  const n = $("#notice");
  n.textContent = settings.notice || "";
  n.classList.toggle("hidden", !settings.notice);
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
          <h3>${h(p.name)}</h3>
          <div>
            ${anySale ? `<span class="tag red">活动价</span> ` : ""}
            ${totalLeft != null && totalLeft <= 5 ? `<span class="tag">仅剩 ${totalLeft} 份</span>` : ""}
          </div>
          <div class="row">
            <span class="price">${priceHtml(cheapest)}${vs.length > 1 ? `<span class="from"> 起</span>` : ""}</span>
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
  const sheet = openSheet(`
    ${safeImg(p.image_url) ? `<img class="detail-img" src="${h(safeImg(p.image_url))}" alt="">` : ""}
    <div class="sheet-head"><h2>${h(p.name)}</h2><button class="close-x" aria-label="关闭">×</button></div>
    ${p.description ? `<p class="detail-desc">${h(p.description)}</p>` : ""}
    <div class="variants ${vs.length === 1 && !vs[0].name ? "hidden" : ""}">
      ${vs.map((v) => `
        <button class="variant" data-v="${h(v.id)}">
          <div class="vn">${h(v.name || "标准")}</div>
          <div class="vp price">${priceHtml(v)}</div>
        </button>`).join("")}
    </div>
    <div class="buy-row">
      <div>
        <div class="stepper"><button data-d="-1" aria-label="减少">−</button><span id="q">1</span><button data-d="1" aria-label="增加">+</button></div>
        <div class="hint" id="left"></div>
      </div>
      <button class="btn" id="addBtn">加入购物车</button>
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
    const left = sheet.querySelector("#left");
    left.textContent = sel.stock != null
      ? (m === 0 ? "购物车里已经是全部库存了" : `还剩 ${sel.stock} 份`)
      : "";
    const btn = sheet.querySelector("#addBtn");
    btn.disabled = m === 0;
    btn.textContent = `加入购物车 · ${money(unitPrice(sel) * Math.max(qty, 1))}`;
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
    toast("已加入购物车");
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
    <div class="sheet-head"><h2>确认订单</h2><button class="close-x" aria-label="关闭">×</button></div>
    <div id="lines"></div>
    <div class="section-title">取货日期</div>
    <div class="dates" id="dates"></div>
    <div class="section-title">联系方式</div>
    <label class="field"><span>怎么称呼你</span><input id="fName" maxlength="50" autocomplete="name" value="${h(saved.name || "")}"></label>
    <label class="field"><span>微信号或手机号</span><input id="fContact" maxlength="100" value="${h(saved.contact || "")}"></label>
    <label class="field"><span>备注（选填）</span><textarea id="fNote" maxlength="500" placeholder="比如：生日蛋糕写字、过敏信息"></textarea></label>
    <div id="err" class="err hidden"></div>
    <div class="total-row"><span>合计</span><span class="price" id="sum"></span></div>
    <button class="btn block" id="submitBtn">提交订单</button>
    <p class="hint" style="text-align:center;margin-top:10px">提交后会显示付款方式，付款后订单才算确认。</p>`);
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
          <div class="info"><b>${h(p.name)}</b><small>${h(v.name || "")} ${money(unitPrice(v))}</small></div>
          <div class="stepper"><button data-c="${h(c.variantId)}" data-d="-1" aria-label="减少">−</button><span>${c.qty}</span><button data-c="${h(c.variantId)}" data-d="1" ${c.qty >= max ? "disabled" : ""} aria-label="增加">+</button></div>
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
      dates.innerHTML = `<div class="hint">暂时没有可选的取货日期，请稍后再来看看。</div>`;
    } else {
      dates.innerHTML = pickupDates.map((d) => {
        const rem = remainingFor(d);
        const ok = rem >= count;
        const status = d.capacity == null ? "" :
          rem === 0 ? `<span class="tag grey">已约满</span>` :
          !ok ? `<span class="tag grey">只剩 ${rem} 份</span>` :
          rem <= 5 ? `<span class="tag">剩 ${rem} 份</span>` : `<span class="tag ok">可预约</span>`;
        return `<button class="date-opt ${chosenDate === d.id ? "on" : ""}" data-date="${h(d.id)}" ${ok ? "" : "disabled"}>
          <span><b>${h(formatDate(d.date))}</b>${d.label ? `<small>${h(d.label)}</small>` : ""}</span>${status}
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
    if (!chosenDate) return show("请选择取货日期");
    if (!name) return show("请填写称呼");
    if (!contact) return show("请填写微信号或手机号，方便我联系你");
    const btn = sheet.querySelector("#submitBtn");
    btn.disabled = true;
    btn.textContent = "提交中…";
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
      btn.disabled = false;
      btn.textContent = "提交订单";
      await load(true); // 拿最新库存和名额，更新购物车和日期
      if ($("#sheet")) render();
      show(cleanError(e.message));
    }
  };
}

function cleanError(m) {
  return String(m || "提交失败，请稍后再试").replace(/^.*?ERROR:\s*/, "");
}

function showDone(res, lines, name) {
  const sheet = openSheet(`
    <div class="done">
      <div class="big">🧁</div>
      <h2>订单已提交</h2>
      <div class="hint">建议截图保存这个页面</div>
    </div>
    <div class="receipt">
      <div class="r"><span>订单号</span><b>#${h(res.order_no)}</b></div>
      <div class="r"><span>称呼</span><span>${h(name)}</span></div>
      <div class="r"><span>取货</span><span>${h(formatDate(res.pickup_date))} ${h(res.pickup_label || "")}</span></div>
      ${lines.map((l) => `<div class="r"><span>${h(l.p.name)}${l.v.name ? " · " + h(l.v.name) : ""} ×${l.qty}</span><span>${money(unitPrice(l.v) * l.qty)}</span></div>`).join("")}
      <div class="r" style="border-top:1px solid var(--line);margin-top:6px;padding-top:8px"><span>合计</span><b class="price">${money(res.total)}</b></div>
    </div>
    ${settings.payment_info ? `<div class="pay"><b>付款方式</b>${h(settings.payment_info)}</div>` : ""}
    <button class="btn block secondary" style="margin-top:16px" id="okBtn">好的</button>`);
  sheet.querySelector("#okBtn").onclick = closeSheet;
}

// ---------- 启动 ----------
async function load(quiet) {
  try {
    const [s, shop] = await Promise.all([api.getSettings(), api.getShop()]);
    settings = s || {};
    products = shop.products || [];
    pickupDates = shop.pickupDates || [];
    renderHeader();
    renderGrid();
    if (reconcileCart() && quiet) toast("有商品库存变了，购物车已更新");
    renderCartBar();
  } catch (e) {
    if (!quiet) $("#grid").innerHTML = `<div class="loading">菜单加载失败，请下拉刷新重试</div>`;
    console.error(e);
  }
}

(async () => {
  api = await getApi();
  if (IS_DEMO) $("#demoBar").classList.remove("hidden");
  $("#checkoutBtn").onclick = openCheckout;
  await load();
})();
