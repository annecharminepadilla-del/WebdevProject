import { INTENTS } from "./intentService.js";

const FETCH_TIMEOUT_MS = 6_000;
const LOW_STOCK_THRESHOLD = 5;

const STOP_WORDS = new Set([
  "the", "for", "and", "with", "what", "are", "show", "me", "products", "product",
  "under", "below", "recommend", "suggest", "find", "help", "compare", "available",
  "stock", "sale", "latest", "do", "you", "have", "sell", "is", "this", "that",
  "item", "items", "can", "please", "any", "from", "something", "good", "cheapest",
  "most", "expensive", "which", "one", "how", "many", "units", "left", "alternative",
  "similar", "buy", "in", "on", "of", "to", "a", "an", "my", "your", "there",
]);

function isPromotionActive(product, nowMs = Date.now()) {
  const promo = product?.promotion;
  if (!promo || promo.enabled !== true) return false;
  const startMs = promo.startsAt ? Date.parse(promo.startsAt) : NaN;
  const endMs = promo.endsAt ? Date.parse(promo.endsAt) : NaN;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  return nowMs >= startMs && nowMs <= endMs;
}

export function normalizeCatalogProduct(p, nowMs = Date.now()) {
  const basePrice = Number(p?.price);
  const validBase = Number.isFinite(basePrice) && basePrice > 0 ? basePrice : 0;
  const activePromo = isPromotionActive(p, nowMs);
  const promoPrice = Number(p?.promotion?.promoPrice);
  const hasDiscount = activePromo && Number.isFinite(promoPrice) && promoPrice > 0 && promoPrice < validBase;

  const currentPrice = hasDiscount ? promoPrice : validBase;
  const originalPrice = hasDiscount ? validBase : null;
  const discountPercent = hasDiscount ? Math.round(((validBase - promoPrice) / validBase) * 100) : 0;
  const savings = hasDiscount ? validBase - promoPrice : 0;

  const hasStockField = p?.stock !== undefined && p?.stock !== null && p?.stock !== "" && Number.isFinite(Number(p.stock));
  const stockQty = hasStockField ? Math.max(0, Number(p.stock)) : null;
  const availability = !hasStockField ? "unverified" : stockQty > 0 ? "available" : "out_of_stock";

  const variants = Array.isArray(p?.variants)
    ? p.variants.map((v) => ({
        attributes: v.attributes || {},
        stock: Number.isFinite(Number(v.stock)) ? Math.max(0, Number(v.stock)) : null,
      }))
    : [];

  return {
    id: String(p.id),
    sku: String(p.sku || "").trim(),
    name: String(p.name || "").trim(),
    brand: String(p.brand || "").trim(),
    category: String(p.category || "").trim(),
    description: String(p.description || "").trim(),
    currentPrice,
    originalPrice,
    hasDiscount,
    discountPercent,
    savings,
    promotionType: hasDiscount ? p.promotion?.type || "regular" : null,
    promotionEndsAt: hasDiscount ? p.promotion?.endsAt || null : null,
    stock: stockQty,
    availability,
    isLowStock: stockQty !== null && stockQty > 0 && stockQty <= LOW_STOCK_THRESHOLD,
    image: String(p.image || "").trim(),
    images: Array.isArray(p.images) ? p.images : p.image ? [p.image] : [],
    rating: Number.isFinite(Number(p.rating)) ? Number(p.rating) : null,
    createdAt: p.createdAt || null,
    variants,
  };
}

async function fetchJsonWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`API returned ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveCatalog(env) {
  const baseUrl = String(env?.PRODUCT_API_URL || "").replace(/\/+$/, "");
  if (!baseUrl) throw new Error("PRODUCT_API_URL is not configured.");
  const raw = await fetchJsonWithTimeout(`${baseUrl}/products`);
  if (!Array.isArray(raw)) return [];
  const nowMs = Date.now();
  return raw.filter((p) => p && p.status !== "inactive").map((p) => normalizeCatalogProduct(p, nowMs));
}

export async function fetchActiveVouchers(env) {
  const baseUrl = String(env?.PRODUCT_API_URL || "").replace(/\/+$/, "");
  if (!baseUrl) return [];
  try {
    const raw = await fetchJsonWithTimeout(`${baseUrl}/vouchers`);
    if (!Array.isArray(raw)) return [];
    const nowMs = Date.now();
    return raw
      .filter((v) => {
        const endMs = v?.expiresAt ? Date.parse(v.expiresAt) : NaN;
        return !Number.isFinite(endMs) || nowMs <= endMs;
      })
      .map((v) => ({
        code: v.code,
        title: v.title,
        description: v.description,
        type: v.type,
        value: v.value,
        maxDiscount: v.maxDiscount,
        minOrder: v.minOrder,
        combinableWithPromos: Boolean(v.combinableWithPromos),
        singleUse: Boolean(v.singleUse),
        expiresAt: v.expiresAt,
      }));
  } catch {
    return [];
  }
}

function extractTokens(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/(?:under|below|less than|max|budget|<=?)\s*(?:₱|php|p)?\s*[\d,]+/gi, " ")
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !/^\d+$/.test(t) && !STOP_WORDS.has(t));
}

function scoreProduct(product, tokens) {
  const name = product.name.toLowerCase();
  const brand = product.brand.toLowerCase();
  const category = product.category.toLowerCase();
  const desc = product.description.toLowerCase();
  const hay = `${name} ${brand} ${category} ${desc}`;

  let score = 0;
  for (const tok of tokens) {
    if (name.includes(tok)) score += 5;
    else if (brand.includes(tok) || category.includes(tok)) score += 4;
    else if (hay.includes(tok)) score += 2;
  }
  return score;
}

export function searchAndFilterCatalog(catalog, message, intent, contextTokens = []) {
  const lower = String(message || "").toLowerCase();
  const budgetMatch = lower.match(/(?:under|below|less than|max|budget|<=?)\s*(?:₱|php|p)?\s*([\d,]+)/i);
  const maxBudget = budgetMatch ? Number(budgetMatch[1].replace(/,/g, "")) : null;

  // Non-product intents should not attach arbitrary product cards
  const nonProductIntents = new Set([
    INTENTS.GREETING,
    INTENTS.OUT_OF_SCOPE,
    INTENTS.CART_ASSISTANCE,
    INTENTS.CHECKOUT_ASSISTANCE,
    INTENTS.ORDER_TRACKING,
    INTENTS.ORDER_STATUS,
    INTENTS.ORDER_CANCELLATION,
    INTENTS.PAYMENT_INFO,
    INTENTS.SHIPPING_INFO,
    INTENTS.DELIVERY_INFO,
    INTENTS.RETURN_REFUND,
    INTENTS.ACCOUNT_ASSISTANCE,
    INTENTS.CUSTOMER_SUPPORT,
    INTENTS.STORE_INFO,
    INTENTS.VOUCHER_INFO,
    INTENTS.BEST_SELLING,
    INTENTS.POPULAR_PRODUCTS,
  ]);
  if (nonProductIntents.has(intent)) {
    return { matchedProducts: [], showCards: false };
  }

  if (intent === INTENTS.OUT_OF_STOCK) {
    const out = catalog.filter((p) => p.availability === "out_of_stock");
    return { matchedProducts: out.slice(0, 8), showCards: out.length > 0 };
  }

  if (intent === INTENTS.LOW_STOCK) {
    const low = catalog.filter((p) => p.isLowStock).sort((a, b) => a.stock - b.stock);
    return { matchedProducts: low.slice(0, 8), showCards: low.length > 0 };
  }

  if (intent === INTENTS.SALES_PROMOTIONS) {
    let onSale = catalog.filter((p) => p.hasDiscount);
    if (/\b(cheapest|lowest)\b/i.test(lower)) {
      onSale.sort((a, b) => a.currentPrice - b.currentPrice);
    } else {
      onSale.sort((a, b) => b.discountPercent - a.discountPercent);
    }
    return { matchedProducts: onSale.slice(0, 8), showCards: onSale.length > 0 };
  }

  let pool = catalog;
  if (Number.isFinite(maxBudget) && maxBudget > 0) {
    pool = pool.filter((p) => p.currentPrice > 0 && p.currentPrice <= maxBudget && p.availability === "available");
  }

  const directTokens = extractTokens(message);
  const effectiveTokens = directTokens.length > 0 ? directTokens : contextTokens;

  if (intent === INTENTS.PRICE_COMPARISON && effectiveTokens.length === 0) {
    const avail = pool.filter((p) => p.availability === "available" && p.currentPrice > 0);
    if (/\b(most\s+expensive|highest\s+price)\b/i.test(lower)) {
      avail.sort((a, b) => b.currentPrice - a.currentPrice);
    } else {
      avail.sort((a, b) => a.currentPrice - b.currentPrice);
    }
    return { matchedProducts: avail.slice(0, 4), showCards: avail.length > 0 };
  }

  if (/\b(latest|new|newest|recent|arrivals)\b/i.test(lower)) {
    const latest = [...pool]
      .filter((p) => p.availability === "available")
      .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
    return { matchedProducts: latest.slice(0, 4), showCards: latest.length > 0 };
  }

  // Broad browse queries ("what products do you sell", "show me available products")
  const isBroadBrowse =
    /\b(what\s+products\s+do\s+you\s+sell|all\s+products|show\s+me\s+available\s+products|which\s+products\s+are\s+available|currently\s+in\s+stock|help\s+me\s+find\s+a\s+product)\b/i.test(
      lower
    ) && effectiveTokens.length === 0;

  if (isBroadBrowse) {
    const avail = pool.filter((p) => p.availability === "available");
    return { matchedProducts: avail.slice(0, 6), showCards: avail.length > 0 };
  }

  // Budget-only query ("recommend something under 2000")
  if (Number.isFinite(maxBudget) && maxBudget > 0 && effectiveTokens.length === 0) {
    const sorted = [...pool].sort((a, b) => a.currentPrice - b.currentPrice);
    return { matchedProducts: sorted.slice(0, 6), showCards: sorted.length > 0 };
  }

  // Persona/occasion recommendation hints ("gift", "students")
  let personaTokens = [...effectiveTokens];
  if (/\b(student|students|school|study)\b/i.test(lower)) {
    personaTokens.push("backpack", "headphones", "watch", "wallet", "polo");
  }
  if (/\b(gift|present)\b/i.test(lower)) {
    personaTokens.push("watch", "headphones", "wallet", "jacket", "bag");
  }

  if (personaTokens.length === 0) {
    return { matchedProducts: [], showCards: false };
  }

  const scored = pool
    .map((p) => ({ product: p, score: scoreProduct(p, personaTokens) }))
    .filter((entry) => entry.score > 0);

  if (/\b(cheapest|lowest)\b/i.test(lower)) {
    scored.sort((a, b) => a.product.currentPrice - b.product.currentPrice);
  } else if (/\b(most\s+expensive|highest)\b/i.test(lower)) {
    scored.sort((a, b) => b.product.currentPrice - a.product.currentPrice);
  } else {
    scored.sort((a, b) => b.score - a.score || (b.product.rating || 0) - (a.product.rating || 0));
  }

  // Return strictly matched items ONLY — empty array when nothing matches!
  const results = scored.map((s) => s.product).slice(0, 8);
  return { matchedProducts: results, showCards: results.length > 0 };
}
