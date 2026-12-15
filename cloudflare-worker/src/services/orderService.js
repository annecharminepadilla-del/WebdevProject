const FETCH_TIMEOUT_MS = 6_000;
const EXCLUDED_ORDER_STATUSES = new Set(["cancelled", "failed"]);

export async function fetchSalesMetrics(env, message = "") {
  const baseUrl = String(env?.PRODUCT_API_URL || "").replace(/\/+$/, "");
  if (!baseUrl) {
    return { salesVerified: false, hasSalesData: false, reason: "Order API URL is not configured." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl}/orders`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { salesVerified: false, hasSalesData: false, reason: `Order API returned ${res.status}.` };
    }

    const orders = await res.json();
    if (!Array.isArray(orders)) {
      return { salesVerified: true, hasSalesData: false, totalValidOrders: 0, topProducts: [], topBrands: [] };
    }

    const wantsThisMonth = /\b(this\s+month|current\s+month|monthly)\b/i.test(message);
    const now = new Date();
    const validOrders = orders.filter((o) => {
      if (!o || EXCLUDED_ORDER_STATUSES.has(o.status)) return false;
      if (wantsThisMonth && o.createdAt) {
        const d = new Date(o.createdAt);
        return d.getUTCFullYear() === now.getUTCFullYear() && d.getUTCMonth() === now.getUTCMonth();
      }
      return true;
    });

    const byProduct = new Map();
    const byBrand = new Map();

    for (const order of validOrders) {
      if (!Array.isArray(order.items)) continue;
      for (const item of order.items) {
        const qty = Math.max(0, Number(item.quantity) || 0);
        if (qty <= 0) continue;

        const pid = String(item.productId || item.name || "");
        const prev = byProduct.get(pid) || {
          productId: pid,
          name: item.name || "Unknown",
          brand: item.brand || "",
          unitsSold: 0,
          orderCount: 0,
        };
        prev.unitsSold += qty;
        prev.orderCount += 1;
        byProduct.set(pid, prev);

        if (item.brand) {
          const bPrev = byBrand.get(item.brand) || { brand: item.brand, unitsSold: 0, orderCount: 0 };
          bPrev.unitsSold += qty;
          bPrev.orderCount += 1;
          byBrand.set(item.brand, bPrev);
        }
      }
    }

    const topProducts = [...byProduct.values()].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 5);
    const topBrands = [...byBrand.values()].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 5);

    return {
      salesVerified: true,
      hasSalesData: topProducts.length > 0,
      timeframe: wantsThisMonth ? "this_month" : "all_time",
      totalValidOrders: validOrders.length,
      topProducts,
      topBrands,
    };
  } catch {
    return { salesVerified: false, hasSalesData: false, reason: "Order API is currently unreachable." };
  } finally {
    clearTimeout(timer);
  }
}
