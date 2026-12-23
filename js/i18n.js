import { deadlineDate } from "./api.js";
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
    addToCart: "装进纸袋",
    added: "已装进纸袋",
    left: "还剩 {n} 份",
    allInCart: "纸袋里已经是全部库存了",
    cartUpdated: "有商品库存变了，纸袋已更新",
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
    cart: "纸袋",
    stock: "库存",
    unlimited: "现做，不限量",
    pcs: "{n} 份",
    choose: "规格",
    qty: "数量",
    each: "单价",
    details: "详情",
    bannerCta: "立即下单",
    bannerLabel: "本周主推",
    slideN: "第 {n} 张",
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
    status_cancelled_owner: "店主已取消",
    hint_pending: "付款后订单才算确认。",
    hint_paid: "已收到付款，取货日见！",
    hint_done: "已经取货啦，谢谢光临。",
    hint_cancelled: "这个订单已取消，有问题请联系店主。",
    hint_cancelled_owner: "店主取消了这个订单，有问题请联系店主。",
    seeMyOrders: "之后可以在右上角「我的订单」里查看付款状态、改期或取消。",
    changeBy: "{deadline} 前可以改期或取消",
    pickupSpot: "取货地点",
    careTitle: "食用和存放说明",
    careSave: "保存图片",
    careLongPress: "长按图片即可保存到手机",
    careLater: "之后也可以在「我的订单」里再打开。",
    careOpen: "食用和存放说明",
    careGot: "知道了",
    pickupAreaChip: "取货：{area}",
    addrAfterOrder: "下单后显示详细地址和地图",
    openGoogle: "Google 地图",
    openApple: "Apple 地图",
    copyAddr: "复制地址",
    copied: "已复制",
    changeByPaid: "{deadline} 前可以改取货日期",
    pastDeadline: "已过修改截止时间（{deadline}），如需修改请联系店主。",
    paidNoCancel: "已付款的订单不能自己取消，需要取消请联系店主。",
    changeDate: "改取货日期",
    cancelOrder: "取消订单",
    confirmCancel: "确定取消？再点一次",
    chooseNewDate: "选一个新的取货日期",
    noOtherDates: "目前没有其他可选的取货日期。",
    moveTo: "改到 {date}",
    dateChanged: "取货日期已更改",
    orderCancelled: "订单已取消",
    cancelHint: "截单时间是每个取货日之前的周五下午 2 点。",
    E_CUTOFF: "这个取货日期已经截单了，请选别的日期",
    E_PAST_DEADLINE: "已过修改截止时间，如需修改请联系店主",
    E_PAID_NO_CANCEL: "已付款的订单不能自己取消，请联系店主",
    E_NOT_FOUND: "找不到这个订单",
    E_STATUS: "这个订单现在不能修改",
    E_SAME_DATE: "已经是这个取货日期了",
    inCartN: "购物车里有 {n} 份，点按修改数量",
    // 下单失败的提示
    E_CONTACT: "请填写称呼和联系方式",
    E_EMPTY: "纸袋还是空的",
    E_TOO_MANY: "一次下单的商品太多了",
    E_DATE: "这个取货日期已经不能选了，请重新选择",
    E_QTY: "数量不正确",
    E_GONE: "有商品已经下架了，请刷新页面",
    E_INACTIVE: "「{item}」已经下架了",
    E_SOLDOUT: "「{item}」刚刚卖完了",
    E_STOCK: "「{item}」只剩 {n} 份了",
    E_CAPACITY: "{date} 这天只剩 {n} 份名额了",
    E_UNKNOWN: "提交失败，请稍后再试",
    // Bread Break redesign (cover, rows, bag column, printed receipt)
    coverSub: "Fresh baked every week",
    coverMarquee: "Handcrafted bread · Nippn flour · Organic ingredients",
    orderNow: "Order Now",
    menuLabel: "这周的面包",
    soldOut: "卖完啦",
    myBag: "我的纸袋",
    bagEmpty: "纸袋还空着，从左边挑一个吧",
    bagEmptyM: "纸袋还空着，从上面挑一个吧",
    breadsN: "{n} 个面包",
    order: "下单",
    removeItem: "移除{item}",
    oneMore: "再加一个{item}",
    oneLess: "减少一个{item}",
    inBagN: "纸袋里有 {n} 个",
    pickupInfo: "取货信息",
    required: "必填",
    notYet: "先不下单",
    stamp: "已接单",
    again: "再来一袋",
    howTitle: "怎么取货和付款",
    stepPay: "付款",
    stepPickup: "{date} 到取货地点取货",
    stepShow: "报上订单号 #{no} 和称呼",
    addrLater: "取货地址会显示在「我的订单」里",
    viewMap: "在地图上查看",
    totalCaps: "合计",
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
    addToCart: "Add to bag",
    added: "Added to your bag",
    left: "{n} left",
    allInCart: "You already have all remaining stock in your bag",
    cartUpdated: "Stock changed, so your bag was updated",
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
    cart: "Bag",
    stock: "Stock",
    unlimited: "Made to order",
    pcs: "{n} left",
    choose: "Option",
    qty: "Quantity",
    each: "Each",
    details: "Details",
    bannerCta: "Order now",
    bannerLabel: "Featured this week",
    slideN: "Slide {n}",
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
    status_cancelled_owner: "Cancelled by the baker",
    hint_pending: "Your order is confirmed once paid.",
    hint_paid: "Payment received. See you at pickup!",
    hint_done: "Picked up. Thanks for ordering!",
    hint_cancelled: "This order was cancelled. Contact the baker with any questions.",
    hint_cancelled_owner: "The baker cancelled this order. Contact the baker with any questions.",
    seeMyOrders: "You can check payment status, change the date or cancel anytime under “My orders” at the top right.",
    changeBy: "You can change or cancel until {deadline}",
    pickupSpot: "Pickup location",
    careTitle: "How to enjoy & store",
    careSave: "Save image",
    careLongPress: "Press and hold the image to save it",
    careLater: "You can open this again later from “My orders”.",
    careOpen: "How to enjoy & store",
    careGot: "Got it",
    pickupAreaChip: "Pickup: {area}",
    addrAfterOrder: "Full address and map shown after you order",
    openGoogle: "Google Maps",
    openApple: "Apple Maps",
    copyAddr: "Copy address",
    copied: "Copied",
    changeByPaid: "You can change the pickup date until {deadline}",
    pastDeadline: "The change deadline ({deadline}) has passed. Please contact the baker for changes.",
    paidNoCancel: "Paid orders can't be cancelled here. Please contact the baker.",
    changeDate: "Change pickup date",
    cancelOrder: "Cancel order",
    confirmCancel: "Tap again to confirm",
    chooseNewDate: "Choose a new pickup date",
    noOtherDates: "No other pickup dates are open right now.",
    moveTo: "Move to {date}",
    dateChanged: "Pickup date changed",
    orderCancelled: "Order cancelled",
    cancelHint: "Orders close at 2 PM on the Friday before each pickup date.",
    E_CUTOFF: "Orders for this pickup date are closed. Please choose another date.",
    E_PAST_DEADLINE: "The change deadline has passed. Please contact the baker.",
    E_PAID_NO_CANCEL: "Paid orders can't be cancelled here. Please contact the baker.",
    E_NOT_FOUND: "Order not found",
    E_STATUS: "This order can't be changed now",
    E_SAME_DATE: "That's already your pickup date",
    inCartN: "{n} in cart, tap to change",
    E_CONTACT: "Please enter your name and contact info",
    E_EMPTY: "Your bag is empty",
    E_TOO_MANY: "Too many items in one order",
    E_DATE: "That pickup date is no longer available. Please choose another.",
    E_QTY: "Invalid quantity",
    E_GONE: "An item is no longer available. Please refresh the page.",
    E_INACTIVE: "“{item}” is no longer available",
    E_SOLDOUT: "“{item}” just sold out",
    E_STOCK: "Only {n} of “{item}” left",
    E_CAPACITY: "Only {n} spots left on {date}",
    E_UNKNOWN: "Something went wrong. Please try again.",
    // Bread Break redesign (cover, rows, bag column, printed receipt)
    coverSub: "Fresh baked every week",
    coverMarquee: "Handcrafted bread · Nippn flour · Organic ingredients",
    orderNow: "Order Now",
    menuLabel: "This week's breads",
    soldOut: "Sold out",
    myBag: "My bag",
    bagEmpty: "Your bag is empty. Pick a bread to start",
    bagEmptyM: "Your bag is empty. Pick a bread above",
    breadsN: "{n} breads",
    breadsOne: "1 bread",
    order: "Order",
    removeItem: "Remove {item}",
    oneMore: "One more {item}",
    oneLess: "One fewer {item}",
    inBagN: "{n} in your bag",
    pickupInfo: "Pickup details",
    required: "Required",
    notYet: "Not yet",
    stamp: "Order received",
    again: "Order again",
    howTitle: "How to pick up & pay",
    stepPay: "Pay",
    stepPickup: "Come by on {date}",
    stepShow: "Give your order number #{no} and your name",
    addrLater: "The pickup address is in My orders",
    viewMap: "View on map",
    totalCaps: "TOTAL",
  },
};

function detect() {
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "zh") return q;
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "zh") return saved;
  } catch {}
  // Default to Chinese for everyone; customers can switch with the EN button (remembered) or a ?lang=en link
  return "zh";
}

let lang = detect();
// Mark the page language right away too (not only when 中/EN is tapped): CSS uses it for fonts and sizes
document.documentElement.lang = lang === "en" ? "en" : "zh-CN";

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

// 截单时间的文字，例如「12月11日 周五 下午2:00」/「Fri, Dec 11, 2:00 PM」
export function formatDeadline(pickupIso) {
  const d = deadlineDate(pickupIso);
  return lang === "en" ? `${formatDateL(d)}, 2:00 PM` : `${formatDateL(d)} 下午2:00`;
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
