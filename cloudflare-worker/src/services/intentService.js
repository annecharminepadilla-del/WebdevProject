export const INTENTS = {
  GREETING: "greeting",
  OUT_OF_SCOPE: "out_of_scope",
  BEST_SELLING: "best_selling_products",
  POPULAR_PRODUCTS: "popular_products",
  VOUCHER_INFO: "voucher_information",
  SALES_PROMOTIONS: "sales_and_promotions",
  OUT_OF_STOCK: "out_of_stock",
  LOW_STOCK: "low_stock",
  PRODUCT_AVAILABILITY: "product_availability",
  PRODUCT_COMPARISON: "product_comparison",
  PRICE_COMPARISON: "price_comparison",
  PRODUCT_RECOMMENDATION: "product_recommendation",
  PRODUCT_SEARCH: "product_search",
  PRODUCT_DETAILS: "product_details",
  CART_ASSISTANCE: "cart_assistance",
  CHECKOUT_ASSISTANCE: "checkout_assistance",
  ORDER_CANCELLATION: "order_cancellation",
  ORDER_TRACKING: "order_tracking",
  ORDER_STATUS: "order_status",
  PAYMENT_INFO: "payment_information",
  SHIPPING_INFO: "shipping_information",
  DELIVERY_INFO: "delivery_information",
  RETURN_REFUND: "return_and_refund",
  ACCOUNT_ASSISTANCE: "account_assistance",
  CUSTOMER_SUPPORT: "customer_support",
  STORE_INFO: "store_information",
  CLARIFICATION: "clarification",
};

const OUT_OF_SCOPE_PATTERNS = [
  /\b(write|compose|create)\s+(a\s+)?(poem|story|essay|song|haiku|letter)\b/i,
  /\b(weather|forecast|temperature|rain\s+today)\b/i,
  /\b(president|election|politics|government|senate|congress)\b/i,
  /\b(python|javascript|java|c\+\+|html|css|sql|react|programming|code|debug|algorithm)\b/i,
  /\b(solve|calculate|integral|derivative|algebra|geometry|homework|math\s+problem)\b/i,
  /\b(latest\s+news|world\s+news|sports\s+score|movie\s+review|celebrity)\b/i,
];

const SHOPPING_CONTEXT_HINTS =
  /\b(trendora|shop|store|buy|purchase|product|item|price|deal|sale|discount|voucher|promo|cart|checkout|order|ship|deliver|pay|cod|refund|return|stock|available|brand|category|headphone|shoe|polo|jacket|jean|watch|wallet|backpack|bag|gaming|gta|gadget|iphone|samsung)\b/i;

export function classifyIntent(message, history = []) {
  const q = String(message || "").trim();
  const lower = q.toLowerCase();

  if (/^(hi|hello|hey|good\s*(morning|afternoon|evening)|kumusta|yo)\b[!?.]*$/i.test(lower)) {
    return INTENTS.GREETING;
  }

  // Explicit out-of-scope check (unless anchored to Trendora shopping)
  if (OUT_OF_SCOPE_PATTERNS.some((re) => re.test(lower)) && !SHOPPING_CONTEXT_HINTS.test(lower)) {
    return INTENTS.OUT_OF_SCOPE;
  }

  // Sales & popularity
  if (/\b(best[\s-]?sell(?:er|ing|s)?|top[\s-]?sell(?:er|ing|s)?|most\s+sold|most\s+purchased|highest\s+sales|sells?\s+the\s+most|what\s+brand\s+sells(?:\s+the\s+most)?)\b/i.test(lower)) {
    return INTENTS.BEST_SELLING;
  }
  if (/\b(popular|people\s+usually\s+buy|trending\s+products?)\b/i.test(lower)) {
    return INTENTS.POPULAR_PRODUCTS;
  }

  // Vouchers & Promotions
  if (/\b(voucher|vouchers|coupon|promo\s*code|discount\s*code)\b/i.test(lower)) {
    return INTENTS.VOUCHER_INFO;
  }
  if (/\b(on\s+sale|sale|discount|discounted|biggest\s+discount|save|ongoing\s+promo|promotions?|flash\s+deal|clearance)\b/i.test(lower)) {
    return INTENTS.SALES_PROMOTIONS;
  }

  // Orders & Cancellation
  if (/\b(cancel\s+(my\s+)?order|order\s+cancel)\b/i.test(lower)) {
    return INTENTS.ORDER_CANCELLATION;
  }
  if (/\b(where\s+is\s+my\s+order|track\s+(my\s+)?order|order\s+tracking|hasn'?t\s+my\s+order\s+arrived|previous\s+orders?|order\s+history)\b/i.test(lower)) {
    return INTENTS.ORDER_TRACKING;
  }
  if (/\b(order\s+status|order\s+confirmed|being\s+processed|status\s+mean)\b/i.test(lower)) {
    return INTENTS.ORDER_STATUS;
  }

  // Cart & Checkout
  if (/\b(cart|add\s+to\s+cart|remove\s+.*\s+cart|change\s+.*\s+quantity)\b/i.test(lower)) {
    return INTENTS.CART_ASSISTANCE;
  }
  if (/\b(check\s*out|checkout|after\s+checkout|purchase\s+multiple)\b/i.test(lower)) {
    return INTENTS.CHECKOUT_ASSISTANCE;
  }

  // Payment, Shipping, Delivery, Returns, Support, Account
  if (/\b(pay|payment|cash\s+on\s+delivery|cod|e-?wallet|bank\s+transfer|card)\b/i.test(lower)) {
    return INTENTS.PAYMENT_INFO;
  }
  if (/\b(deliver|delivery|same[\s-]?day|how\s+long|arrives?|change\s+my\s+delivery\s+address)\b/i.test(lower)) {
    return INTENTS.DELIVERY_INFO;
  }
  if (/\b(ship|shipping)\b/i.test(lower)) {
    return INTENTS.SHIPPING_INFO;
  }
  if (/\b(return|refund|exchange|damaged|incomplete)\b/i.test(lower)) {
    return INTENTS.RETURN_REFUND;
  }
  if (/\b(create\s+an\s+account|register|sign\s*up|log\s*in|sign\s*in|password|profile|account)\b/i.test(lower)) {
    return INTENTS.ACCOUNT_ASSISTANCE;
  }
  if (/\b(customer\s+support|contact\s+support|help\s+desk|agent)\b/i.test(lower)) {
    return INTENTS.CUSTOMER_SUPPORT;
  }

  // Inventory & Availability
  if (/\b(out\s+of\s+stock|unavailable|sold\s+out|restock|available\s+again)\b/i.test(lower)) {
    return INTENTS.OUT_OF_STOCK;
  }
  if (/\b(low\s+stock|running\s+low|few\s+left)\b/i.test(lower)) {
    return INTENTS.LOW_STOCK;
  }
  if (/\b(available|in\s+stock|how\s+many\s+(units|left)|availability)\b/i.test(lower)) {
    return INTENTS.PRODUCT_AVAILABILITY;
  }

  // Comparisons & Price queries
  if (/\b(compare|vs\.?|versus|difference\s+between|better)\b/i.test(lower)) {
    return INTENTS.PRODUCT_COMPARISON;
  }
  if (/\b(cheapest|lowest\s+price|most\s+expensive|highest\s+price|which\s+one\s+is\s+cheaper)\b/i.test(lower)) {
    return INTENTS.PRICE_COMPARISON;
  }

  // Recommendations & Search
  if (/\b(recommend|suggest|alternative|similar|gift|student|students|under|below|budget)\b/i.test(lower)) {
    return INTENTS.PRODUCT_RECOMMENDATION;
  }
  if (/\b(what\s+products\s+do\s+you\s+sell|show\s+me|latest|newest|new\s+arrivals|do\s+you\s+have|find|search|looking\s+for)\b/i.test(lower)) {
    return INTENTS.PRODUCT_SEARCH;
  }

  // Store info or follow-up clarification
  if (/\b(trendora|about\s+the\s+store|store\s+info|save\s+a\s+product|wishlist)\b/i.test(lower)) {
    return INTENTS.STORE_INFO;
  }

  if (history.length > 0 && /\b(it|that|this|one|cheapest|available|price|stock|them|those)\b/i.test(lower)) {
    return INTENTS.CLARIFICATION;
  }

  if (SHOPPING_CONTEXT_HINTS.test(lower)) {
    return INTENTS.PRODUCT_SEARCH;
  }

  return INTENTS.CLARIFICATION;
}
