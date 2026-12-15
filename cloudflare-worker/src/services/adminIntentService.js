export const ADMIN_INTENTS = {
  GREETING: "admin.greeting",
  UNSUPPORTED_ACTION: "admin.unsupported_action",
  INVENTORY_INCREASE: "admin.inventory.increase",
  INVENTORY_DECREASE: "admin.inventory.decrease",
  INVENTORY_SET: "admin.inventory.set",
  INVENTORY_LOW_STOCK: "admin.inventory.low_stock",
  INVENTORY_OUT_OF_STOCK: "admin.inventory.out_of_stock",
  INVENTORY_HIGHEST_STOCK: "admin.inventory.highest_stock",
  INVENTORY_CHECK: "admin.inventory.check",
  SALES_TOP_PRODUCTS: "admin.sales.top_products",
  SALES_REVENUE: "admin.sales.revenue",
  SALES_BY_CATEGORY: "admin.sales.by_category",
  CUSTOMERS_TOP: "admin.customers.top",
  CUSTOMERS_REPEAT: "admin.customers.repeat",
  CUSTOMERS_GROWTH: "admin.customers.growth",
  PRODUCTS_PERFORMANCE: "admin.products.performance",
  ORDERS_SUMMARY: "admin.orders.summary",
  ORDERS_RECENT: "admin.orders.recent",
  PROMOTIONS_INSIGHTS: "admin.promotions.insights",
  GENERAL: "admin.general",
};

export function classifyAdminIntent(message) {
  const lower = String(message || "").trim().toLowerCase();

  if (/^(hi|hello|hey|good\s*(morning|afternoon|evening))\b[!?.]*$/i.test(lower)) {
    return ADMIN_INTENTS.GREETING;
  }

  // Strictly blocked unsupported administrative mutations
  if (
    /\b(delete|remove)\s+(a\s+|the\s+)?(product|category|categories|customer|customers|order|orders|admin|user)\b/i.test(lower) ||
    /\b(create|add|promote|change)\s+(an?\s+)?(admin|administrator|role|password|setting|voucher|promo|promotion)\b/i.test(lower) ||
    /\b(change|update|set)\s+(the\s+)?(price|prices|order\s+status|payment\s+status)\b/i.test(lower) ||
    /\b(cancel\s+order|issue\s+refund|mark\s+.*\s+paid|execute\s+sql|run\s+sql|drop\s+table)\b/i.test(lower)
  ) {
    return ADMIN_INTENTS.UNSUPPORTED_ACTION;
  }

  // Approved inventory write intents
  if (/\b(add|increase|restock|plus|\+)\s+\d+/i.test(lower) || /\b(increase|add)\b.*\bstock\b.*\bby\s+\d+/i.test(lower)) {
    return ADMIN_INTENTS.INVENTORY_INCREASE;
  }
  if (/\b(reduce|decrease|subtract|deduct|remove|minus|\-)\s+\d+/i.test(lower) || /\b(reduce|decrease)\b.*\bstock\b.*\bby\s+\d+/i.test(lower)) {
    return ADMIN_INTENTS.INVENTORY_DECREASE;
  }
  if (/\bset\b.*\bstock\b.*\b(to|=)\s*-?\d+/i.test(lower) || /\bupdate\s+stock\s+to\s+-?\d+/i.test(lower)) {
    return ADMIN_INTENTS.INVENTORY_SET;
  }

  // Inventory monitoring
  if (/\b(out[\s-]+of[\s-]+stock|zero\s+stock|unavailable\s+products?)\b/i.test(lower)) {
    return ADMIN_INTENTS.INVENTORY_OUT_OF_STOCK;
  }
  if (/\b(low[\s-]+stock|need\s+restock(?:ing)?|restock|fewer\s+than\s+\d+\s+units?|running\s+low)\b/i.test(lower)) {
    return ADMIN_INTENTS.INVENTORY_LOW_STOCK;
  }
  if (/\b(highest\s+stock|most\s+stock)\b/i.test(lower)) {
    return ADMIN_INTENTS.INVENTORY_HIGHEST_STOCK;
  }
  if (/\b(current\s+inventory|how\s+many\s+(units|are\s+left)|check\s+.*\s+stock)\b/i.test(lower)) {
    return ADMIN_INTENTS.INVENTORY_CHECK;
  }

  // Customer analytics
  if (/\b(repeat\s+customers?)\b/i.test(lower)) {
    return ADMIN_INTENTS.CUSTOMERS_REPEAT;
  }
  if (/\b(registered\s+this\s+month|purchased\s+this\s+month|customer\s+growth|average\s+customer\s+spending)\b/i.test(lower)) {
    return ADMIN_INTENTS.CUSTOMERS_GROWTH;
  }
  if (/\b(top\s*\d*\s*customers?|who\s+spends\s+the\s+most|most\s+orders|most\s+active\s+customers?|not\s+purchased\s+recently)\b/i.test(lower)) {
    return ADMIN_INTENTS.CUSTOMERS_TOP;
  }

  // Sales analytics
  if (/\b(category|categories)\b.*\b(most\s+sales|highest\s+revenue|most\s+popular|revenue)\b/i.test(lower)) {
    return ADMIN_INTENTS.SALES_BY_CATEGORY;
  }
  if (/\b(revenue|earned|earn|sales\s+trends?|average\s+order\s+value|aov|this\s+month|last\s+month|today)\b/i.test(lower)) {
    return ADMIN_INTENTS.SALES_REVENUE;
  }
  if (/\b(best[\s-]?sell(?:er|ing|s)?|sells?\s+the\s+most|most\s+sold|highest\s+sales|top[\s-]?sell(?:er|ing|s)?)\b/i.test(lower)) {
    return ADMIN_INTENTS.SALES_TOP_PRODUCTS;
  }

  // Orders monitoring
  if (/\b(latest\s+orders?|recent\s+orders?)\b/i.test(lower)) {
    return ADMIN_INTENTS.ORDERS_RECENT;
  }
  if (/\b(orders?|pending|completed|cancelled|delayed)\b/i.test(lower)) {
    return ADMIN_INTENTS.ORDERS_SUMMARY;
  }

  // Product performance & promotions
  if (/\b(on\s+sale|promotions?|about\s+to\s+expire|benefit\s+from\s+a\s+promotion|do\s+not\s+have\s+a\s+promotion)\b/i.test(lower)) {
    return ADMIN_INTENTS.PROMOTIONS_INSIGHTS;
  }
  if (/\b(not\s+selling|lowest\s+sales|brands?\s+perform|high\s+inventory|strong\s+sales|promote)\b/i.test(lower)) {
    return ADMIN_INTENTS.PRODUCTS_PERFORMANCE;
  }

  return ADMIN_INTENTS.GENERAL;
}
