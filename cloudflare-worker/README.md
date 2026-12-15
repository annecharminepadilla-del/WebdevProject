# Trendora AI – Cloudflare Worker Backend

Modular Cloudflare Worker backend for **Trendora AI**, connecting the Trendora storefront to **Google Gemini (`gemini-3.5-flash-lite`)** and the live **Trendora REST API** (`/products`, `/vouchers`, `/orders`) without exposing API keys or customer PII in the browser.

## Architecture

```text
cloudflare-worker/
├── package.json
├── wrangler.jsonc
├── .dev.vars.example
├── README.md
└── src/
    ├── index.js                       # HTTP router, CORS, rate limit, orchestration
    ├── services/
    │   ├── intentService.js           # Deterministic intent classifier (27 intents)
    │   ├── catalogService.js          # Live product & voucher normalization + strict filtering
    │   ├── orderService.js            # Verified sales & top-seller aggregation (/orders)
    │   ├── storeInfoService.js        # Verified Trendora shipping, payment, cart, order rules
    │   ├── conversationService.js     # Short follow-up context extraction & Gemini history
    │   └── geminiService.js           # Grounded prompt builder + Gemini 3.5 Flash-Lite client
    └── utils/
        ├── response.js                # CORS headers & no-store JSON responses
        └── validation.js              # Request, history, payload size, & rate-limit checks
```

## Supported Intents

- **Catalog & Discovery**: `product_search`, `product_recommendation`, `product_comparison`, `price_comparison`, `product_details`, `clarification` (follow-up context).
- **Inventory**: `product_availability`, `out_of_stock`, `low_stock`.
- **Promotions & Sales**: `sales_and_promotions`, `voucher_information`, `best_selling_products`, `popular_products`.
- **Store & Shopping Assistance**: `cart_assistance`, `checkout_assistance`, `order_tracking`, `order_status`, `order_cancellation`, `payment_information`, `shipping_information`, `delivery_information`, `return_and_refund`, `account_assistance`, `customer_support`, `store_information`.
- **Guardrails**: `greeting`, `out_of_scope` (politely redirects unrelated questions to Trendora shopping).

## Data Grounding & Known Limitations

- **Products & Vouchers**: Read live from `PRODUCT_API_URL` (`/products`, `/vouchers`). Inactive products and expired promotions/vouchers are excluded. Zero-match searches return `products: []` instead of arbitrary items.
- **Sales / Best-Seller Rankings**: Calculated strictly from `/orders` item quantities (`unitsSold`), excluding `cancelled` and `failed` orders. When `orders` is empty, Trendora AI reports that verified sales data is not currently available rather than substituting ratings or stock counts.
- **Personal Order Lookups**: Unauthenticated chat requests cannot read private customer orders; Trendora AI directs customers to sign in and check **My Orders**.
- **Unconfigured Policies**: Restock dates, same-day delivery, live courier tracking, password reset, and return/refund windows are explicitly reported as not configured.

## Local Setup & Testing

```powershell
cd cloudflare-worker
npm install
Copy-Item .dev.vars.example .dev.vars
# Set GEMINI_API_KEY in cloudflare-worker/.dev.vars
```

1. Start JSON Server in the project root (`npm run server`).
2. Start the Worker (`npx wrangler dev` inside `cloudflare-worker/`).
3. Test endpoints:
   ```powershell
   curl http://localhost:8787/api/health
   curl -X POST http://localhost:8787/api/chat `
     -H "Content-Type: application/json" `
     -d '{"message":"What products are on sale?"}'
   ```

## Production Deployment

1. `npx wrangler login`
2. `npx wrangler secret put GEMINI_API_KEY`
3. `npx wrangler secret put ADMIN_TOKEN_SECRET` (long random string used to sign admin session and single-use confirmation tokens)
4. Update `PRODUCT_API_URL` and `ALLOWED_ORIGINS` in `cloudflare-worker/wrangler.jsonc` (and optionally bind a Cloudflare `RATE_LIMITER` in `wrangler.jsonc` for global edge rate limiting across isolates).
5. `npx wrangler deploy`
6. Update `CHATBOT_API_URL` in `src/js/config/api.js` with your deployed Worker URL.

---

## Trendora Admin AI

Trendora Admin AI is a separate, authenticated operations assistant accessible only from the Admin dashboard (`POST /api/admin/auth`, `POST /api/admin/chat`, `POST /api/admin/actions/confirm`).

### Authentication & Authorization
- Admin login exchanges verified credentials (`email`/`username` + SHA-256 `passwordHash`) with `POST /api/admin/auth`.
- The Worker verifies the user record in `/users` (`role === "admin"`, `status !== "inactive"`) and returns an HMAC-SHA256 signed Bearer token (`ADMIN_TOKEN_SECRET`, 2-hour TTL).
- Every `/api/admin/chat` and `/api/admin/actions/confirm` request validates the Bearer token signature, expiration, and live admin role in `/users/{id}`. Customer tokens and unauthenticated requests are rejected with `401`/`403`.

### Supported Analytics & Read-Only Insights
- **Sales & Revenue**: `getRevenueSummary()`, `getTopSellingProducts()`, `getSalesByCategory()` (calculated from `/orders` excluding `cancelled` and `failed`; reports unavailable when `orders` is empty).
- **Customers**: `getTopCustomers()` (ranks by spending, order count, and units purchased; strips `passwordHash`, tokens, and PII).
- **Inventory & Orders**: `getLowStockProducts()`, `getOutOfStockProducts()`, `getHighestStockProducts()`, `getRecentOrders()`, `getProductPerformance()`.

### Inventory Adjustment Confirmation & Audit Logging
- Allowlisted write actions only: `inventory.increase`, `inventory.decrease`, `inventory.set`.
- Unsupported mutations (deleting records, changing prices, cancelling orders, changing roles, SQL) are explicitly blocked.
- Every stock adjustment returns a **single-use, 5-minute HMAC-signed `confirmationToken`** with `expectedStock` concurrency protection.
- Executing `POST /api/admin/actions/confirm` re-verifies admin auth, token validity, unused `jti`, and live stock before calling `PATCH /products/{id}` and recording an audit entry in `/auditLogs` (`db/db.json`).

