import { api } from "../utils/apiClient.js";
import {
  getAvailableStock,
  getProductById,
  getProducts,
  resolveVariant,
} from "./productService.js";

export const LOW_STOCK_THRESHOLD = 5;

export function getStockStatus(qty, threshold = LOW_STOCK_THRESHOLD) {
  const n = Number(qty) || 0;
  if (n <= 0) return { key: "out_of_stock", label: "Out of Stock" };
  if (n <= threshold) return { key: "low_stock", label: "Low Stock" };
  return { key: "in_stock", label: "In Stock" };
}

export async function getInventoryItems(threshold = LOW_STOCK_THRESHOLD) {
  const products = await getProducts({ includeInactive: true });
  const rows = [];

  for (const p of products) {
    if (Array.isArray(p.variants) && p.variants.length > 0) {
      for (const v of p.variants) {
        rows.push({
          productId: p.id,
          variantId: v.id,
          name: p.name,
          variantLabel: Object.values(v.attributes || {}).join(" / "),
          sku: `${p.sku}-${v.id.replace("var_", "").toUpperCase()}`,
          category: p.category,
          image: p.image,
          stock: v.stock,
          productStatus: p.status,
          stockStatus: getStockStatus(v.stock, threshold),
        });
      }
    } else {
      rows.push({
        productId: p.id,
        variantId: null,
        name: p.name,
        variantLabel: "",
        sku: p.sku,
        category: p.category,
        image: p.image,
        stock: p.stock,
        productStatus: p.status,
        stockStatus: getStockStatus(p.stock, threshold),
      });
    }
  }

  return rows;
}

async function setProductAndVariantStock(productId, variantId, nextQty) {
  const cleanQty = Math.max(0, Math.floor(Number(nextQty) || 0));
  const product = await getProductById(productId);
  if (!product) return null;

  const nowIso = new Date().toISOString();

  if (variantId && Array.isArray(product.variants)) {
    const nextVariants = product.variants.map((v) =>
      v.id === variantId ? { ...v, stock: cleanQty } : v
    );
    const totalStock = nextVariants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
    return api.patch(`/products/${encodeURIComponent(String(productId))}`, {
      variants: nextVariants,
      stock: totalStock,
      updatedAt: nowIso,
    });
  }

  return api.patch(`/products/${encodeURIComponent(String(productId))}`, {
    stock: cleanQty,
    updatedAt: nowIso,
  });
}

export async function adjustStock(productId, variantId, { mode = "set", value = 0 } = {}) {
  if (value === "" || value === null || value === undefined) {
    return { ok: false, error: "Please enter a valid stock quantity." };
  }

  const num = Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return { ok: false, error: "Please enter a valid stock quantity." };
  }

  if (mode === "set" && num < 0) {
    return { ok: false, error: "Stock cannot be negative." };
  }

  const product = await getProductById(productId);
  if (!product) return { ok: false, error: "Product not found." };

  const current = getAvailableStock({ ...product, status: "active" }, variantId);
  const nextQty = mode === "delta" ? current + num : num;

  if (nextQty < 0) {
    return { ok: false, error: "Stock cannot become negative." };
  }

  await setProductAndVariantStock(productId, variantId, nextQty);
  return { ok: true, stock: Math.floor(nextQty) };
}

/**
 * Validates all items atomically against live JSON Server products before deducting any stock.
 */
export async function validateStockForItems(items = []) {
  const products = await getProducts({ includeInactive: true });
  const errors = [];

  for (const item of items) {
    const product = products.find((p) => String(p.id) === String(item.productId));
    if (!product || product.status === "inactive") {
      errors.push(`${item.name} is currently unavailable.`);
      continue;
    }

    if (item.variantId && Array.isArray(product.variants)) {
      const variant = resolveVariant(product, item.variantId);
      if (!variant || variant.id !== item.variantId) {
        errors.push(`Selected variant for ${item.name} is no longer available.`);
        continue;
      }
    }

    const available = getAvailableStock(product, item.variantId);
    const requested = Number(item.qty ?? item.quantity) || 0;
    if (requested <= 0) {
      errors.push(`Invalid quantity for ${item.name}.`);
    } else if (requested > available) {
      errors.push(
        `Insufficient stock for ${item.name}: requested ${requested}, only ${available} available.`
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

export async function deductStockForOrder(orderItems = []) {
  const check = await validateStockForItems(orderItems);
  if (!check.valid) return { ok: false, errors: check.errors };

  for (const item of orderItems) {
    const product = await getProductById(item.productId);
    const current = getAvailableStock(product, item.variantId);
    const qty = Number(item.quantity ?? item.qty) || 0;
    await setProductAndVariantStock(item.productId, item.variantId, current - qty);
  }

  return { ok: true };
}

export async function restoreStockForOrder(order) {
  if (!order || order.stockRestored) {
    return { ok: false, alreadyRestored: true };
  }

  for (const item of order.items || []) {
    const product = await getProductById(item.productId);
    if (!product) continue;
    const current =
      item.variantId && Array.isArray(product.variants)
        ? resolveVariant(product, item.variantId)?.stock ?? 0
        : product.stock;
    await setProductAndVariantStock(
      item.productId,
      item.variantId,
      current + (Number(item.quantity) || 0)
    );
  }

  return { ok: true };
}
