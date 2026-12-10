// 顾客页面的中英文文案。新增文案时，中英文两边都要加。
const LANG_KEY = "bakery-lang";

const DICT = {
  zh: {
    loading: "正在加载菜单…",
    loadFailed: "菜单加载失败，请下拉刷新重试",
    empty: "这周的产品都卖完啦，下次早点来 🥐",
    demo: "演示模式：数据只保存在这台设备上。",
    demoLink: "去后台看看 →",
    items: "件",
    checkout: "去下单",
    sale: "活动价",
    onlyLeft: "仅剩 {n} 份",
    from: " 起",
    standard: "标准",
    close: "关闭",
    minus: "减少",
    plus: "增加",
    addToCart: "加入购物车",
    added: "已加入购物车",
    left: "还剩 {n} 份",
    allInCart: "购物车里已经是全部库存了",
    cartUpdated: "有商品库存变了，购物车已更新",
    confirmOrder: "确认订单",
    pickupDate: "取货日期",
    noDates: "暂时没有可选的取货日期，请稍后再来看看。",
    full: "已约满",
    remainOnly: "只剩 {n} 份",
    remain: "剩 {n} 份",
    available: "可预约",
    contactInfo: "联系方式",
    yourName: "怎么称呼你",
    contact: "微信号或手机号",
    note: "备注（选填）",
    notePh: "比如：生日蛋糕写字、过敏信息",
    total: "合计",
    submit: "提交订单",
    submitting: "提交中…",
    payHint: "提交后会显示付款方式，付款后订单才算确认。",
    needDate: "请选择取货日期",
    needName: "请填写称呼",
    needContact: "请填写微信号或手机号，方便我联系你",
    submitted: "订单已提交",
    screenshot: "建议截图保存这个页面",
    orderNo: "订单号",
    name: "称呼",
    pickup: "取货",
    payment: "付款方式",
    ok: "好的",
    shopFallback: "烘焙小店",
    nextPickup: "最近取货 {date}",
    menu: "本周菜单",
    cart: "购物车",
    stock: "库存",
    unlimited: "现做，不限量",
    pcs: "{n} 份",
    choose: "规格",
    qty: "数量",
    each: "单价",
    details: "详情",
    myOrders: "我的订单",
    noOrdersYet: "这台手机上还没有订单。",
    lookupTitle: "在别的手机下的单？",
    lookupHint: "输入订单号和下单时填的微信号或手机号。",
    orderNoPh: "订单号，例如 482915",
    lookup: "查询",
    lookingUp: "查询中…",
    notFound: "没找到这个订单，请检查订单号和联系方式是否和下单时一样。",
    notFoundShort: "查不到了",
    remove: "移除",
    back: "返回",
    orderedAt: "下单时间",
    items_: "商品",
    status_pending: "待付款",
    status_paid: "已付款",
    status_done: "已取货",
    status_cancelled: "已取消",
    hint_pending: "付款后订单才算确认。",
    hint_paid: "已收到付款，取货日见！",
    hint_done: "已经取货啦，谢谢光临。",
    hint_cancelled: "这个订单已取消，有问题请联系店主。",
    seeMyOrders: "之后可以在右上角「我的订单」里查看付款状态。",
    inCartN: "购物车里有 {n} 份，点按修改数量",
    // 下单失败的提示
    E_CONTACT: "请填写称呼和联系方式",
    E_EMPTY: "购物车是空的",
    E_TOO_MANY: "一次下单的商品太多了",
    E_DATE: "这个取货日期已经不能选了，请重新选择",
    E_QTY: "数量不正确",
    E_GONE: "有商品已经下架了，请刷新页面",
    E_INACTIVE: "「{item}」已经下架了",
    E_SOLDOUT: "「{item}」刚刚卖完了",
    E_STOCK: "「{item}」只剩 {n} 份了",
    E_CAPACITY: "{date} 这天只剩 {n} 份名额了",
    E_UNKNOWN: "提交失败，请稍后再试",
  },
  en: {
    loading: "Loading the menu…",
    loadFailed: "Couldn't load the menu. Please refresh and try again.",
    empty: "Everything's sold out this week. Check back soon 🥐",
    demo: "Demo mode: data is only saved on this device.",
    demoLink: "Open the admin →",
    items: "items",
    checkout: "Checkout",
    sale: "Sale",
    onlyLeft: "Only {n} left",
    from: "+",
    standard: "Regular",
    close: "Close",
    minus: "Decrease",
    plus: "Increase",
    addToCart: "Add to cart",
    added: "Added to cart",
    left: "{n} left",
    allInCart: "You already have all remaining stock in your cart",
    cartUpdated: "Stock changed, so your cart was updated",
    confirmOrder: "Review your order",
    pickupDate: "Pickup date",
    noDates: "No pickup dates are open right now. Please check back later.",
    full: "Full",
    remainOnly: "Only {n} left",
    remain: "{n} left",
    available: "Open",
    contactInfo: "Your contact info",
    yourName: "Your name",
    contact: "WeChat ID or phone number",
    note: "Note (optional)",
    notePh: "e.g. message on the cake, allergies",
    total: "Total",
    submit: "Place order",
    submitting: "Placing order…",
    payHint: "Payment details will appear after you place the order. Your order is confirmed once paid.",
    needDate: "Please choose a pickup date",
    needName: "Please enter your name",
    needContact: "Please enter your WeChat ID or phone number so I can reach you",
    submitted: "Order placed",
    screenshot: "Take a screenshot of this page for your records",
    orderNo: "Order #",
    name: "Name",
    pickup: "Pickup",
    payment: "How to pay",
    ok: "Got it",
    shopFallback: "Bakery",
    nextPickup: "Next pickup {date}",
    menu: "This week's menu",
    cart: "Cart",
    stock: "Stock",
    unlimited: "Made to order",
    pcs: "{n} left",
    choose: "Option",
    qty: "Quantity",
    each: "Each",
    details: "Details",
    myOrders: "My orders",
    noOrdersYet: "No orders on this phone yet.",
    lookupTitle: "Ordered on another phone?",
    lookupHint: "Enter your order number and the WeChat ID or phone number you used.",
    orderNoPh: "Order number, e.g. 482915",
    lookup: "Look up",
    lookingUp: "Looking up…",
    notFound: "Order not found. Check that the order number and contact info match what you entered.",
    notFoundShort: "Not found",
    remove: "Remove",
    back: "Back",
    orderedAt: "Ordered",
    items_: "Items",
    status_pending: "Awaiting payment",
    status_paid: "Paid",
    status_done: "Picked up",
    status_cancelled: "Cancelled",
    hint_pending: "Your order is confirmed once paid.",
    hint_paid: "Payment received. See you at pickup!",
    hint_done: "Picked up. Thanks for ordering!",
    hint_cancelled: "This order was cancelled. Contact the baker with any questions.",
    seeMyOrders: "You can check the payment status anytime under “My orders” at the top right.",
    inCartN: "{n} in cart, tap to change",
    E_CONTACT: "Please enter your name and contact info",
    E_EMPTY: "Your cart is empty",
    E_TOO_MANY: "Too many items in one order",
    E_DATE: "That pickup date is no longer available. Please choose another.",
    E_QTY: "Invalid quantity",
    E_GONE: "An item is no longer available. Please refresh the page.",
    E_INACTIVE: "“{item}” is no longer available",
    E_SOLDOUT: "“{item}” just sold out",
    E_STOCK: "Only {n} of “{item}” left",
    E_CAPACITY: "Only {n} spots left on {date}",
    E_UNKNOWN: "Something went wrong. Please try again.",
  },
};

function detect() {
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "zh") return q;
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "zh") return saved;
  } catch {}
  return /^zh/i.test(navigator.language || "") ? "zh" : "en";
}

let lang = detect();

export function getLang() { return lang; }

export function setLang(l) {
  lang = l === "en" ? "en" : "zh";
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
}

export function t(key, params = {}) {
  const s = DICT[lang][key] ?? DICT.zh[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => params[k] ?? "");
}

// 取内容的当前语言版本：英文为空时回退到中文
export function pick(obj, field) {
  if (!obj) return "";
  if (lang === "en") {
    const en = obj[field + "_en"];
    if (en && String(en).trim()) return en;
  }
  return obj[field] ?? "";
}

export function formatDateL(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (lang === "en") {
    return dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }
  const wd = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][dt.getDay()];
  return `${m}月${d}日 ${wd}`;
}

// 日期拆成 周几 / 几号 / 几月，给日期选择卡片用
export function dateParts(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (lang === "en") {
    return {
      wd: dt.toLocaleDateString("en-US", { weekday: "short" }),
      day: String(d),
      mon: dt.toLocaleDateString("en-US", { month: "short" }),
    };
  }
  return { wd: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][dt.getDay()], day: String(d), mon: `${m}月` };
}

setLang(lang);
