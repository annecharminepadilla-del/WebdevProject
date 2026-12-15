import { buildCorsHeaders, jsonResponse, parseAllowedOrigins } from "./utils/response.js";
import { checkRateLimit, validateChatRequest } from "./utils/validation.js";
import { classifyIntent, INTENTS } from "./services/intentService.js";
import {
  fetchActiveVouchers,
  fetchLiveCatalog,
  searchAndFilterCatalog,
} from "./services/catalogService.js";
import { fetchSalesMetrics } from "./services/orderService.js";
import { VERIFIED_STORE_INFO } from "./services/storeInfoService.js";
import { extractConversationTokens, toGeminiHistory } from "./services/conversationService.js";
import { buildGroundedSystemInstruction, generateGeminiReply } from "./services/geminiService.js";

import { issueAdminToken, verifyAdminRequest } from "./services/adminAuthService.js";
import { ADMIN_INTENTS, classifyAdminIntent } from "./services/adminIntentService.js";
import {
  fetchAdminStoreSnapshot,
  findInventoryForQuery,
  getHighestStockProducts,
  getLowStockProducts,
  getOutOfStockProducts,
  getProductPerformance,
  getRecentOrders,
  getRevenueSummary,
  getSalesByCategory,
  getTopCustomers,
  getTopSellingProducts,
} from "./services/adminAnalyticsService.js";
import { prepareStockAdjustmentProposal } from "./services/adminInventoryService.js";
import { confirmAndExecuteAction, createPendingConfirmation } from "./services/adminActionService.js";
import { toAdminGeminiHistory } from "./services/adminConversationService.js";
import {
  buildAdminSystemInstruction,
  generateAdminGeminiReply,
} from "./services/adminGeminiService.js";

async function handleCustomerChat(request, env, corsHeaders) {
  const validation = await validateChatRequest(request);
  if (!validation.ok) {
    return jsonResponse({ success: false, error: validation.error }, validation.status, corsHeaders);
  }

  const { message, history } = validation;
  const intent = classifyIntent(message, history);

  let catalog = [];
  let catalogVerified = false;
  try {
    catalog = await fetchLiveCatalog(env);
    catalogVerified = true;
  } catch {
    return jsonResponse(
      {
        success: false,
        error: "Trendora AI cannot reach the product catalog right now. Please try again shortly.",
      },
      503,
      corsHeaders
    );
  }

  const needsVouchers =
    intent === INTENTS.VOUCHER_INFO ||
    intent === INTENTS.SALES_PROMOTIONS ||
    intent === INTENTS.CHECKOUT_ASSISTANCE;
  const needsSales =
    intent === INTENTS.BEST_SELLING || intent === INTENTS.POPULAR_PRODUCTS;

  const [vouchers, salesMetrics] = await Promise.all([
    needsVouchers ? fetchActiveVouchers(env) : Promise.resolve([]),
    needsSales
      ? fetchSalesMetrics(env, message)
      : Promise.resolve({ salesVerified: false, hasSalesData: false }),
  ]);

  const contextTokens = extractConversationTokens(history, message);
  const { matchedProducts, showCards } = searchAndFilterCatalog(
    catalog,
    message,
    intent,
    contextTokens
  );

  const storeStats = {
    totalActive: catalog.length,
    inStockCount: catalog.filter((p) => p.availability === "available").length,
    outOfStockCount: catalog.filter((p) => p.availability === "out_of_stock").length,
    lowStockCount: catalog.filter((p) => p.isLowStock).length,
    onSaleCount: catalog.filter((p) => p.hasDiscount).length,
    categories: [...new Set(catalog.map((p) => p.category).filter(Boolean))],
  };

  const compactForPrompt = matchedProducts.map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    description: p.description,
    currentPrice: p.currentPrice,
    originalPrice: p.originalPrice,
    hasDiscount: p.hasDiscount,
    discountPercent: p.discountPercent,
    stock: p.stock,
    availability: p.availability,
    variants: p.variants,
    createdAt: p.createdAt,
  }));

  const systemInstruction = buildGroundedSystemInstruction({
    intent,
    storeStats,
    matchedProducts: compactForPrompt,
    vouchers,
    salesMetrics,
    storeInfo: VERIFIED_STORE_INFO,
  });

  try {
    const reply = await generateGeminiReply(env, {
      systemInstruction,
      historyContents: toGeminiHistory(history),
      userMessage: message,
    });

    const cards = showCards
      ? matchedProducts.slice(0, 4).map((p) => ({
          id: p.id,
          name: p.name,
          brand: p.brand,
          category: p.category,
          currentPrice: p.currentPrice,
          originalPrice: p.originalPrice,
          hasDiscount: p.hasDiscount,
          discountPercent: p.discountPercent,
          stock: p.stock,
          availability: p.availability,
          image: p.image,
        }))
      : [];

    return jsonResponse(
      {
        success: true,
        reply,
        intent,
        products: cards,
        metadata: {
          catalogVerified,
          salesVerified: Boolean(salesMetrics.salesVerified),
          hasSalesData: Boolean(salesMetrics.hasSalesData),
        },
      },
      200,
      corsHeaders
    );
  } catch (err) {
    if (err?.message === "GEMINI_API_KEY_MISSING") {
      console.error("[Trendora AI] Missing GEMINI_API_KEY secret.");
    }
    const status = err?.status === 429 ? 429 : 502;
    const safeMessage =
      status === 429
        ? "Trendora AI is receiving a lot of requests right now. Please try again in a few seconds."
        : "Trendora AI is temporarily unavailable. Please try again in a moment.";
    return jsonResponse({ success: false, error: safeMessage }, status, corsHeaders);
  }
}

async function handleAdminAuth(request, env, corsHeaders) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ success: false, error: "Invalid JSON payload." }, 400, corsHeaders);
  }

  const res = await issueAdminToken(env, {
    identifier: body?.identifier,
    passwordHash: body?.passwordHash,
  });
  if (!res.ok) {
    return jsonResponse({ success: false, error: res.error }, res.status, corsHeaders);
  }
  return jsonResponse({ success: true, token: res.token, admin: res.admin }, 200, corsHeaders);
}

async function handleAdminChat(request, env, corsHeaders) {
  const auth = await verifyAdminRequest(request, env);
  if (!auth.ok) {
    return jsonResponse({ success: false, error: auth.error }, auth.status, corsHeaders);
  }

  const validation = await validateChatRequest(request);
  if (!validation.ok) {
    return jsonResponse({ success: false, error: validation.error }, validation.status, corsHeaders);
  }

  const { message, history } = validation;
  const intent = classifyAdminIntent(message);

  if (intent === ADMIN_INTENTS.UNSUPPORTED_ACTION) {
    return jsonResponse(
      {
        success: true,
        intent,
        reply:
          "That operation is not supported by Trendora Admin AI. For safety, I can only read analytics/inventory and perform confirmed stock adjustments (increase, decrease, or set stock).",
        analytics: null,
        pendingAction: null,
      },
      200,
      corsHeaders
    );
  }

  let snapshot;
  try {
    snapshot = await fetchAdminStoreSnapshot(env);
  } catch {
    return jsonResponse(
      { success: false, error: "Unable to load store database right now." },
      503,
      corsHeaders
    );
  }

  const { products, orders, customers } = snapshot;

  // Handle approved inventory write intents via confirmation workflow
  if (
    intent === ADMIN_INTENTS.INVENTORY_INCREASE ||
    intent === ADMIN_INTENTS.INVENTORY_DECREASE ||
    intent === ADMIN_INTENTS.INVENTORY_SET
  ) {
    const actionMap = {
      [ADMIN_INTENTS.INVENTORY_INCREASE]: "inventory.increase",
      [ADMIN_INTENTS.INVENTORY_DECREASE]: "inventory.decrease",
      [ADMIN_INTENTS.INVENTORY_SET]: "inventory.set",
    };

    const prep = prepareStockAdjustmentProposal(
      message,
      actionMap[intent],
      products,
      history
    );

    if (!prep.ok) {
      return jsonResponse(
        {
          success: true,
          intent,
          reply: prep.error,
          analytics: prep.ambiguous
            ? { type: "table", title: "Matching Products", rows: prep.matches }
            : null,
          pendingAction: null,
        },
        200,
        corsHeaders
      );
    }

    const pendingAction = await createPendingConfirmation(env, auth.admin.id, prep.proposal);
    const deltaText =
      pendingAction.delta >= 0 ? `+${pendingAction.delta}` : `${pendingAction.delta}`;

    return jsonResponse(
      {
        success: true,
        intent,
        reply: `Please confirm this inventory adjustment for ${pendingAction.productName}: Current stock ${pendingAction.currentStock}, Adjustment ${deltaText}, New stock ${pendingAction.newStock}.`,
        analytics: null,
        pendingAction,
      },
      200,
      corsHeaders
    );
  }

  // Deterministic analytics computation
  const revenue = getRevenueSummary(orders);
  const topProducts = getTopSellingProducts(orders, 5);
  const salesByCategory = getSalesByCategory(orders, products);
  const customerStats = getTopCustomers(customers, orders, 5);
  const lowStock = getLowStockProducts(products);
  const outOfStock = getOutOfStockProducts(products);
  const highestStock = getHighestStockProducts(products, 5);
  const recentOrders = getRecentOrders(orders, 5);
  const performance = getProductPerformance(products, orders);

  let analytics = null;
  let analyticsPayload = {
    catalogCount: products.length,
    revenue,
    lowStockCount: lowStock.length,
    outOfStockCount: outOfStock.length,
  };

  if (intent === ADMIN_INTENTS.SALES_TOP_PRODUCTS) {
    analyticsPayload = { topProducts, hasSalesData: revenue.hasSalesData };
    if (topProducts.length) {
      analytics = { type: "top_products", title: "Top-Selling Products", rows: topProducts };
    }
  } else if (intent === ADMIN_INTENTS.SALES_BY_CATEGORY) {
    analyticsPayload = { salesByCategory, hasSalesData: revenue.hasSalesData };
    if (salesByCategory.length) {
      analytics = { type: "sales_by_category", title: "Sales by Category", rows: salesByCategory };
    }
  } else if (intent === ADMIN_INTENTS.SALES_REVENUE) {
    analyticsPayload = { revenue };
    analytics = { type: "revenue_summary", title: "Revenue Summary", summary: revenue };
  } else if (
    intent === ADMIN_INTENTS.CUSTOMERS_TOP ||
    intent === ADMIN_INTENTS.CUSTOMERS_REPEAT ||
    intent === ADMIN_INTENTS.CUSTOMERS_GROWTH
  ) {
    analyticsPayload = { customerStats };
    if (customerStats.topBySpending.length) {
      analytics = { type: "top_customers", title: "Top Customers by Spend", rows: customerStats.topBySpending };
    }
  } else if (intent === ADMIN_INTENTS.INVENTORY_LOW_STOCK) {
    const fewerMatch = message.match(/\bfewer\s+than\s+(\d+)\s+units?\b/i);
    const threshold = fewerMatch ? Math.max(1, Number(fewerMatch[1]) - 1) : 5;
    const matchedLow = getLowStockProducts(products, threshold);
    analyticsPayload = {
      lowStockThreshold: threshold,
      totalLowStock: matchedLow.length,
      lowStockProducts: matchedLow,
    };
    if (matchedLow.length) {
      analytics = {
        type: "inventory_list",
        title: `Low-Stock Products (1–${threshold} units)`,
        rows: matchedLow,
      };
    }
  } else if (intent === ADMIN_INTENTS.INVENTORY_OUT_OF_STOCK) {
    analyticsPayload = {
      totalOutOfStock: outOfStock.length,
      outOfStockProducts: outOfStock,
    };
    if (outOfStock.length) {
      analytics = { type: "inventory_list", title: "Out-of-Stock Products", rows: outOfStock };
    }
  } else if (intent === ADMIN_INTENTS.INVENTORY_HIGHEST_STOCK) {
    const rows = highestStock.map((p) => ({ id: p.id, name: p.name, stock: p.stock, category: p.category, status: "In Stock" }));
    analyticsPayload = { highestStockProducts: rows };
    analytics = { type: "inventory_list", title: "Highest Stock Products", rows };
  } else if (intent === ADMIN_INTENTS.INVENTORY_CHECK) {
    const matched = findInventoryForQuery(products, message);
    analyticsPayload = {
      checkedProducts: matched,
      lowStockProducts: lowStock,
      outOfStockProducts: outOfStock,
    };
    if (matched.length) {
      analytics = { type: "inventory_list", title: "Product Stock Check", rows: matched };
    }
  } else if (intent === ADMIN_INTENTS.ORDERS_RECENT || intent === ADMIN_INTENTS.ORDERS_SUMMARY) {
    analyticsPayload = { revenueSummary: revenue, recentOrders };
    if (recentOrders.length) {
      analytics = { type: "recent_orders", title: "Latest Orders", rows: recentOrders };
    }
  } else if (
    intent === ADMIN_INTENTS.PRODUCTS_PERFORMANCE ||
    intent === ADMIN_INTENTS.PROMOTIONS_INSIGHTS
  ) {
    analyticsPayload = { productPerformance: performance, lowStockProducts: lowStock };
  } else {
    analyticsPayload = {
      revenueSummary: revenue,
      topSellingProducts: topProducts,
      salesByCategory,
      topCustomers: customerStats,
      lowStockThreshold: 5,
      lowStockProducts: lowStock,
      outOfStockProducts: outOfStock,
      highestStockProducts: highestStock.map((p) => ({ id: p.id, name: p.name, stock: p.stock })),
      recentOrders,
      productPerformance: performance,
    };
  }

  try {
    const systemInstruction = buildAdminSystemInstruction({
      intent,
      analyticsPayload,
      pendingConfirmation: null,
    });
    const reply = await generateAdminGeminiReply(env, {
      systemInstruction,
      historyContents: toAdminGeminiHistory(history),
      userMessage: message,
    });

    return jsonResponse(
      {
        success: true,
        intent,
        reply,
        analytics,
        pendingAction: null,
      },
      200,
      corsHeaders
    );
  } catch (err) {
    if (err?.message === "GEMINI_API_KEY_MISSING") {
      console.error("[Trendora Admin AI] Missing GEMINI_API_KEY secret.");
    }
    const status = err?.status === 429 ? 429 : 502;
    const safeMessage =
      status === 429
        ? "Trendora Admin AI is receiving too many requests. Please wait a moment."
        : "Trendora Admin AI is temporarily unavailable. Please try again shortly.";
    return jsonResponse({ success: false, error: safeMessage }, status, corsHeaders);
  }
}

async function handleAdminActionConfirm(request, env, corsHeaders) {
  const auth = await verifyAdminRequest(request, env);
  if (!auth.ok) {
    return jsonResponse({ success: false, error: auth.error }, auth.status, corsHeaders);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ success: false, error: "Invalid JSON payload." }, 400, corsHeaders);
  }

  const token = String(body?.confirmationToken || "").trim();
  if (!token) {
    return jsonResponse({ success: false, error: "Confirmation token is required." }, 400, corsHeaders);
  }

  const res = await confirmAndExecuteAction(env, auth.admin.id, token);
  if (!res.ok) {
    return jsonResponse({ success: false, error: res.error }, res.status || 400, corsHeaders);
  }

  return jsonResponse(
    {
      success: true,
      reply: `Confirmed: "${res.product.name}" stock updated from ${res.product.previousStock} to ${res.product.newStock}.`,
      product: res.product,
      audit: res.audit,
    },
    200,
    corsHeaders
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigins = parseAllowedOrigins(env);
    const corsHeaders = buildCorsHeaders(origin, allowedOrigins);

    if (origin && allowedOrigins.length > 0 && !allowedOrigins.includes(origin)) {
      return jsonResponse({ success: false, error: "Origin not allowed." }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if ((url.pathname === "/api/health" || url.pathname === "/health") && request.method === "GET") {
      return jsonResponse(
        {
          success: true,
          status: "ok",
          service: "trendora-ai-worker",
          timestamp: new Date().toISOString(),
        },
        200,
        corsHeaders
      );
    }

    const clientIp = request.headers.get("CF-Connecting-IP") || "local";
    const allowedByRateLimit = await checkRateLimit(clientIp, env);
    if (!allowedByRateLimit) {
      return jsonResponse(
        { success: false, error: "Too many requests. Please wait a moment and try again." },
        429,
        corsHeaders
      );
    }

    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") {
        return jsonResponse({ success: false, error: "Method not allowed. Use POST." }, 405, corsHeaders);
      }
      return handleCustomerChat(request, env, corsHeaders);
    }

    if (url.pathname === "/api/admin/auth") {
      if (request.method !== "POST") {
        return jsonResponse({ success: false, error: "Method not allowed. Use POST." }, 405, corsHeaders);
      }
      return handleAdminAuth(request, env, corsHeaders);
    }

    if (url.pathname === "/api/admin/chat") {
      if (request.method !== "POST") {
        return jsonResponse({ success: false, error: "Method not allowed. Use POST." }, 405, corsHeaders);
      }
      return handleAdminChat(request, env, corsHeaders);
    }

    if (url.pathname === "/api/admin/actions/confirm") {
      if (request.method !== "POST") {
        return jsonResponse({ success: false, error: "Method not allowed. Use POST." }, 405, corsHeaders);
      }
      return handleAdminActionConfirm(request, env, corsHeaders);
    }

    return jsonResponse({ success: false, error: "Not found." }, 404, corsHeaders);
  },
};
