const FETCH_TIMEOUT_MS = 6_000;
const auditLogRing = [];

function normalizeSearch(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractTargetProductQuery(message, history = []) {
  const cleaned = String(message || "")
    .replace(/\b(add|increase|restock|reduce|decrease|subtract|deduct|remove|set|update|stock|of|to|by|units?|please)\b/gi, " ")
    .replace(/(?:^|\s)[+-]?\d+(?:\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length >= 2) return cleaned;

  // Resolve follow-up like "Add 20." from recent conversation
  if (Array.isArray(history) && history.length > 0) {
    for (let i = history.length - 1; i >= 0; i--) {
      const text = String(history[i]?.text || "").trim();
      if (text) return text;
    }
  }
  return "";
}

export function findMatchingProducts(products, query) {
  const qNorm = normalizeSearch(query);
  if (!qNorm) return [];

  const exact = products.filter((p) => normalizeSearch(p.name) === qNorm);
  if (exact.length === 1) return exact;

  const contains = products.filter((p) => {
    const pName = normalizeSearch(p.name);
    return pName.includes(qNorm) || qNorm.includes(pName);
  });
  if (contains.length > 0) return contains;

  const tokens = qNorm.split(" ").filter((t) => t.length >= 2);
  if (!tokens.length) return [];

  return products.filter((p) => {
    const pName = normalizeSearch(p.name);
    return tokens.every((t) => pName.includes(t));
  });
}

export function prepareStockAdjustmentProposal(message, actionType, products, history = []) {
  const numMatch = String(message || "").match(/(-?\d+)/);
  if (!numMatch) {
    return { ok: false, error: "Please specify a valid numeric stock quantity." };
  }

  const quantity = Number(numMatch[1]);
  if (!Number.isInteger(quantity)) {
    return { ok: false, error: "Stock quantity must be a whole number." };
  }

  if ((actionType === "inventory.increase" || actionType === "inventory.decrease") && quantity <= 0) {
    return { ok: false, error: "Adjustment quantity must be greater than zero." };
  }

  if (actionType === "inventory.set" && quantity < 0) {
    return { ok: false, error: "Stock cannot be negative." };
  }

  const query = extractTargetProductQuery(message, history);
  const matches = findMatchingProducts(products, query);

  if (matches.length === 0) {
    return {
      ok: false,
      error: query
        ? `No product matched "${query}". Please provide the exact product name.`
        : "Please specify which product's stock you want to adjust.",
    };
  }

  if (matches.length > 1) {
    return {
      ok: false,
      ambiguous: true,
      matches: matches.slice(0, 5).map((m) => ({ id: m.id, name: m.name, stock: m.stock })),
      error: `Multiple products matched: ${matches
        .slice(0, 5)
        .map((m) => m.name)
        .join(", ")}. Please specify the exact product name.`,
    };
  }

  const product = matches[0];
  const currentStock = Number(product.stock) || 0;
  let newStock = currentStock;

  if (actionType === "inventory.increase") newStock = currentStock + quantity;
  else if (actionType === "inventory.decrease") newStock = currentStock - quantity;
  else if (actionType === "inventory.set") newStock = quantity;

  if (newStock < 0) {
    return {
      ok: false,
      error: `Cannot reduce "${product.name}" by ${quantity}. Current stock is ${currentStock} and stock cannot become negative.`,
    };
  }

  const delta = newStock - currentStock;
  return {
    ok: true,
    proposal: {
      action: actionType,
      productId: String(product.id),
      productName: product.name,
      expectedStock: currentStock,
      quantity,
      delta,
      newStock,
      reason: `Administrator requested ${actionType.replace("inventory.", "")} (${delta >= 0 ? `+${delta}` : delta}) via Admin AI`,
    },
  };
}

async function recordAuditLog(env, entry) {
  auditLogRing.push(entry);
  if (auditLogRing.length > 100) auditLogRing.shift();

  const baseUrl = String(env?.PRODUCT_API_URL || "").replace(/\/+$/, "");
  if (!baseUrl) return;
  try {
    await fetch(`${baseUrl}/auditLogs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry),
    });
  } catch {
    // Non-fatal if auditLogs endpoint is unavailable
  }
}

export async function executeConfirmedStockAdjustment(env, { confirmationId = null, adminId, action, productId, expectedStock, quantity, newStock, reason }) {
  const baseUrl = String(env?.PRODUCT_API_URL || "").replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const getRes = await fetch(`${baseUrl}/products/${encodeURIComponent(productId)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!getRes.ok) {
      return { ok: false, status: 404, error: "Product no longer exists." };
    }

    const liveProduct = await getRes.json();
    const liveStock = Number(liveProduct.stock) || 0;
    if (liveStock !== expectedStock) {
      return {
        ok: false,
        status: 409,
        error: `Stock for "${liveProduct.name}" changed from ${expectedStock} to ${liveStock} before confirmation. Please submit a new adjustment request.`,
      };
    }

    if (!Number.isInteger(newStock) || newStock < 0) {
      return { ok: false, status: 400, error: "Stock cannot be negative." };
    }

    const patchBody = {
      stock: newStock,
      updatedAt: new Date().toISOString(),
    };

    if (Array.isArray(liveProduct.variants) && liveProduct.variants.length > 0) {
      const diff = newStock - liveStock;
      const nextVariants = liveProduct.variants.map((v, i) =>
        i === 0 ? { ...v, stock: Math.max(0, (Number(v.stock) || 0) + diff) } : v
      );
      patchBody.variants = nextVariants;
      patchBody.stock = nextVariants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
    }

    const patchRes = await fetch(`${baseUrl}/products/${encodeURIComponent(productId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patchBody),
      signal: controller.signal,
    });

    if (!patchRes.ok) {
      return { ok: false, status: 502, error: "Failed to persist stock update in database." };
    }

    const updatedProduct = await patchRes.json();
    const auditEntry = {
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      confirmationId,
      adminId,
      action,
      productId: String(updatedProduct.id),
      productName: updatedProduct.name,
      previousStock: liveStock,
      quantityChanged: Number(updatedProduct.stock) - liveStock,
      requestedValue: quantity,
      newStock: Number(updatedProduct.stock),
      reason,
      result: "success",
      timestamp: new Date().toISOString(),
    };

    await recordAuditLog(env, auditEntry);

    return {
      ok: true,
      product: {
        id: String(updatedProduct.id),
        name: updatedProduct.name,
        previousStock: liveStock,
        newStock: Number(updatedProduct.stock),
      },
      audit: auditEntry,
    };
  } finally {
    clearTimeout(timer);
  }
}
