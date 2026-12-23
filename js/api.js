// 数据层：有 Supabase 配置时连真实数据库，否则用浏览器本地的演示数据。
const cfg = window.SHOP_CONFIG || {};
export const CURRENCY = cfg.CURRENCY || "$";
export const IS_DEMO = !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY;

export function money(n) {
  const v = Number(n || 0);
  return CURRENCY + (Number.isInteger(v) ? v.toString() : v.toFixed(2));
}

export function todayLA() {
  // 以圣地亚哥（太平洋时间）为准的今天，格式 YYYY-MM-DD
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  return parts;
}

// 截单时间：取货日之前最近的一个周五 14:00（太平洋时间）。和数据库 order_deadline 规则一样
export function deadlineDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  let back = (dow + 2) % 7;
  if (back === 0) back = 7;
  return new Date(Date.UTC(y, m - 1, d - back)).toISOString().slice(0, 10);
}
export function nowLAStr() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}
export function isOpenDate(iso) {
  return !!iso && nowLAStr() <= `${deadlineDate(iso)} 14:00`;
}

export function formatDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const wd = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][new Date(y, m - 1, d).getDay()];
  return `${m}月${d}日 ${wd}`;
}

function uid() {
  return (crypto.randomUUID && crypto.randomUUID()) ||
    "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// 图片里有没有透明的像素（抠图）
function hasAlpha(ctx, w, h) {
  try {
    const d = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < d.length; i += 16) if (d[i] < 250) return true;
  } catch {}
  return false;
}

// 抠图四周多余的透明边裁掉（留一点点边），这样面包在页面上是居中的
function trimTransparent(c, ctx) {
  const w = c.width, h = c.height;
  let d;
  try { d = ctx.getImageData(0, 0, w, h).data; } catch { return c; }
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return c;
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  if (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1) return c;
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext("2d").drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

// 把手机拍的大图压缩到最长边 1200px，减少上传时间和流量
export async function compressImage(file, maxSide = 1200, quality = 0.85) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("图片读取失败，请换一张试试"));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, c.width, c.height);
    // 透明背景的抠图（PNG/WebP）保留透明：存成 WebP（浏览器不支持时退回 PNG）；普通照片照旧存 JPEG
    if (hasAlpha(ctx, c.width, c.height)) {
      const out = trimTransparent(c, ctx);
      const webp = await new Promise((res) => out.toBlob(res, "image/webp", quality));
      if (webp && webp.type === "image/webp") return webp;
      return await new Promise((res) => out.toBlob(res, "image/png"));
    }
    return await new Promise((res) => c.toBlob(res, "image/jpeg", quality));
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------------- Supabase 版本 ----------------
async function supabaseApi() {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  const sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const must = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };

  return {
    async getSettings() {
      return must(await sb.from("settings").select("*").eq("id", 1).single());
    },
    async getShop() {
      const today = todayLA();
      const [products, pickups] = await Promise.all([
        sb.from("products").select("*, variants(*)").eq("active", true).order("sort").order("created_at"),
        sb.from("pickup_dates").select("*").eq("active", true).gte("date", today).order("date"),
      ]);
      return { products: must(products), pickupDates: must(pickups) };
    },
    async placeOrder({ name, contact, note, pickupId, items }) {
      return must(await sb.rpc("place_order", {
        p_name: name, p_contact: contact, p_note: note, p_pickup_id: pickupId,
        p_items: items.map((i) => ({ variant_id: i.variantId, qty: i.qty })),
      }));
    },

    async lookupOrder(orderNo, contact) {
      return must(await sb.rpc("lookup_order", { p_order_no: orderNo, p_contact: contact }));
    },
    async cancelOrder(orderNo, contact) {
      must(await sb.rpc("customer_cancel_order", { p_order_no: orderNo, p_contact: contact }));
    },
    async changePickup(orderNo, contact, pickupId) {
      return must(await sb.rpc("customer_change_pickup", { p_order_no: orderNo, p_contact: contact, p_new_pickup_id: pickupId }));
    },

    // ----- 后台 -----
    async session() {
      const { data } = await sb.auth.getSession();
      return data.session;
    },
    async signIn(email, password) {
      must(await sb.auth.signInWithPassword({ email, password }));
    },
    async signOut() { await sb.auth.signOut(); },
    async isAdmin() { return must(await sb.rpc("is_admin")); },
    async listProducts() {
      return must(await sb.from("products").select("*, variants(*)").order("sort").order("created_at"));
    },
    async saveProduct(p) {
      const row = {
        ...imageFields(p),
        name: p.name, description: p.description || "",
        name_en: p.name_en || "", description_en: p.description_en || "",
        care: p.care || "", care_en: p.care_en || "",
        active: !!p.active, featured: !!p.featured, banner_image: bannerImage(p), sort: Number(p.sort) || 0,
      };
      let id = p.id;
      if (id) must(await sb.from("products").update(row).eq("id", id));
      else id = must(await sb.from("products").insert(row).select("id").single()).id;

      const existing = must(await sb.from("variants").select("id").eq("product_id", id)).map((v) => v.id);
      const keep = p.variants.filter((v) => v.id).map((v) => v.id);
      const toDelete = existing.filter((x) => !keep.includes(x));
      if (toDelete.length) must(await sb.from("variants").delete().in("id", toDelete));
      for (const [i, v] of p.variants.entries()) {
        const vr = {
          product_id: id, name: v.name || "", name_en: v.name_en || "", price: Number(v.price),
          sale_price: v.sale_price === "" || v.sale_price == null ? null : Number(v.sale_price),
          stock: v.stock === "" || v.stock == null ? null : Number(v.stock), sort: i,
          image_url: variantImageUrl(p, v),
        };
        if (v.id) must(await sb.from("variants").update(vr).eq("id", v.id));
        else must(await sb.from("variants").insert(vr));
      }
      return id;
    },
    async setProductActive(id, active) {
      must(await sb.from("products").update({ active }).eq("id", id));
    },
    async reorderProducts(ids) {
      for (const [i, id] of ids.entries()) {
        must(await sb.from("products").update({ sort: i }).eq("id", id));
      }
    },
    async deleteProduct(id) { must(await sb.from("products").delete().eq("id", id)); },
    async uploadImage(file) {
      const blob = await compressImage(file);
      const ext = { "image/webp": "webp", "image/png": "png" }[blob.type] || "jpg";
      const path = `${uid()}.${ext}`;
      must(await sb.storage.from("product-images").upload(path, blob, { contentType: blob.type || "image/jpeg" }));
      return sb.storage.from("product-images").getPublicUrl(path).data.publicUrl;
    },
    async listPickupDates() {
      return must(await sb.from("pickup_dates").select("*").order("date", { ascending: false }));
    },
    async savePickupDate(d) {
      const row = {
        date: d.date, label: d.label || "", label_en: d.label_en || "", active: !!d.active,
        capacity: d.capacity === "" || d.capacity == null ? null : Number(d.capacity),
      };
      if (d.id) must(await sb.from("pickup_dates").update(row).eq("id", d.id));
      else must(await sb.from("pickup_dates").insert(row));
    },
    async deletePickupDate(id) { must(await sb.from("pickup_dates").delete().eq("id", id)); },
    async listOrders() {
      return must(await sb.from("orders").select("*, order_items(*)").order("created_at", { ascending: false }).limit(500));
    },
    async setOrderStatus(id, status) {
      must(await sb.rpc("set_order_status", { p_order: id, p_status: status }));
    },
    async saveSettings(s) {
      must(await sb.from("settings").update({
        shop_name: s.shop_name, intro: s.intro, notice: s.notice, payment_info: s.payment_info,
        shop_name_en: s.shop_name_en || "", intro_en: s.intro_en || "",
        notice_en: s.notice_en || "", payment_info_en: s.payment_info_en || "",
        pickup_area: s.pickup_area || "", pickup_area_en: s.pickup_area_en || "",
        updated_at: new Date().toISOString(),
      }).eq("id", 1));
    },
    async getPrivateSettings() {
      const { data, error } = await sb.from("private_settings").select("*").eq("id", 1).maybeSingle();
      if (error) throw new Error(error.message);
      return data || { pickup_address: "", pickup_note: "", pickup_note_en: "" };
    },
    async savePrivateSettings(p) {
      must(await sb.from("private_settings").upsert({
        id: 1, pickup_address: p.pickup_address || "", pickup_note: p.pickup_note || "", pickup_note_en: p.pickup_note_en || "",
      }));
    },
  };
}

// ---------------- 演示版本（数据存在 localStorage） ----------------
const DEMO_KEY = "bakery-demo-v6";

function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

function seed() {
  const t = todayLA();
  const p = (name, name_en, description, description_en, img, variants, sort) => ({
    id: uid(), featured: sort <= 2, name, name_en, description, description_en,
    images: img ? [{ url: `images/cutouts/${img}.webp`, x: 50, y: 50 }] : [],
    care: "（示例）常温密封保存 2 天；吃不完请切片冷冻，可保存 2 周。冷冻后吃前用烤箱 180°C 烤 3–5 分钟。",
    care_en: "(Sample) Keep sealed at room temperature for 2 days. Slice and freeze leftovers for up to 2 weeks; reheat at 350°F for 3–5 minutes.", image_url: img ? `images/cutouts/${img}.webp` : null, active: true, sort,
    created_at: new Date().toISOString(),
    variants: variants.map((v, i) => ({ id: uid(), sort: i, sale_price: null, stock: null, name_en: "", ...v })),
  });
  return {
    settings: {
      shop_name: "周末烘焙接单",
      shop_name_en: "Weekend Bakes",
      intro: "每周现烤，少糖少油。圣地亚哥自取。",
      intro_en: "Baked fresh every week, less sugar and less oil. Pickup in San Diego.",
      notice: "本周六取货名额有限，下单后请按页面提示付款，订单才算确认。",
      notice_en: "Limited spots for Saturday pickup. Your order is confirmed once paid.",
      payment_info: "请在 24 小时内通过 Zelle 付款：\nyour-email@example.com（备注订单号）\n也可以微信转账给我。",
      pickup_area: "UTC 附近（示例）",
      pickup_area_en: "Near UTC (sample)",
      payment_info_en: "Please pay via Zelle within 24 hours:\nyour-email@example.com (include your order number)\nWeChat Pay also works.",
    },
    products: [
      p("葱香火腿手撕包", "Scallion & Ham Pull-Apart", "柔软面团层层卷入肉松、火腿丁和香葱，一条一条撕着吃。",
        "Soft dough rolled with pork floss, diced ham and scallions. Pull it apart strip by strip.", "scallion",
        [{ name: "", price: 8, stock: 12 }], 1),
      p("日式生吐司", "Japanese Milk Bread (Nama Shokupan)", "不用烤也能直接吃的柔软生吐司，奶香浓郁。",
        "Soft, milky Japanese-style bread. Delicious even without toasting.", "milk-toast",
        [{ name: "", price: 6, stock: 20 }], 2),
      p("芝麻肠仔包", "Sesame Sausage Rolls", "软面团一圈圈裹住整根烟熏香肠，刷蛋液撒白芝麻烤到金黄。",
        "Soft dough wrapped around a whole smoked sausage, brushed with egg and topped with sesame.", "sausage",
        [{ name: "原味", name_en: "Plain", price: 5, stock: 4 }, { name: "芝士", name_en: "Cheese", price: 6, stock: 10 }], 3),
      p("芝麻牛角包", "Sesame Crescent Rolls", "黄油面团卷成牛角形，表面撒满白芝麻，外酥内软。",
        "Butter dough rolled into crescents and covered in sesame. Crisp outside, soft inside.", "sesame",
        [{ name: "4个装", name_en: "4 pcs", price: 9, sale_price: 8, stock: null }], 4),
    ],
    pickupDates: [
      { id: uid(), date: addDays(t, 2), label: "下午 2–5 点", label_en: "2–5 PM", capacity: 20, booked: 14, active: true },
      { id: uid(), date: addDays(t, 5), label: "上午 10–12 点", label_en: "10 AM–12 PM", capacity: 30, booked: 0, active: true },
      { id: uid(), date: addDays(t, 9), label: "", label_en: "", capacity: null, booked: 0, active: true },
    ],
    orders: [],
    seq: 1001,
    private: {
      pickup_address: "Westfield UTC, 4545 La Jolla Village Dr, San Diego, CA 92122",
      pickup_note: "示例：到了发微信，我下楼拿给你。",
      pickup_note_en: "Sample: message me on WeChat when you arrive and I'll bring it down.",
    },
  };
}

function demoApi() {
  const load = () => {
    try {
      const s = JSON.parse(localStorage.getItem(DEMO_KEY));
      if (s && s.products) return s;
    } catch {}
    const s = seed();
    save(s);
    return s;
  };
  const save = (s) => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(s)); } catch {} };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const wait = () => new Promise((r) => setTimeout(r, 150));
  let signedIn = false;
  try { signedIn = sessionStorage.getItem("demo-admin") === "1"; } catch {}

  return {
    async getSettings() { await wait(); return clone(load().settings); },
    async getShop() {
      await wait();
      const s = load();
      const t = todayLA();
      return {
        products: clone(s.products.filter((p) => p.active)).sort((a, b) => a.sort - b.sort),
        pickupDates: clone(s.pickupDates.filter((d) => d.active && d.date >= t)).sort((a, b) => a.date.localeCompare(b.date)),
      };
    },
    async placeOrder({ name, contact, note, pickupId, items }) {
      await wait();
      const s = load();
      if (!name.trim() || !contact.trim()) throw new Error("E_CONTACT");
      if (!items.length) throw new Error("E_EMPTY");
      const pick = s.pickupDates.find((d) => d.id === pickupId);
      if (!pick || !pick.active || pick.date < todayLA()) throw new Error("E_DATE");
      if (!isOpenDate(pick.date)) throw new Error("E_CUTOFF");
      const merged = {};
      items.forEach((i) => { merged[i.variantId] = (merged[i.variantId] || 0) + i.qty; });
      let total = 0, count = 0;
      const lines = [];
      for (const [vid, q] of Object.entries(merged)) {
        const prod = s.products.find((p) => p.variants.some((v) => v.id === vid));
        const v = prod && prod.variants.find((x) => x.id === vid);
        if (!v) throw new Error("E_GONE");
        if (!prod.active) throw new Error(`E_INACTIVE|${v.id}`);
        if (v.stock != null && v.stock < q) throw new Error(v.stock === 0 ? `E_SOLDOUT|${v.id}` : `E_STOCK|${v.id}|${v.stock}`);
        const price = v.sale_price ?? v.price;
        lines.push({ v, q, prod, price });
        total += price * q; count += q;
      }
      if (pick.capacity != null && pick.booked + count > pick.capacity) {
        throw new Error(`E_CAPACITY|${pick.date}|${Math.max(pick.capacity - pick.booked, 0)}`);
      }
      lines.forEach(({ v, q }) => { if (v.stock != null) v.stock -= q; });
      pick.booked += count;
      let order_no;
      do { order_no = String(100000 + Math.floor(Math.random() * 900000)); }
      while (s.orders.some((o) => o.order_no === order_no));
      s.orders.unshift({
        id: uid(), order_no, customer_name: name.trim(), contact: contact.trim(), note: note || "",
        pickup_date_id: pick.id, pickup_date: pick.date, pickup_label: pick.label, total, item_count: count,
        status: "pending", created_at: new Date().toISOString(),
        order_items: lines.map(({ v, q, prod, price }) => ({
          id: uid(), variant_id: v.id, product_name: prod.name, variant_name: v.name, unit_price: price, qty: q,
        })),
      });
      save(s);
      return { order_no, total, pickup_date: pick.date, pickup_label: pick.label, pickup_label_en: pick.label_en || "" };
    },

    async lookupOrder(orderNo, contact) {
      await wait();
      const s = load();
      const no = String(orderNo || "").trim().replace(/^#/, "");
      const o = s.orders.find((x) => x.order_no === no && normContact(x.contact) === normContact(contact));
      if (!o) return null;
      const pick = s.pickupDates.find((d) => d.id === o.pickup_date_id);
      return {
        order_no: o.order_no, status: o.status, pickup_date: o.pickup_date, pickup_label: o.pickup_label,
        cancelled_by: o.status === "cancelled" ? (o.cancelled_by || "owner") : null,
        pickup_label_en: pick?.label_en || "", total: o.total, created_at: o.created_at,
        pickup_date_id: o.pickup_date_id, item_count: o.item_count,
        pickup_address: s.private?.pickup_address || "", pickup_note: s.private?.pickup_note || "",
        pickup_note_en: s.private?.pickup_note_en || "",
        items: o.order_items.map((it) => {
          let p = null, v = null;
          s.products.forEach((pp) => pp.variants.forEach((vv) => { if (vv.id === it.variant_id) { p = pp; v = vv; } }));
          return { ...it, product_name_en: p?.name_en || "", variant_name_en: v?.name_en || "" };
        }),
      };
    },

    async cancelOrder(orderNo, contact) {
      await wait();
      const s = load();
      const o = s.orders.find((x) => x.order_no === String(orderNo) && normContact(x.contact) === normContact(contact));
      if (!o) throw new Error("E_NOT_FOUND");
      if (o.status === "paid") throw new Error("E_PAID_NO_CANCEL");
      if (o.status !== "pending") throw new Error("E_STATUS");
      if (!isOpenDate(o.pickup_date)) throw new Error("E_PAST_DEADLINE");
      o.order_items.forEach((it) => s.products.forEach((p) => p.variants.forEach((v) => {
        if (v.id === it.variant_id && v.stock != null) v.stock += it.qty;
      })));
      const pk = s.pickupDates.find((d) => d.id === o.pickup_date_id);
      if (pk) pk.booked = Math.max(pk.booked - o.item_count, 0);
      o.status = "cancelled";
      o.cancelled_by = "customer";
      save(s);
    },
    async changePickup(orderNo, contact, pickupId) {
      await wait();
      const s = load();
      const o = s.orders.find((x) => x.order_no === String(orderNo) && normContact(x.contact) === normContact(contact));
      if (!o) throw new Error("E_NOT_FOUND");
      if (!["pending", "paid"].includes(o.status)) throw new Error("E_STATUS");
      if (!isOpenDate(o.pickup_date)) throw new Error("E_PAST_DEADLINE");
      if (pickupId === o.pickup_date_id) throw new Error("E_SAME_DATE");
      const nw = s.pickupDates.find((d) => d.id === pickupId);
      if (!nw || !nw.active) throw new Error("E_DATE");
      if (!isOpenDate(nw.date)) throw new Error("E_CUTOFF");
      if (nw.capacity != null && nw.booked + o.item_count > nw.capacity) {
        throw new Error(`E_CAPACITY|${nw.date}|${Math.max(nw.capacity - nw.booked, 0)}`);
      }
      const old = s.pickupDates.find((d) => d.id === o.pickup_date_id);
      if (old) old.booked = Math.max(old.booked - o.item_count, 0);
      nw.booked += o.item_count;
      Object.assign(o, { pickup_date_id: nw.id, pickup_date: nw.date, pickup_label: nw.label, pickup_changed_at: new Date().toISOString() });
      save(s);
      return { pickup_date: nw.date, pickup_label: nw.label, pickup_label_en: nw.label_en || "" };
    },

    async session() { return signedIn ? { demo: true } : null; },
    async signIn() {
      signedIn = true;
      try { sessionStorage.setItem("demo-admin", "1"); } catch {}
    },
    async signOut() {
      signedIn = false;
      try { sessionStorage.removeItem("demo-admin"); } catch {}
    },
    async isAdmin() { return signedIn; },
    async listProducts() { await wait(); return clone(load().products).sort((a, b) => a.sort - b.sort); },
    async saveProduct(p) {
      const s = load();
      const row = {
        id: p.id || uid(), name: p.name, description: p.description || "",
        ...imageFields(p),
        name_en: p.name_en || "", description_en: p.description_en || "",
        care: p.care || "", care_en: p.care_en || "",
        active: !!p.active, featured: !!p.featured, banner_image: bannerImage(p), sort: Number(p.sort) || 0, created_at: new Date().toISOString(),
        variants: p.variants.map((v, i) => ({
          id: v.id || uid(), name: v.name || "", name_en: v.name_en || "", price: Number(v.price), sort: i,
          image_url: variantImageUrl(p, v),
          sale_price: v.sale_price === "" || v.sale_price == null ? null : Number(v.sale_price),
          stock: v.stock === "" || v.stock == null ? null : Number(v.stock),
        })),
      };
      const idx = s.products.findIndex((x) => x.id === row.id);
      if (idx >= 0) s.products[idx] = { ...s.products[idx], ...row, created_at: s.products[idx].created_at };
      else s.products.push(row);
      save(s);
      return row.id;
    },
    async reorderProducts(ids) {
      const s = load();
      ids.forEach((id, i) => { const p = s.products.find((x) => x.id === id); if (p) p.sort = i; });
      save(s);
    },
    async setProductActive(id, active) {
      const s = load();
      const p = s.products.find((x) => x.id === id);
      if (p) p.active = active;
      save(s);
    },
    async deleteProduct(id) {
      const s = load();
      s.products = s.products.filter((x) => x.id !== id);
      save(s);
    },
    async uploadImage(file) {
      const blob = await compressImage(file, 800, 0.8);
      return await new Promise((res) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.readAsDataURL(blob);
      });
    },
    async listPickupDates() { await wait(); return clone(load().pickupDates).sort((a, b) => b.date.localeCompare(a.date)); },
    async savePickupDate(d) {
      const s = load();
      const row = {
        date: d.date, label: d.label || "", label_en: d.label_en || "", active: !!d.active,
        capacity: d.capacity === "" || d.capacity == null ? null : Number(d.capacity),
      };
      const ex = s.pickupDates.find((x) => x.id === d.id);
      if (ex) Object.assign(ex, row);
      else s.pickupDates.push({ id: uid(), booked: 0, ...row });
      save(s);
    },
    async deletePickupDate(id) {
      const s = load();
      s.pickupDates = s.pickupDates.filter((x) => x.id !== id);
      s.orders.forEach((o) => { if (o.pickup_date_id === id) o.pickup_date_id = null; });
      save(s);
    },
    async listOrders() { await wait(); return clone(load().orders); },
    async setOrderStatus(id, status) {
      const s = load();
      const o = s.orders.find((x) => x.id === id);
      if (!o) throw new Error("订单不存在");
      if (o.status === "cancelled" && status !== "cancelled") throw new Error("已取消的订单不能恢复，请让客户重新下单");
      if (status === "cancelled" && o.status !== "cancelled") {
        o.order_items.forEach((it) => {
          s.products.forEach((p) => p.variants.forEach((v) => {
            if (v.id === it.variant_id && v.stock != null) v.stock += it.qty;
          }));
        });
        const pick = s.pickupDates.find((d) => d.id === o.pickup_date_id);
        if (pick) pick.booked = Math.max(pick.booked - o.item_count, 0);
      }
      o.status = status;
      save(s);
    },
    async saveSettings(st) {
      const s = load();
      s.settings = { ...s.settings, ...st };
      save(s);
    },
    async getPrivateSettings() { return clone(load().private || {}); },
    async savePrivateSettings(p) {
      const s = load();
      s.private = { ...(s.private || {}), ...p };
      save(s);
    },
    resetDemo() { localStorage.removeItem(DEMO_KEY); },
  };
}

let _api;
export function getApi() {
  if (!_api) _api = IS_DEMO ? Promise.resolve(demoApi()) : supabaseApi();
  return _api;
}

// 和数据库 norm_contact 一样的规则
export function normContact(t) {
  const x = String(t || "").toLowerCase().replace(/[\s\-().+]/g, "");
  return /^1\d{10}$/.test(x) ? x.slice(1) : x;
}

export function clampPct(v) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 50;
}

// A product's photos as [{url, x, y}]; the first one is the cover.
// Falls back to the single image_url used before multi-photo support.
export function productImages(p) {
  if (!p) return [];
  const list = Array.isArray(p.images) && p.images.length
    ? p.images
    : (p.image_url ? [{ url: p.image_url, x: p.image_focus_x, y: p.image_focus_y }] : []);
  return list
    .filter((im) => im && safeImg(im.url))
    .map((im) => ({ url: im.url, x: clampPct(im.x ?? 50), y: clampPct(im.y ?? 50) }));
}

// The photo chosen for one option (规格), as {url, x, y}: one of the product's photos.
// Falls back to the cover when the option has none, or its photo was deleted.
export function variantImage(p, v) {
  const ims = productImages(p);
  return (v && v.image_url && ims.find((im) => im.url === v.image_url)) || ims[0] || null;
}
// What to save in variants.image_url: the chosen photo's URL, or null for "use the cover"
function variantImageUrl(p, v) {
  const url = v && v.image_url;
  return url && productImages(p).some((im) => im.url === url) ? url : null;
}

// The photo uploaded for the top banner as {url, x, y}, or null if there isn't one
export function bannerImage(p) {
  const b = p && p.banner_image;
  if (!b || !safeImg(b.url)) return null;
  return { url: b.url, x: clampPct(b.x ?? 50), y: clampPct(b.y ?? 50) };
}

// Fields to save: the photo list, plus the cover mirrored into the old single-image columns
function imageFields(p) {
  const images = productImages(p).slice(0, 8);
  const cover = images[0];
  return {
    images,
    image_url: cover ? cover.url : null,
    image_focus_x: cover ? cover.x : 50,
    image_focus_y: cover ? cover.y : 50,
  };
}

// object-position for an <img>; accepts a photo {x, y} or a product (uses its cover)
export function focusStyle(p) {
  const im = p && "url" in p ? p : productImages(p)[0];
  return `object-position:${clampPct(im?.x ?? 50)}% ${clampPct(im?.y ?? 50)}%`;
}

export function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function safeImg(url) {
  const u = String(url || "");
  if (/^images\/[\w./-]+$/.test(u) && !u.includes("..")) return u;
  return u.startsWith("https://") || u.startsWith("data:image/") || u.startsWith("blob:") ? u : "";
}
