import { api } from "../utils/apiClient.js";
import { getProductPricing } from "../utils/promotions.js";
import { getSession } from "./authService.js";
import {
  getAvailableStock,
  getProductById,
  getProducts,
  resolveVariant,
} from "./productService.js";

const GUEST_CART_KEY = "trendora_guest_id";

function getOwnerKey() {
  const session = getSession();
  if (session?.userId) return session.userId;
  try {
    if (typeof sessionStorage !== "undefined") {
      let gid = sessionStorage.getItem(GUEST_CART_KEY);
      if (!gid) {
        gid = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        sessionStorage.setItem(GUEST_CART_KEY, gid);
      }
      return gid;
    }
  } catch {
    // Fallback
  }
  return "guest_default";
}

function serializeAttrs(attributes = {}) {
  return Object.keys(attributes)
    .sort()
    .map((k) => `${k}:${attributes[k]}`)
    .join("|");
}

export function makeCartItemKey(productId, variantId = null, attributes = {}) {
  const suffix = variantId || serializeAttrs(attributes) || "default";
  return `${productId}::${suffix}`;
}

export async function getCart() {
  const ownerKey = getOwnerKey();
  const rows = await api.get(`/carts?ownerKey=${encodeURIComponent(ownerKey)}`);
  return Array.isArray(rows) ? rows : [];
}

export async function updateCartCount() {
  try {
    const cart = await getCart();
    const count = cart.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
    if (typeof document === "undefined") return;
    document.querySelectorAll("[data-cart-count]").forEach((el) => {
      el.textContent = count;
      el.hidden = count === 0;
    });
  } catch {
    // Do not crash header badge if API is offline
  }
}

export async function addToCart(
  productId,
  qty = 1,
  { variantId = null, attributes = null, selected = true } = {}
) {
  const product = await getProductById(productId);
  if (!product) return { ok: false, error: "Product not found." };

  const variant = resolveVariant(product, variantId, attributes);
  const resolvedVariantId = variant ? variant.id : null;
  const resolvedAttrs = variant ? { ...variant.attributes } : attributes ? { ...attributes } : {};
  const available = getAvailableStock(product, resolvedVariantId);

  if (available <= 0) {
    return { ok: false, error: "This item is currently out of stock." };
  }

  const ownerKey = getOwnerKey();
  const cart = await getCart();
  const key = makeCartItemKey(product.id, resolvedVariantId, resolvedAttrs);
  const existing = cart.find((i) => i.key === key);
  const addQty = Math.max(1, Number(qty) || 1);

  if (existing) {
    const nextQty = Math.min(available, existing.qty + addQty);
    await api.patch(`/carts/${encodeURIComponent(existing.id)}`, {
      qty: nextQty,
      selected: selected ? true : existing.selected,
    });
  } else {
    await api.post("/carts", {
      id: `crt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerKey,
      key,
      productId: String(product.id),
      variantId: resolvedVariantId,
      attributes: resolvedAttrs,
      qty: Math.min(available, addQty),
      selected: Boolean(selected),
    });
  }

  await updateCartCount();
  return { ok: true, key };
}

export async function updateCartQty(itemKey, nextQty) {
  const cart = await getCart();
  const item = cart.find((i) => i.key === itemKey);
  if (!item) return { ok: false, error: "Cart item not found." };

  const product = await getProductById(item.productId);
  const available = getAvailableStock(product, item.variantId);
  if (available <= 0) return { ok: false, error: "Item is out of stock." };

  const clamped = Math.min(Math.max(1, Number(nextQty) || 1), available);
  await api.patch(`/carts/${encodeURIComponent(item.id)}`, { qty: clamped });
  await updateCartCount();
  return { ok: true, qty: clamped };
}

export async function removeCartItem(itemKey) {
  const cart = await getCart();
  const item = cart.find((i) => i.key === itemKey);
  if (!item) return;
  await api.delete(`/carts/${encodeURIComponent(item.id)}`);
  await updateCartCount();
}

export async function toggleCartItem(itemKey, selected) {
  const cart = await getCart();
  const item = cart.find((i) => i.key === itemKey);
  if (!item) return;
  await api.patch(`/carts/${encodeURIComponent(item.id)}`, { selected: Boolean(selected) });
}

export async function toggleSelectAll(selected) {
  const [cart, products] = await Promise.all([
    getCart(),
    getProducts({ includeInactive: true }),
  ]);

  await Promise.all(
    cart.map((item) => {
      const product = products.find((p) => String(p.id) === String(item.productId));
      const available = getAvailableStock(product, item.variantId);
      const nextSelected = available > 0 ? Boolean(selected) : false;
      return api.patch(`/carts/${encodeURIComponent(item.id)}`, { selected: nextSelected });
    })
  );
}

export async function removePurchasedItems(itemKeys = []) {
  const keySet = new Set(itemKeys);
  const cart = await getCart();
  const toDelete = cart.filter((item) => keySet.has(item.key));
  await Promise.all(
    toDelete.map((item) => api.delete(`/carts/${encodeURIComponent(item.id)}`))
  );
  await updateCartCount();
}

export async function getCartWithDetails(now = new Date()) {
  const [cart, products] = await Promise.all([
    getCart(),
    getProducts({ includeInactive: true }),
  ]);

  return cart
    .map((entry) => {
      const product = products.find((p) => String(p.id) === String(entry.productId));
      if (!product) return null;

      const variant = resolveVariant(product, entry.variantId, entry.attributes);
      const availableStock = getAvailableStock(product, variant?.id || entry.variantId);
      const pricing = getProductPricing(product, now);
      const qty = Math.max(1, Number(entry.qty) || 1);

      return {
        id: entry.id,
        key: entry.key,
        productId: product.id,
        variantId: variant?.id || entry.variantId || null,
        name: product.name,
        brand: product.brand || "",
        category: product.category,
        image: product.image,
        attributes: variant?.attributes || entry.attributes || {},
        unitPrice: pricing.currentPrice,
        originalPrice: pricing.originalPrice,
        discountPercent: pricing.discountPercent,
        hasDiscount: pricing.hasDiscount,
        qty,
        availableStock,
        outOfStock: availableStock <= 0,
        lowStock: availableStock > 0 && availableStock <= 5,
        subtotal: pricing.currentPrice * qty,
        selected: Boolean(entry.selected) && availableStock > 0,
      };
    })
    .filter(Boolean);
}

export async function getSelectedCartItems(now = new Date()) {
  const items = await getCartWithDetails(now);
  return items.filter((item) => item.selected && !item.outOfStock && item.qty > 0);
}
