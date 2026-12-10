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
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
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
        name: p.name, description: p.description || "", image_url: p.image_url || null,
        active: !!p.active, sort: Number(p.sort) || 0,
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
          product_id: id, name: v.name || "", price: Number(v.price),
          sale_price: v.sale_price === "" || v.sale_price == null ? null : Number(v.sale_price),
          stock: v.stock === "" || v.stock == null ? null : Number(v.stock), sort: i,
        };
        if (v.id) must(await sb.from("variants").update(vr).eq("id", v.id));
        else must(await sb.from("variants").insert(vr));
      }
      return id;
    },
    async setProductActive(id, active) {
      must(await sb.from("products").update({ active }).eq("id", id));
    },
    async deleteProduct(id) { must(await sb.from("products").delete().eq("id", id)); },
    async uploadImage(file) {
      const blob = await compressImage(file);
      const path = `${uid()}.jpg`;
      must(await sb.storage.from("product-images").upload(path, blob, { contentType: "image/jpeg" }));
      return sb.storage.from("product-images").getPublicUrl(path).data.publicUrl;
    },
    async listPickupDates() {
      return must(await sb.from("pickup_dates").select("*").order("date", { ascending: false }));
    },
    async savePickupDate(d) {
      const row = {
        date: d.date, label: d.label || "", active: !!d.active,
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
        updated_at: new Date().toISOString(),
      }).eq("id", 1));
    },
  };
}

// ---------------- 演示版本（数据存在 localStorage） ----------------
const DEMO_KEY = "bakery-demo-v1";

function placeholder(label, bg) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="${bg}"/><circle cx="300" cy="300" r="170" fill="#fff" opacity=".35"/><text x="300" y="330" font-size="84" text-anchor="middle" fill="#5a3d2b" font-family="PingFang SC, sans-serif">${label}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

function seed() {
  const t = todayLA();
  const p = (name, description, label, bg, variants, sort) => ({
    id: uid(), name, description, image_url: placeholder(label, bg), active: true, sort,
    created_at: new Date().toISOString(),
    variants: variants.map((v, i) => ({ id: uid(), sort: i, sale_price: null, stock: null, ...v })),
  });
  return {
    settings: {
      shop_name: "Iris 的烘焙小屋",
      intro: "每周现烤，少糖少油。圣地亚哥自取。",
      notice: "本周六取货名额有限，下单后请按页面提示付款，订单才算确认。",
      payment_info: "请在 24 小时内通过 Zelle 付款：\nyour-email@example.com（备注订单号）\n也可以微信转账给我。",
    },
    products: [
      p("巴斯克芝士蛋糕", "焦香表面，内里流心。冷藏后口感更绵密。", "巴斯克", "#f3d9b1",
        [{ name: "6寸", price: 32, stock: 6 }, { name: "8寸", price: 45, sale_price: 40, stock: 3 }], 1),
      p("海盐可颂", "法国黄油，72 小时慢发酵，层次分明。", "可颂", "#f6e3c3",
        [{ name: "单个", price: 4.5 }, { name: "4个装", price: 16, stock: 10 }], 2),
      p("抹茶红豆吐司", "宇治抹茶粉 + 自熬蜜红豆。", "吐司", "#d9e5c3",
        [{ name: "", price: 12, stock: 8 }], 3),
      p("可露丽", "外壳脆、内里软糯，朗姆酒香。", "可露丽", "#e8c49a",
        [{ name: "6个装", price: 18, stock: 0 }], 4),
    ],
    pickupDates: [
      { id: uid(), date: addDays(t, 2), label: "下午 2–5 点", capacity: 20, booked: 14, active: true },
      { id: uid(), date: addDays(t, 5), label: "上午 10–12 点", capacity: 30, booked: 0, active: true },
      { id: uid(), date: addDays(t, 9), label: "", capacity: null, booked: 0, active: true },
    ],
    orders: [],
    seq: 1001,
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
      if (!name.trim() || !contact.trim()) throw new Error("请填写称呼和联系方式");
      if (!items.length) throw new Error("购物车是空的");
      const pick = s.pickupDates.find((d) => d.id === pickupId);
      if (!pick || !pick.active || pick.date < todayLA()) throw new Error("这个取货日期已经不能选了，请重新选择");
      const merged = {};
      items.forEach((i) => { merged[i.variantId] = (merged[i.variantId] || 0) + i.qty; });
      let total = 0, count = 0;
      const lines = [];
      for (const [vid, q] of Object.entries(merged)) {
        const prod = s.products.find((p) => p.variants.some((v) => v.id === vid));
        const v = prod && prod.variants.find((x) => x.id === vid);
        if (!v) throw new Error("有商品已经下架了，请刷新页面");
        const label = prod.name + (v.name ? " · " + v.name : "");
        if (!prod.active) throw new Error(`「${label}」已经下架了`);
        if (v.stock != null && v.stock < q) throw new Error(v.stock === 0 ? `「${label}」刚刚卖完了` : `「${label}」只剩 ${v.stock} 份了`);
        const price = v.sale_price ?? v.price;
        lines.push({ v, q, prod, price });
        total += price * q; count += q;
      }
      if (pick.capacity != null && pick.booked + count > pick.capacity) {
        throw new Error(`${pick.date.slice(5).replace("-", "/")} 这天只剩 ${Math.max(pick.capacity - pick.booked, 0)} 份名额了`);
      }
      lines.forEach(({ v, q }) => { if (v.stock != null) v.stock -= q; });
      pick.booked += count;
      const order_no = String(s.seq++);
      s.orders.unshift({
        id: uid(), order_no, customer_name: name.trim(), contact: contact.trim(), note: note || "",
        pickup_date_id: pick.id, pickup_date: pick.date, pickup_label: pick.label, total, item_count: count,
        status: "pending", created_at: new Date().toISOString(),
        order_items: lines.map(({ v, q, prod, price }) => ({
          id: uid(), variant_id: v.id, product_name: prod.name, variant_name: v.name, unit_price: price, qty: q,
        })),
      });
      save(s);
      return { order_no, total, pickup_date: pick.date, pickup_label: pick.label };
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
        id: p.id || uid(), name: p.name, description: p.description || "", image_url: p.image_url || null,
        active: !!p.active, sort: Number(p.sort) || 0, created_at: new Date().toISOString(),
        variants: p.variants.map((v, i) => ({
          id: v.id || uid(), name: v.name || "", price: Number(v.price), sort: i,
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
        date: d.date, label: d.label || "", active: !!d.active,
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
    resetDemo() { localStorage.removeItem(DEMO_KEY); },
  };
}

let _api;
export function getApi() {
  if (!_api) _api = IS_DEMO ? Promise.resolve(demoApi()) : supabaseApi();
  return _api;
}

export function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function safeImg(url) {
  const u = String(url || "");
  return u.startsWith("https://") || u.startsWith("data:image/") || u.startsWith("blob:") ? u : "";
}
