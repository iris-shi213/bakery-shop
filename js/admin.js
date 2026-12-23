import { getApi, IS_DEMO, money, formatDate, todayLA, escapeHtml as h, safeImg, focusStyle, clampPct, deadlineDate, productImages, bannerImage } from "./api.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
let api;
let tab = "orders";
const STATUS = {
  pending: { t: "待付款", cls: "" },
  paid: { t: "已付款", cls: "ok" },
  done: { t: "已完成", cls: "grey" },
  cancelled: { t: "已取消", cls: "red" },
};

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2400);
}
const errMsg = (e) => String(e?.message || e || "出错了").replace(/^.*?ERROR:\s*/, "");

function openSheet(inner) {
  closeSheet();
  const bd = document.createElement("div");
  bd.className = "sheet-backdrop";
  bd.id = "sheet";
  bd.innerHTML = `<div class="sheet" role="dialog">${inner}</div>`;
  document.body.appendChild(bd);
  const sheet = bd.firstElementChild;
  const x = $(".close-x", sheet);
  if (x) x.onclick = closeSheet;
  return sheet;
}
function closeSheet() { $("#sheet")?.remove(); }

// ---------- 登录 ----------
async function boot() {
  api = await getApi();
  if (IS_DEMO) {
    $("#demoBar").classList.remove("hidden");
    $("#loginHint").textContent = "演示模式：随便填邮箱和密码就能进。";
  }
  $("#loginBtn").onclick = doLogin;
  $("#password").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
  $("#logoutBtn").onclick = async () => { await api.signOut(); showLogin(); };
  $$(".tabs button").forEach((b) => b.addEventListener("click", () => {
    tab = b.dataset.tab;
    sortMode = false;
    $$(".tabs button").forEach((x) => x.classList.toggle("on", x === b));
    render();
  }));
  const s = await api.session();
  if (s && await api.isAdmin().catch(() => false)) showApp();
  else showLogin();
}

function showLogin() {
  $("#app").classList.add("hidden");
  $("#login").classList.remove("hidden");
}

async function doLogin() {
  const err = $("#loginErr");
  err.classList.add("hidden");
  const btn = $("#loginBtn");
  btn.disabled = true;
  try {
    await api.signIn($("#email").value.trim(), $("#password").value);
    if (!(await api.isAdmin())) {
      await api.signOut();
      throw new Error("这个账号不是管理员。请在 admins 表里加上这个邮箱。");
    }
    showApp();
  } catch (e) {
    const m = errMsg(e);
    err.textContent = /Invalid login/i.test(m) ? "邮箱或密码不对" : m;
    err.classList.remove("hidden");
  } finally {
    btn.disabled = false;
  }
}

async function showApp() {
  $("#login").classList.add("hidden");
  $("#app").classList.remove("hidden");
  try {
    const s = await api.getSettings();
    $("#topName").textContent = s.shop_name || "小店后台";
  } catch {}
  render();
}

function render() {
  const v = $("#view");
  v.innerHTML = `<div class="empty-state">加载中…</div>`;
  ({ orders: renderOrders, products: renderProducts, dates: renderDates, settings: renderSettings })[tab](v)
    .catch((e) => { v.innerHTML = `<div class="err">${h(errMsg(e))}</div>`; });
}

// ---------- 订单 ----------
let orderFilter = { date: "upcoming", status: "active" };

async function renderOrders(v) {
  const [orders, dates] = await Promise.all([api.listOrders(), api.listPickupDates()]);
  const today = todayLA();
  const dateOpts = [...new Set(orders.map((o) => o.pickup_date).filter(Boolean))].sort();

  const list = orders.filter((o) => {
    if (orderFilter.date === "upcoming" && !(o.pickup_date >= today)) return false;
    if (!["upcoming", "all"].includes(orderFilter.date) && o.pickup_date !== orderFilter.date) return false;
    if (orderFilter.status === "active" && o.status === "cancelled") return false;
    if (!["active", "all"].includes(orderFilter.status) && o.status !== orderFilter.status) return false;
    return true;
  });

  // 备货清单：当前筛选下、未取消的订单合计
  const prep = {};
  list.filter((o) => o.status !== "cancelled").forEach((o) => o.order_items.forEach((it) => {
    const k = it.product_name + (it.variant_name ? " · " + it.variant_name : "");
    prep[k] = (prep[k] || 0) + it.qty;
  }));
  const prepKeys = Object.keys(prep).sort();
  const revenue = list.filter((o) => o.status !== "cancelled").reduce((s, o) => s + Number(o.total), 0);
  const unpaid = list.filter((o) => o.status === "pending").length;

  v.innerHTML = `
    <div class="toolbar">
      <select id="fDate">
        <option value="upcoming">今天及以后取货</option>
        <option value="all">全部日期</option>
        ${dateOpts.map((d) => `<option value="${h(d)}">${h(formatDate(d))}</option>`).join("")}
      </select>
      <div class="chips">
        ${[["active", "未取消"], ["pending", "待付款"], ["paid", "已付款"], ["done", "已完成"], ["cancelled", "已取消"], ["all", "全部"]]
          .map(([k, t]) => `<button class="chip ${orderFilter.status === k ? "on" : ""}" data-s="${k}">${t}</button>`).join("")}
      </div>
    </div>
    ${list.length ? `
      <div class="panel">
        <h3>备货清单 <span class="hint">（${list.filter((o) => o.status !== "cancelled").length} 单 · ${money(revenue)}${unpaid ? ` · ${unpaid} 单待付款` : ""}）</span></h3>
        <div class="prep">${prepKeys.map((k) => `<span>${h(k)}</span><b>× ${prep[k]}</b>`).join("") || `<span class="hint">没有未取消的订单</span>`}</div>
      </div>` : ""}
    <div id="orders">
      ${list.map(orderCard).join("") || `<div class="empty-state">${orders.length ? "没有符合条件的订单" : "还没有订单。把店铺链接发到微信群试试吧。"}</div>`}
    </div>`;

  const fd = $("#fDate", v);
  fd.value = orderFilter.date;
  if (fd.value !== orderFilter.date) { orderFilter.date = "all"; fd.value = "all"; }
  fd.onchange = () => { orderFilter.date = fd.value; render(); };
  $$("[data-s]", v).forEach((b) => b.onclick = () => { orderFilter.status = b.dataset.s; render(); });
  $$("[data-act]", v).forEach((b) => b.onclick = async () => {
    const st = b.dataset.act;
    if (st === "cancelled" && !confirm("取消这个订单？库存和取货名额会自动退回。取消后不能恢复。")) return;
    b.disabled = true;
    try {
      await api.setOrderStatus(b.dataset.id, st);
      toast(`已标记为${STATUS[st].t}`);
      render();
    } catch (e) { toast(errMsg(e)); b.disabled = false; }
  });
  $$("[data-copy]", v).forEach((b) => b.onclick = () => {
    const o = orders.find((x) => x.id === b.dataset.copy);
    const text = [
      `订单 #${o.order_no}`,
      `取货：${formatDate(o.pickup_date)} ${o.pickup_label || ""}`.trim(),
      ...o.order_items.map((it) => `${it.product_name}${it.variant_name ? " " + it.variant_name : ""} ×${it.qty}`),
      `合计：${money(o.total)}`,
    ].join("\n");
    navigator.clipboard?.writeText(text).then(() => toast("已复制，可以直接发给客户"), () => toast("复制失败"));
  });
}

function orderCard(o) {
  const s = STATUS[o.status];
  const t = new Date(o.created_at);
  const created = `${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
  const btn = (st, label, cls = "secondary") =>
    `<button class="btn small ${cls}" data-act="${st}" data-id="${h(o.id)}">${label}</button>`;
  return `
    <div class="panel order ${o.status}">
      <div class="top">
        <div>
          <div class="who">#${h(o.order_no)} · ${h(o.customer_name)}</div>
          <div class="meta">${h(o.contact)}</div>
          <div class="meta">取货：${h(formatDate(o.pickup_date))} ${h(o.pickup_label || "")} · 下单 ${created}</div>
        </div>
        <span class="tag ${s.cls}">${s.t}</span>
      </div>
      <ul>${o.order_items.map((it) => `<li><span>${h(it.product_name)}${it.variant_name ? " · " + h(it.variant_name) : ""} × ${it.qty}</span><span>${money(it.unit_price * it.qty)}</span></li>`).join("")}</ul>
      ${o.cancelled_by === "customer" ? `<div class="note">客户自己取消了这个订单（库存和名额已退回）</div>` : ""}
      ${o.pickup_changed_at ? `<div class="note">客户改过取货日期</div>` : ""}
      ${o.note ? `<div class="note">备注：${h(o.note)}</div>` : ""}
      <div class="bottom">
        <b class="price">${money(o.total)}</b>
        <div class="actions">
          <button class="btn small ghost" data-copy="${h(o.id)}">复制</button>
          ${o.status === "pending" ? btn("paid", "已收款") : ""}
          ${o.status === "paid" ? btn("done", "已取货") : ""}
          ${o.status === "done" ? btn("paid", "改回已付款", "ghost") : ""}
          ${o.status !== "cancelled" ? btn("cancelled", "取消", "danger") : ""}
        </div>
      </div>
    </div>`;
}

// ---------- 产品 ----------
let sortMode = false;

async function renderProducts(v) {
  const products = await api.listProducts();
  const rowHtml = (p) => {
    const vs = (p.variants || []).sort((a, b) => a.sort - b.sort);
    const soldOut = vs.length && vs.every((x) => x.stock === 0);
    const cover = productImages(p)[0];
    return `
      <div class="panel prow ${sortMode ? "sorting" : ""}" data-id="${h(p.id)}">
        ${sortMode ? `<span class="handle" aria-label="拖动排序">⠿</span>` : ""}
        ${cover ? `<img src="${h(cover.url)}" alt="" style="${focusStyle(p)}">` : `<div class="noimg"></div>`}
        <div class="info">
          <b>${h(p.name)} ${p.featured ? `<span class="tag blue">主推</span>` : ""} ${soldOut ? `<span class="tag grey">已售罄</span>` : ""}</b>
          <small>${p.name_en ? h(p.name_en) : `<span style="color:#b23b2c">还没填英文名</span>`}</small>
          ${vs.map((x) => `<small>${h(x.name || "标准")}：${x.sale_price != null ? `${money(x.sale_price)}（原价 ${money(x.price)}）` : money(x.price)} · ${x.stock == null ? "不限量" : `库存 ${x.stock}`}</small>`).join("")}
        </div>
        ${sortMode ? `
          <div class="move-btns">
            <button class="btn small ghost" data-up aria-label="上移">↑</button>
            <button class="btn small ghost" data-down aria-label="下移">↓</button>
          </div>` : `
          <label class="switch" title="上架/下架"><input type="checkbox" data-toggle="${h(p.id)}" ${p.active ? "checked" : ""}><span></span></label>
          <button class="btn small ghost" data-edit="${h(p.id)}">编辑</button>`}
      </div>`;
  };
  v.innerHTML = `
    <div class="toolbar">
      ${sortMode
        ? `<span class="hint">按住左边 ⠿ 拖动，或用 ↑ ↓ 调整顺序。顾客看到的菜单就是这个顺序。</span><span class="spacer"></span>
           <button class="btn small ghost" id="sortCancel">取消</button><button class="btn small" id="sortDone">完成</button>`
        : `<span class="hint">关掉开关 = 下架；库存全部为 0 时顾客端会自动隐藏。</span><span class="spacer"></span>
           ${products.length > 1 ? `<button class="btn small ghost" id="sortStart">调整顺序</button>` : ""}
           <button class="btn small" id="newP">+ 新增产品</button>`}
    </div>
    <div id="plist">${products.map(rowHtml).join("") || `<div class="empty-state">还没有产品，点右上角新增一个。</div>`}</div>`;

  if (sortMode) {
    const list = $("#plist", v);
    const refreshBtns = () => {
      const rows = $$(".prow", list);
      rows.forEach((r, i) => {
        $("[data-up]", r).disabled = i === 0;
        $("[data-down]", r).disabled = i === rows.length - 1;
      });
    };
    refreshBtns();
    list.addEventListener("click", (e) => {
      const row = e.target.closest(".prow");
      if (!row) return;
      if (e.target.closest("[data-up]") && row.previousElementSibling) list.insertBefore(row, row.previousElementSibling);
      if (e.target.closest("[data-down]") && row.nextElementSibling) list.insertBefore(row.nextElementSibling, row);
      refreshBtns();
    });
    // 拖动：按住把手上下移动，经过其他行的中线就交换位置
    $$(".handle", list).forEach((hd) => {
      hd.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const row = hd.closest(".prow");
        row.classList.add("dragging");
        // 监听 window：拖动时这一行会在 DOM 里移动，挂在把手上的监听会丢
        const onMove = (ev) => {
          const rows = $$(".prow", list).filter((r) => r !== row);
          const after = rows.find((r) => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
          if (after) { if (row.nextElementSibling !== after) list.insertBefore(row, after); }
          else if (list.lastElementChild !== row) list.appendChild(row);
        };
        const onUp = () => {
          row.classList.remove("dragging");
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
          refreshBtns();
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      });
    });
    $("#sortCancel", v).onclick = () => { sortMode = false; render(); };
    $("#sortDone", v).onclick = async (e) => {
      e.target.disabled = true;
      try {
        await api.reorderProducts($$(".prow", list).map((r) => r.dataset.id));
        sortMode = false;
        toast("顺序已保存");
        render();
      } catch (er) { e.target.disabled = false; toast(errMsg(er)); }
    };
    return;
  }

  const ss = $("#sortStart", v);
  if (ss) ss.onclick = () => { sortMode = true; render(); };
  // 新产品排在最后
  const nextSort = products.reduce((m, p) => Math.max(m, Number(p.sort) || 0), -1) + 1;
  $("#newP", v).onclick = () => editProduct(null, nextSort);
  $$("[data-edit]", v).forEach((b) => b.onclick = () => editProduct(products.find((p) => p.id === b.dataset.edit)));
  $$("[data-toggle]", v).forEach((c) => c.onchange = async () => {
    try {
      await api.setProductActive(c.dataset.toggle, c.checked);
      toast(c.checked ? "已上架" : "已下架");
    } catch (e) { toast(errMsg(e)); c.checked = !c.checked; }
  });
}

function editProduct(p, nextSort = 0) {
  const draft = p ? JSON.parse(JSON.stringify(p)) : {
    name: "", name_en: "", description: "", description_en: "", image_url: "", image_focus_x: 50, image_focus_y: 50, active: true, sort: nextSort,
    variants: [{ name: "", name_en: "", price: "", sale_price: "", stock: "" }],
  };
  draft.variants = (draft.variants || []).sort((a, b) => a.sort - b.sort);
  if (!draft.variants.length) draft.variants.push({ name: "", name_en: "", price: "", sale_price: "", stock: "" });

  const sheet = openSheet(`
    <div class="sheet-head"><h2>${p ? "编辑产品" : "新增产品"}</h2><button class="close-x" aria-label="关闭">×</button></div>
    <div id="imgBox"></div>
    <label class="field"><span>产品名称</span><input id="pName" maxlength="60" value="${h(draft.name)}"></label>
    <label class="field"><span>英文名称（English name）</span><input id="pNameEn" maxlength="80" placeholder="留空则英文页面显示中文名" value="${h(draft.name_en || "")}"></label>
    <label class="field"><span>介绍（选填）</span><textarea id="pDesc" maxlength="500">${h(draft.description)}</textarea></label>
    <label class="field"><span>英文介绍（选填）</span><textarea id="pDescEn" maxlength="800">${h(draft.description_en || "")}</textarea></label>
    <label class="field"><span>食用和存放说明（选填）</span><textarea id="pCare" maxlength="600" placeholder="例如：常温保存 2 天；吃不完切片冷冻；吃前烤 3 分钟">${h(draft.care || "")}</textarea>
      <div class="hint">客户下单后会弹出这段说明，并能保存成图片。每一行会单独成一行显示。</div></label>
    <label class="field"><span>English care instructions (optional)</span><textarea id="pCareEn" maxlength="900">${h(draft.care_en || "")}</textarea></label>
    <div class="section-title" style="font-weight:700;margin:6px 0 8px">规格与价格</div>
    <div id="vrows"></div>
    <button class="btn small secondary" id="addV">+ 加一个规格</button>
    <p class="hint">只有一种规格时，规格名可以留空。活动价留空 = 不打折。库存留空 = 不限量，填 0 = 售罄。英文规格名留空则显示中文。有多个规格时，可以给每个规格选一张照片。</p>
    <label class="check"><input type="checkbox" id="pActive" ${draft.active ? "checked" : ""}> 上架（顾客能看到）</label>
    <label class="check"><input type="checkbox" id="pFeatured" ${draft.featured ? "checked" : ""}> 主推：放进店铺首页顶部的轮播大图</label>
    <div id="bannerBox" class="banner-edit ${draft.featured ? "" : "hidden"}"></div>
    <div id="pErr" class="err hidden"></div>
    <div class="row-btns">
      ${p ? `<button class="btn danger" id="delP">删除</button>` : ""}
      <button class="btn" id="saveP">保存</button>
    </div>`);

  // ---- 照片：多张上传、排序、设封面，每张单独设焦点 ----
  const MAX_PHOTOS = 8;
  draft.images = productImages(draft);
  let selIdx = 0;
  let uploading = "";
  const imgBox = $("#imgBox", sheet);
  let afterImgChange = () => {}; // 照片变了，规格的选图也要跟着刷新（下面设置）
  const fileInput = `<input type="file" accept="image/*" multiple class="img-input" hidden>`;
  const renderImg = () => {
    const ims = draft.images;
    if (selIdx >= ims.length) selIdx = Math.max(ims.length - 1, 0);
    if (!ims.length) {
      imgBox.innerHTML = `<label class="img-drop"><span>${uploading ? h(uploading) : `点这里上传照片（可以一次选多张，最多 ${MAX_PHOTOS} 张）<br><small>手机拍的也可以，会自动压缩。第一张是封面。去掉背景的透明 PNG 抠图在菜单上效果最好</small>`}</span>${uploading ? "" : fileInput}</label>`;
    } else {
      const cur = ims[selIdx];
      const src = h(cur.url);
      imgBox.innerHTML = `
        <div class="thumbs">
          ${ims.map((im, i) => `<button type="button" class="th ${i === selIdx ? "on" : ""}" data-i="${i}" aria-label="第 ${i + 1} 张">
            <img src="${h(im.url)}" alt="" style="${focusStyle(im)}">${i === 0 ? `<span class="cover-tag">封面</span>` : ""}</button>`).join("")}
          ${ims.length < MAX_PHOTOS ? `<label class="th add" aria-label="添加照片">${uploading ? `<small>${h(uploading)}</small>` : `<span>+</span><small>添加</small>${fileInput}`}</label>` : ""}
        </div>
        <div class="focus-stage"><div class="focus-inner">
          <img src="${src}" alt="" draggable="false">
          <span class="focus-dot"></span>
        </div></div>
        <p class="hint" style="text-align:center;margin:6px 0 10px">第 ${selIdx + 1} / ${ims.length} 张：点照片上面包的位置（可以拖动），下面是顾客看到的裁切效果</p>
        <div class="focus-previews">
          <div><span>${selIdx === 0 ? "菜单卡片" : "菜单卡片（只用封面）"}</span><div class="pv pv-card"><img src="${src}" alt=""></div></div>
          <div><span>商品详情</span><div class="pv pv-detail"><img src="${src}" alt=""></div></div>
        </div>
        <div class="focus-actions">
          ${selIdx > 0 ? `<button type="button" class="btn small secondary" data-act="cover">设为封面</button>` : ""}
          <button type="button" class="btn small ghost" data-act="left" ${selIdx === 0 ? "disabled" : ""}>← 前移</button>
          <button type="button" class="btn small ghost" data-act="right" ${selIdx === ims.length - 1 ? "disabled" : ""}>后移 →</button>
          <button type="button" class="btn small ghost" data-act="center">居中</button>
          <button type="button" class="btn small danger" data-act="del">删除这张</button>
        </div>`;
      applyFocus();
      const inner = $(".focus-inner", imgBox);
      const setFrom = (e) => {
        const r = $("img", inner).getBoundingClientRect();
        cur.x = clampPct(((e.clientX - r.left) / r.width) * 100);
        cur.y = clampPct(((e.clientY - r.top) / r.height) * 100);
        applyFocus();
      };
      let dragging = false;
      inner.addEventListener("pointerdown", (e) => { dragging = true; inner.setPointerCapture(e.pointerId); setFrom(e); });
      inner.addEventListener("pointermove", (e) => { if (dragging) setFrom(e); });
      inner.addEventListener("pointerup", () => { dragging = false; });
      inner.addEventListener("pointercancel", () => { dragging = false; });
      $$(".th[data-i]", imgBox).forEach((b) => b.onclick = () => { selIdx = Number(b.dataset.i); renderImg(); });
      const move = (from, to) => {
        const [im] = ims.splice(from, 1);
        ims.splice(to, 0, im);
        selIdx = to;
        renderImg();
      };
      $$("[data-act]", imgBox).forEach((b) => b.onclick = () => {
        const act = b.dataset.act;
        if (act === "cover") move(selIdx, 0);
        else if (act === "left") move(selIdx, selIdx - 1);
        else if (act === "right") move(selIdx, selIdx + 1);
        else if (act === "center") { cur.x = 50; cur.y = 50; applyFocus(); }
        else if (act === "del") { ims.splice(selIdx, 1); renderImg(); }
      });
    }
    const input = $(".img-input", imgBox);
    if (input) input.onchange = onFiles;
    afterImgChange();
  };
  const applyFocus = () => {
    const cur = draft.images[selIdx];
    const dot = $(".focus-dot", imgBox);
    if (!dot || !cur) return;
    dot.style.left = cur.x + "%";
    dot.style.top = cur.y + "%";
    $$(".pv img", imgBox).forEach((im) => { im.style.objectPosition = `${cur.x}% ${cur.y}%`; });
    const th = $(`.th[data-i="${selIdx}"] img`, imgBox);
    if (th) th.style.objectPosition = `${cur.x}% ${cur.y}%`;
  };
  const onFiles = async (e) => {
    const files = [...e.target.files].slice(0, MAX_PHOTOS - draft.images.length);
    if (!files.length) return;
    let firstNew = draft.images.length;
    for (const [i, f] of files.entries()) {
      uploading = `上传中 ${i + 1}/${files.length}…`;
      renderImg();
      try {
        draft.images.push({ url: await api.uploadImage(f), x: 50, y: 50 });
      } catch (er) { toast("上传失败：" + errMsg(er)); }
    }
    uploading = "";
    selIdx = Math.min(firstNew, draft.images.length - 1);
    renderImg();
  };
  renderImg();

  // ---- 主推轮播图：单独上传一张，文字用产品名和介绍 ----
  draft.banner_image = bannerImage(draft);
  let bannerUploading = false;
  const bBox = $("#bannerBox", sheet);
  $("#pFeatured", sheet).onchange = (e) => bBox.classList.toggle("hidden", !e.target.checked);
  const renderBannerEdit = () => {
    const b = draft.banner_image;
    const picker = `<input type="file" accept="image/*" class="banner-input" hidden>`;
    const head = `<b>轮播大图</b><p class="hint" style="margin:2px 0 10px">文字会用上面的产品名和介绍，图片在文字右边（手机上在文字上面）。最好用去掉背景的透明 PNG 抠图，会整块显示在米色椭圆上；普通照片会裁成圆角的 4:3 大图。建议同时主推 2 个，有货才会显示。</p>`;
    if (!b) {
      bBox.innerHTML = `${head}<label class="img-drop"><span>${bannerUploading ? "上传中…" : `点这里上传轮播图<br><small>不传的话先用产品封面</small>`}</span>${bannerUploading ? "" : picker}</label>`;
    } else {
      const src = h(b.url);
      bBox.innerHTML = `${head}
        <div class="focus-stage"><div class="focus-inner"><img src="${src}" alt="" draggable="false"><span class="focus-dot"></span></div></div>
        <p class="hint" style="text-align:center;margin:6px 0 10px">普通照片：点照片上面包的位置（可以拖动），裁切时会尽量保留这里。透明抠图会整张显示，不用设位置</p>
        <div class="focus-actions">
          <label class="btn small secondary">${bannerUploading ? "上传中…" : "换一张"}${bannerUploading ? "" : picker}</label>
          <button type="button" class="btn small ghost" data-b="center">居中</button>
          <button type="button" class="btn small danger" data-b="del">删除轮播图</button>
        </div>`;
      const inner = $(".focus-inner", bBox);
      const apply = () => {
        const dot = $(".focus-dot", bBox);
        dot.style.left = b.x + "%";
        dot.style.top = b.y + "%";
      };
      const setFrom = (e) => {
        const r = $("img", inner).getBoundingClientRect();
        b.x = clampPct(((e.clientX - r.left) / r.width) * 100);
        b.y = clampPct(((e.clientY - r.top) / r.height) * 100);
        apply();
      };
      let dragging = false;
      inner.addEventListener("pointerdown", (e) => { dragging = true; inner.setPointerCapture(e.pointerId); setFrom(e); });
      inner.addEventListener("pointermove", (e) => { if (dragging) setFrom(e); });
      inner.addEventListener("pointerup", () => { dragging = false; });
      inner.addEventListener("pointercancel", () => { dragging = false; });
      $("[data-b=center]", bBox).onclick = () => { b.x = 50; b.y = 50; apply(); };
      $("[data-b=del]", bBox).onclick = () => { draft.banner_image = null; renderBannerEdit(); };
      apply();
    }
    const input = $(".banner-input", bBox);
    if (input) input.onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      bannerUploading = true;
      renderBannerEdit();
      try {
        draft.banner_image = { url: await api.uploadImage(f), x: 50, y: 50 };
      } catch (er) { toast("上传失败：" + errMsg(er)); }
      bannerUploading = false;
      renderBannerEdit();
    };
  };
  renderBannerEdit();

  const vrows = $("#vrows", sheet);
  const syncFromInputs = () => {
    $$(".vcard", vrows).forEach((row, i) => {
      const [n, ne, pr, sp, st] = $$("input", row).map((x) => x.value.trim());
      Object.assign(draft.variants[i], { name: n, name_en: ne, price: pr, sale_price: sp, stock: st });
    });
  };
  // 每个规格选一张照片（从上面的产品照片里选），顾客选这个规格时就看到这张
  const vImgPicker = (x, i) => {
    if (draft.variants.length < 2) return "";
    const ims = draft.images;
    if (ims.length < 2) return `<p class="hint vimg-hint">想让每个规格显示不同的图？先在上面多传几张照片，这里就能选。</p>`;
    const cur = Math.max(ims.findIndex((im) => im.url === x.image_url), 0);
    return `<div class="vimg"><span>这个规格的图片</span><div class="vthumbs">
      ${ims.map((im, u) => `<button type="button" class="th vth ${u === cur ? "on" : ""}" data-vi="${i}" data-u="${u}" aria-label="用第 ${u + 1} 张" aria-pressed="${u === cur}"><img src="${h(im.url)}" alt="" style="${focusStyle(im)}">${u === 0 ? `<span class="cover-tag">封面</span>` : ""}</button>`).join("")}
    </div></div>`;
  };
  const renderV = () => {
    vrows.innerHTML = draft.variants.map((x, i) => `
      <div class="vcard">
        <div class="vline two">
          <label><span>规格名</span><input placeholder="如 6寸" maxlength="30" value="${h(x.name ?? "")}"></label>
          <label><span>英文规格名</span><input placeholder='如 6"' maxlength="40" value="${h(x.name_en ?? "")}"></label>
        </div>
        <div class="vline three">
          <label><span>价格</span><input type="number" inputmode="decimal" step="0.01" min="0" placeholder="0" value="${h(x.price ?? "")}"></label>
          <label><span>活动价</span><input type="number" inputmode="decimal" step="0.01" min="0" placeholder="—" value="${h(x.sale_price ?? "")}"></label>
          <label><span>库存</span><input type="number" inputmode="numeric" step="1" min="0" placeholder="不限" value="${h(x.stock ?? "")}"></label>
          <button class="rm" data-rm="${i}" ${draft.variants.length === 1 ? "disabled" : ""} aria-label="删除规格">×</button>
        </div>
        ${vImgPicker(x, i)}
      </div>`).join("");
    $$("[data-vi]", vrows).forEach((b) => b.onclick = () => {
      syncFromInputs();
      draft.variants[Number(b.dataset.vi)].image_url = draft.images[Number(b.dataset.u)].url;
      renderV();
    });
    $$("[data-rm]", vrows).forEach((b) => b.onclick = () => {
      syncFromInputs();
      draft.variants.splice(Number(b.dataset.rm), 1);
      renderV();
    });
  };
  renderV();
  afterImgChange = () => { syncFromInputs(); renderV(); };
  $("#addV", sheet).onclick = () => {
    syncFromInputs();
    draft.variants.push({ name: "", name_en: "", price: "", sale_price: "", stock: "" });
    renderV();
  };

  $("#saveP", sheet).onclick = async () => {
    syncFromInputs();
    const err = $("#pErr", sheet);
    const fail = (m) => { err.textContent = m; err.classList.remove("hidden"); };
    err.classList.add("hidden");
    draft.name = $("#pName", sheet).value.trim();
    draft.description = $("#pDesc", sheet).value.trim();
    draft.name_en = $("#pNameEn", sheet).value.trim();
    draft.description_en = $("#pDescEn", sheet).value.trim();
    draft.care = $("#pCare", sheet).value.trim();
    draft.care_en = $("#pCareEn", sheet).value.trim();
    draft.active = $("#pActive", sheet).checked;
    draft.featured = $("#pFeatured", sheet).checked;
    if (!draft.name) return fail("请填写产品名称");
    for (const x of draft.variants) {
      if (x.price === "" || isNaN(Number(x.price)) || Number(x.price) < 0) return fail("每个规格都要填价格");
      if (x.sale_price !== "" && (isNaN(Number(x.sale_price)) || Number(x.sale_price) < 0)) return fail("活动价格式不对");
      if (x.sale_price !== "" && Number(x.sale_price) >= Number(x.price)) return fail("活动价要比原价低，不打折就留空");
      if (x.stock !== "" && (!Number.isInteger(Number(x.stock)) || Number(x.stock) < 0)) return fail("库存要填 0 或正整数，不限量就留空");
    }
    if (draft.variants.length > 1 && draft.variants.some((x) => !x.name)) return fail("有多个规格时，每个都要起个名字");
    const btn = $("#saveP", sheet);
    btn.disabled = true;
    try {
      await api.saveProduct(draft);
      closeSheet();
      toast("已保存");
      render();
    } catch (e) { fail(errMsg(e)); btn.disabled = false; }
  };
  const del = $("#delP", sheet);
  if (del) del.onclick = async () => {
    if (!confirm(`删除「${p.name}」？已有订单不受影响。只是暂时不卖的话，用下架开关就好。`)) return;
    try {
      await api.deleteProduct(p.id);
      closeSheet();
      toast("已删除");
      render();
    } catch (e) { toast(errMsg(e)); }
  };
}

// ---------- 取货日期 ----------
async function renderDates(v) {
  const dates = await api.listPickupDates();
  const today = todayLA();
  v.innerHTML = `
    <div class="panel">
      <h3>新增取货日期</h3>
      <div class="date-form">
        <label class="field"><span>日期</span><input type="date" id="dDate" min="${today}"></label>
        <label class="field"><span>时间段（选填）</span><input id="dLabel" maxlength="40" placeholder="如 下午 2–5 点"></label>
        <label class="field"><span>英文时间段（选填）</span><input id="dLabelEn" maxlength="40" placeholder="e.g. 2–5 PM"></label>
        <label class="field"><span>当天限量（件）</span><input id="dCap" type="number" inputmode="numeric" min="0" placeholder="不限"></label>
        <button class="btn" id="addD">添加</button>
      </div>
      <p class="hint">限量按“件数”算，所有产品加起来。比如填 20，这天最多接 20 件。</p>
    </div>
    ${dates.map((d) => {
      const past = d.date < today;
      const pct = d.capacity ? Math.min(100, Math.round((d.booked / d.capacity) * 100)) : null;
      return `
        <div class="panel prow" style="${past ? "opacity:.5" : ""}">
          <div class="info">
            <b>${h(formatDate(d.date))} ${d.label ? `<span class="hint">${h(d.label)}</span>` : ""} ${past ? `<span class="tag grey">已过</span>` : ""}</b>
            <small>已约 ${d.booked} 件 · ${d.capacity == null ? "不限量" : `上限 ${d.capacity} 件（${pct}%）`}</small>
            <small>截单：${h(formatDate(deadlineDate(d.date)))} 下午2:00</small>
          </div>
          <label class="switch" title="开放/关闭预约"><input type="checkbox" data-dt="${h(d.id)}" ${d.active ? "checked" : ""}><span></span></label>
          <button class="btn small ghost" data-de="${h(d.id)}">编辑</button>
        </div>`;
    }).join("") || `<div class="empty-state">还没有取货日期。没有日期的话，顾客没法下单。</div>`}`;

  $("#addD", v).onclick = async () => {
    const date = $("#dDate", v).value;
    if (!date) return toast("请选择日期");
    const cap = $("#dCap", v).value.trim();
    if (cap !== "" && (!Number.isInteger(Number(cap)) || Number(cap) < 0)) return toast("限量要填正整数");
    try {
      await api.savePickupDate({ date, label: $("#dLabel", v).value.trim(), label_en: $("#dLabelEn", v).value.trim(), capacity: cap, active: true });
      toast("已添加");
      render();
    } catch (e) { toast(errMsg(e)); }
  };
  $$("[data-dt]", v).forEach((c) => c.onchange = async () => {
    const d = dates.find((x) => x.id === c.dataset.dt);
    try {
      await api.savePickupDate({ ...d, active: c.checked });
      toast(c.checked ? "已开放预约" : "已关闭预约");
    } catch (e) { toast(errMsg(e)); c.checked = !c.checked; }
  });
  $$("[data-de]", v).forEach((b) => b.onclick = () => editDate(dates.find((x) => x.id === b.dataset.de)));
}

function editDate(d) {
  const sheet = openSheet(`
    <div class="sheet-head"><h2>编辑取货日期</h2><button class="close-x" aria-label="关闭">×</button></div>
    <label class="field"><span>日期</span><input type="date" id="eDate" value="${h(d.date)}"></label>
    <label class="field"><span>时间段（选填）</span><input id="eLabel" maxlength="40" value="${h(d.label)}"></label>
    <label class="field"><span>英文时间段（选填）</span><input id="eLabelEn" maxlength="40" value="${h(d.label_en || "")}"></label>
    <label class="field"><span>当天限量（件）</span><input id="eCap" type="number" inputmode="numeric" min="0" placeholder="不限" value="${h(d.capacity ?? "")}">
      <div class="hint">已经约了 ${d.booked} 件。上限改得比这个小也不会影响已下的单，只是不再接新单。</div></label>
    <div class="row-btns">
      <button class="btn danger" id="eDel">删除</button>
      <button class="btn" id="eSave">保存</button>
    </div>`);
  $("#eSave", sheet).onclick = async () => {
    const cap = $("#eCap", sheet).value.trim();
    if (cap !== "" && (!Number.isInteger(Number(cap)) || Number(cap) < 0)) return toast("限量要填正整数");
    try {
      await api.savePickupDate({ ...d, date: $("#eDate", sheet).value, label: $("#eLabel", sheet).value.trim(), label_en: $("#eLabelEn", sheet).value.trim(), capacity: cap });
      closeSheet();
      toast("已保存");
      render();
    } catch (e) { toast(errMsg(e)); }
  };
  $("#eDel", sheet).onclick = async () => {
    const msg = d.booked > 0
      ? `这天已经有 ${d.booked} 件订单。删除后订单还在，但不会再关联到这个日期。只想停止接单的话，用开关关闭就好。确定删除？`
      : "删除这个取货日期？";
    if (!confirm(msg)) return;
    try {
      await api.deletePickupDate(d.id);
      closeSheet();
      toast("已删除");
      render();
    } catch (e) { toast(errMsg(e)); }
  };
}

// ---------- 店铺设置 ----------
async function renderSettings(v) {
  const [s, ps] = await Promise.all([api.getSettings(), api.getPrivateSettings().catch(() => ({}))]);
  v.innerHTML = `
    <div class="panel">
      <h3>中文</h3>
      <label class="field"><span>店名</span><input id="sName" maxlength="40" value="${h(s.shop_name)}"></label>
      <label class="field"><span>一句话介绍</span><textarea id="sIntro" maxlength="300">${h(s.intro)}</textarea></label>
      <label class="field"><span>公告（显示在菜单顶部，留空不显示）</span><textarea id="sNotice" maxlength="300">${h(s.notice)}</textarea></label>
      <label class="field"><span>付款方式（客户下单后看到）</span><textarea id="sPay" maxlength="500" rows="4">${h(s.payment_info)}</textarea>
        <div class="hint">比如 Zelle 邮箱 / Venmo 账号，提醒客户备注订单号。</div></label>
    </div>
    <div class="panel">
      <h3>English</h3>
      <p class="hint" style="margin-top:0">英文页面用这里的内容，哪一项留空就显示上面的中文。</p>
      <label class="field"><span>Shop name</span><input id="sNameEn" maxlength="60" value="${h(s.shop_name_en || "")}"></label>
      <label class="field"><span>Intro</span><textarea id="sIntroEn" maxlength="400">${h(s.intro_en || "")}</textarea></label>
      <label class="field"><span>Notice</span><textarea id="sNoticeEn" maxlength="400">${h(s.notice_en || "")}</textarea></label>
      <label class="field"><span>How to pay</span><textarea id="sPayEn" maxlength="600" rows="4">${h(s.payment_info_en || "")}</textarea></label>
      <button class="btn" id="saveS">保存（中英文一起）</button>
    </div>
    <div class="panel">
      <h3>取货地点</h3>
      <p class="hint" style="margin-top:0">「大概区域」所有人都能在菜单上看到；「详细地址」和「取货说明」只有下过单的客户能在订单里看到，并附地图。</p>
      <label class="field"><span>大概区域（公开）</span><input id="pArea" maxlength="60" placeholder="例如 圣地亚哥 UTC 附近" value="${h(s.pickup_area || "")}"></label>
      <label class="field"><span>Area (English, optional)</span><input id="pAreaEn" maxlength="80" placeholder="e.g. Near UTC, San Diego" value="${h(s.pickup_area_en || "")}"></label>
      <label class="field"><span>详细地址（下单后才显示）</span><input id="pAddr" maxlength="200" placeholder="门牌号、街道、城市、邮编" value="${h(ps.pickup_address || "")}">
        <div class="hint">按地图 App 能搜到的格式写，比如 1234 Example St, San Diego, CA 92122。</div></label>
      <label class="field"><span>取货说明（选填）</span><textarea id="pNote" maxlength="300" placeholder="例如 到了发微信，我下楼拿给你；车停在访客车位">${h(ps.pickup_note || "")}</textarea></label>
      <label class="field"><span>Pickup note (English, optional)</span><textarea id="pNoteEn" maxlength="400">${h(ps.pickup_note_en || "")}</textarea></label>
      <div id="pMap"></div>
      <button class="btn" id="savePick">保存取货地点</button>
    </div>
    <div class="panel">
      <h3>微信分享卡片</h3>
      <p class="hint" style="margin:0">分享卡片的标题、描述和封面图写在网站文件 index.html 顶部，不在这里改。具体看部署说明第 5 步。</p>
    </div>
    ${IS_DEMO ? `<div class="panel"><h3>演示数据</h3><button class="btn small ghost" id="reset">恢复成示例数据</button></div>` : ""}`;
  $("#saveS", v).onclick = async () => {
    try {
      await api.saveSettings({
        shop_name: $("#sName", v).value.trim() || "周末烘焙接单",
        intro: $("#sIntro", v).value.trim(),
        notice: $("#sNotice", v).value.trim(),
        payment_info: $("#sPay", v).value.trim(),
        shop_name_en: $("#sNameEn", v).value.trim(),
        intro_en: $("#sIntroEn", v).value.trim(),
        notice_en: $("#sNoticeEn", v).value.trim(),
        payment_info_en: $("#sPayEn", v).value.trim(),
        pickup_area: $("#pArea", v).value.trim(),
        pickup_area_en: $("#pAreaEn", v).value.trim(),
      });
      $("#topName").textContent = $("#sName", v).value.trim();
      toast("已保存");
    } catch (e) { toast(errMsg(e)); }
  };
  const showMap = () => {
    const a = $("#pAddr", v).value.trim();
    $("#pMap", v).innerHTML = a
      ? `<div class="map-prev"><iframe title="地图预览" loading="lazy" src="https://www.google.com/maps?q=${encodeURIComponent(a)}&output=embed"></iframe></div>`
      : "";
  };
  showMap();
  $("#pAddr", v).addEventListener("change", showMap);
  $("#savePick", v).onclick = async () => {
    try {
      await api.saveSettings({
        ...s,
        pickup_area: $("#pArea", v).value.trim(),
        pickup_area_en: $("#pAreaEn", v).value.trim(),
      });
      await api.savePrivateSettings({
        pickup_address: $("#pAddr", v).value.trim(),
        pickup_note: $("#pNote", v).value.trim(),
        pickup_note_en: $("#pNoteEn", v).value.trim(),
      });
      showMap();
      toast("已保存");
    } catch (e) { toast(errMsg(e)); }
  };
  const r = $("#reset", v);
  if (r) r.onclick = () => {
    if (!confirm("清空演示数据并恢复示例？")) return;
    api.resetDemo();
    location.reload();
  };
}

boot();
