import { normalizeCatalogProduct } from "./catalogService.js";

const FETCH_TIMEOUT_MS = 6_000;
const LOW_STOCK_THRESHOLD = 5;
const EXCLUDED_SALES_STATUSES = new Set(["cancelled", "failed"]);

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`API ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAdminStoreSnapshot(env) {
  const baseUrl = String(env?.PRODUCT_API_URL || "").replace(/\/+$/, "");
  const [rawProducts, rawOrders, rawUsers] = await Promise.all([
    fetchJson(`${baseUrl}/products`),
    fetchJson(`${baseUrl}/orders`).catch(() => []),
    fetchJson(`${baseUrl}/users`).catch(() => []),
  ]);

  const nowMs = Date.now();
  const products = Array.isArray(rawProducts)
    ? rawProducts.map((p) => ({
        ...normalizeCatalogProduct(p, nowMs),
        status: p.status === "inactive" ? "inactive" : "active",
      }))
    : [];

  const orders = Array.isArray(rawOrders) ? rawOrders : [];

  // Strip all credentials/tokens immediately
  const customers = Array.isArray(rawUsers)
    ? rawUsers
        .filter((u) => u && u.role === "customer")
        .map((u) => ({
          id: String(u.id),
          fullName: String(u.fullName || "Customer"),
          createdAt: u.createdAt || null,
          status: u.status || "active",
        }))
    : [];

  return { products, orders, customers };
}

export function getRevenueSummary(orders = []) {
  const now = new Date();
  const todayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const thisMonthYear = now.getUTCFullYear();
  const thisMonthIdx = now.getUTCMonth();
  const lastMonthDate = new Date(Date.UTC(thisMonthYear, thisMonthIdx - 1, 1));
  const lastMonthYear = lastMonthDate.getUTCFullYear();
  const lastMonthIdx = lastMonthDate.getUTCMonth();

  const validOrders = orders.filter((o) => o && !EXCLUDED_SALES_STATUSES.has(o.status));
  const completedOrders = orders.filter((o) => o?.status === "delivered");
  const pendingOrders = orders.filter((o) => o?.status === "pending");
  const cancelledOrders = orders.filter((o) => o?.status === "cancelled");
  const failedOrders = orders.filter((o) => o?.status === "failed");

  const sumRevenue = (list) =>
    list.reduce((sum, o) => sum + (Number(o?.pricing?.total) || 0), 0);

  const thisMonthOrders = validOrders.filter((o) => {
    const d = new Date(o.createdAt);
    return d.getUTCFullYear() === thisMonthYear && d.getUTCMonth() === thisMonthIdx;
  });

  const lastMonthOrders = validOrders.filter((o) => {
    const d = new Date(o.createdAt);
    return d.getUTCFullYear() === lastMonthYear && d.getUTCMonth() === lastMonthIdx;
  });

  const todayOrders = validOrders.filter((o) => Date.parse(o.createdAt) >= todayStart);
  const grossSalesAllTime = sumRevenue(validOrders);

  return {
    hasSalesData: validOrders.length > 0,
    includedStatuses: "All non-cancelled, non-failed orders (pending through delivered)",
    totalOrders: orders.length,
    validOrderCount: validOrders.length,
    completedCount: completedOrders.length,
    pendingCount: pendingOrders.length,
    cancelledCount: cancelledOrders.length,
    failedCount: failedOrders.length,
    grossSalesAllTime,
    completedRevenue: sumRevenue(completedOrders),
    thisMonthRevenue: sumRevenue(thisMonthOrders),
    lastMonthRevenue: sumRevenue(lastMonthOrders),
    todayRevenue: sumRevenue(todayOrders),
    averageOrderValue: validOrders.length > 0 ? grossSalesAllTime / validOrders.length : 0,
  };
}

export function getTopSellingProducts(orders = [], limit = 5) {
  const validOrders = orders.filter((o) => o && !EXCLUDED_SALES_STATUSES.has(o.status));
  const map = new Map();

  for (const o of validOrders) {
    if (!Array.isArray(o.items)) continue;
    const seenInOrder = new Set();
    for (const item of o.items) {
      const pid = String(item.productId || item.name);
      const qty = Math.max(0, Number(item.quantity) || 0);
      const rev = Number(item.subtotal) || (Number(item.unitPrice) || 0) * qty;
      const entry = map.get(pid) || {
        productId: pid,
        name: item.name || "Unknown",
        brand: item.brand || "",
        unitsSold: 0,
        orderCount: 0,
        revenue: 0,
      };
      entry.unitsSold += qty;
      entry.revenue += rev;
      if (!seenInOrder.has(pid)) {
        entry.orderCount += 1;
        seenInOrder.add(pid);
      }
      map.set(pid, entry);
    }
  }

  return [...map.values()].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, limit);
}

export function getSalesByCategory(orders = [], products = []) {
  const validOrders = orders.filter((o) => o && !EXCLUDED_SALES_STATUSES.has(o.status));
  const catByProdId = new Map(products.map((p) => [p.id, p.category]));
  const map = new Map();

  for (const o of validOrders) {
    if (!Array.isArray(o.items)) continue;
    for (const item of o.items) {
      const cat = catByProdId.get(String(item.productId)) || "Uncategorized";
      const qty = Math.max(0, Number(item.quantity) || 0);
      const rev = Number(item.subtotal) || (Number(item.unitPrice) || 0) * qty;
      const prev = map.get(cat) || { category: cat, unitsSold: 0, revenue: 0 };
      prev.unitsSold += qty;
      prev.revenue += rev;
      map.set(cat, prev);
    }
  }

  return [...map.values()].sort((a, b) => b.revenue - a.revenue);
}

export function getTopCustomers(customers = [], orders = [], limit = 5) {
  const validOrders = orders.filter((o) => o && !EXCLUDED_SALES_STATUSES.has(o.status));
  const byCustomer = new Map();

  for (const c of customers) {
    byCustomer.set(c.id, {
      customerId: c.id,
      name: c.fullName,
      registeredAt: c.createdAt,
      orderCount: 0,
      totalSpent: 0,
      unitsPurchased: 0,
      lastOrderAt: null,
    });
  }

  for (const o of validOrders) {
    const cid = String(o.customerId || "");
    const existing = byCustomer.get(cid);
    if (!existing) continue;
    existing.orderCount += 1;
    existing.totalSpent += Number(o?.pricing?.total) || 0;
    const units = Array.isArray(o.items)
      ? o.items.reduce((s, i) => s + (Number(i.quantity) || 0), 0)
      : 0;
    existing.unitsPurchased += units;
    if (!existing.lastOrderAt || Date.parse(o.createdAt) > Date.parse(existing.lastOrderAt)) {
      existing.lastOrderAt = o.createdAt;
    }
  }

  const all = [...byCustomer.values()];
  return {
    totalCustomers: customers.length,
    topBySpending: [...all].filter((c) => c.totalSpent > 0).sort((a, b) => b.totalSpent - a.totalSpent).slice(0, limit),
    topByOrders: [...all].filter((c) => c.orderCount > 0).sort((a, b) => b.orderCount - a.orderCount).slice(0, limit),
    repeatCustomers: all.filter((c) => c.orderCount > 1),
  };
}

export function getLowStockProducts(products = [], threshold = LOW_STOCK_THRESHOLD) {
  const rows = [];
  for (const p of products) {
    if (!p || p.status === "inactive") continue;
    if (Array.isArray(p.variants) && p.variants.length > 0) {
      for (const v of p.variants) {
        const vStock = v.stock !== null && v.stock !== undefined ? Number(v.stock) : null;
        if (vStock !== null && Number.isFinite(vStock) && vStock > 0 && vStock <= threshold) {
          const label = Object.values(v.attributes || {}).filter(Boolean).join(" / ");
          rows.push({
            id: p.id,
            name: label ? `${p.name} (${label})` : p.name,
            productName: p.name,
            variantLabel: label,
            category: p.category,
            stock: vStock,
            status: "Low Stock",
          });
        }
      }
    } else if (p.stock !== null && Number.isFinite(p.stock) && p.stock > 0 && p.stock <= threshold) {
      rows.push({
        id: p.id,
        name: p.name,
        productName: p.name,
        variantLabel: "",
        category: p.category,
        stock: p.stock,
        status: "Low Stock",
      });
    }
  }
  return rows.sort((a, b) => a.stock - b.stock);
}

export function getOutOfStockProducts(products = []) {
  const rows = [];
  for (const p of products) {
    if (!p || p.status === "inactive") continue;
    if (Array.isArray(p.variants) && p.variants.length > 0) {
      for (const v of p.variants) {
        const vStock = v.stock !== null && v.stock !== undefined ? Number(v.stock) : null;
        if (vStock === 0) {
          const label = Object.values(v.attributes || {}).filter(Boolean).join(" / ");
          rows.push({
            id: p.id,
            name: label ? `${p.name} (${label})` : p.name,
            productName: p.name,
            variantLabel: label,
            category: p.category,
            stock: 0,
            status: "Out of Stock",
          });
        }
      }
    } else if (p.stock === 0) {
      rows.push({
        id: p.id,
        name: p.name,
        productName: p.name,
        variantLabel: "",
        category: p.category,
        stock: 0,
        status: "Out of Stock",
      });
    }
  }
  return rows;
}

export function findInventoryForQuery(products = [], message = "") {
  const q = String(message || "")
    .toLowerCase()
    .replace(/\b(check|current|inventory|stock|of|for|how|many|units|are|left|is|the|what)\b/gi, " ")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!q) return [];
  const tokens = q.split(" ").filter((t) => t.length >= 2);
  if (!tokens.length) return [];

  return products
    .filter((p) => p && p.status !== "inactive")
    .filter((p) => {
      const hay = `${p.name} ${p.brand} ${p.category}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    })
    .map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      stock: p.stock,
      status: p.stock === 0 ? "Out of Stock" : p.stock <= LOW_STOCK_THRESHOLD ? "Low Stock" : "In Stock",
      variants: p.variants || [],
    }));
}

export function getHighestStockProducts(products = [], limit = 5) {
  return products
    .filter((p) => p.status !== "inactive" && p.stock !== null)
    .sort((a, b) => b.stock - a.stock)
    .slice(0, limit);
}

export function getRecentOrders(orders = [], limit = 5) {
  return [...orders]
    .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0))
    .slice(0, limit)
    .map((o) => ({
      orderNumber: o.orderNumber,
      customerName: o.customerName || "Customer",
      status: o.status,
      total: Number(o?.pricing?.total) || 0,
      createdAt: o.createdAt,
    }));
}

export function getProductPerformance(products = [], orders = []) {
  const topSold = getTopSellingProducts(orders, products.length);
  const soldById = new Map(topSold.map((s) => [s.productId, s.unitsSold]));

  const active = products.filter((p) => p.status !== "inactive");
  const strongSalesLowStock = active
    .filter((p) => (soldById.get(p.id) || 0) > 0 && p.stock !== null && p.stock <= LOW_STOCK_THRESHOLD)
    .map((p) => ({ name: p.name, stock: p.stock, unitsSold: soldById.get(p.id) || 0 }));

  const highStockLowSales = active
    .filter((p) => p.stock !== null && p.stock >= 15 && (soldById.get(p.id) || 0) === 0)
    .map((p) => ({ name: p.name, stock: p.stock, unitsSold: 0 }));

  return {
    hasSalesData: topSold.length > 0,
    strongSalesLowStock,
    highStockLowSales: highStockLowSales.slice(0, 6),
    onSaleProducts: active.filter((p) => p.hasDiscount).map((p) => ({
      name: p.name,
      currentPrice: p.currentPrice,
      originalPrice: p.originalPrice,
      discountPercent: p.discountPercent,
      endsAt: p.promotionEndsAt,
    })),
    notOnSaleCount: active.filter((p) => !p.hasDiscount).length,
  };
}
