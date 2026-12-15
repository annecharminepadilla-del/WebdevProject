import { api } from "../utils/apiClient.js";

function normalizeProduct(p) {
  return {
    ...p,
    id: String(p.id),
    sku: p.sku || `TRD-${String(p.id).padStart(4, "0")}`,
    stock: Math.max(0, Number(p.stock) || 0),
    status: p.status === "inactive" ? "inactive" : "active",
  };
}

export async function getProducts({ includeInactive = true } = {}) {
  const list = await api.get("/products");
  const normalized = Array.isArray(list) ? list.map(normalizeProduct) : [];
  return includeInactive ? normalized : normalized.filter((p) => p.status !== "inactive");
}

export async function getActiveProducts() {
  return getProducts({ includeInactive: false });
}

export async function getProductById(id) {
  if (id === undefined || id === null || id === "") return null;
  try {
    const prod = await api.get(`/products/${encodeURIComponent(String(id))}`);
    return prod ? normalizeProduct(prod) : null;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

export function resolveVariant(product, variantId = null, attributes = null) {
  if (!product) return null;
  if (!Array.isArray(product.variants) || !product.variants.length) return null;

  if (variantId) {
    const byId = product.variants.find((v) => v.id === variantId);
    if (byId) return byId;
  }

  if (attributes && typeof attributes === "object") {
    const entries = Object.entries(attributes);
    const byAttrs = product.variants.find((v) =>
      entries.every(([k, val]) => v.attributes?.[k] === val)
    );
    if (byAttrs) return byAttrs;
  }

  return product.variants[0];
}

export function getAvailableStock(product, variantId = null) {
  if (!product || product.status === "inactive") return 0;
  if (Array.isArray(product.variants) && product.variants.length) {
    const variant = resolveVariant(product, variantId);
    return variant ? Math.max(0, Number(variant.stock) || 0) : 0;
  }
  return Math.max(0, Number(product.stock) || 0);
}

export async function saveProduct(data) {
  const name = String(data?.name || "").trim();
  const category = String(data?.category || "").trim();
  const rawPrice = String(data?.price ?? "").trim();
  const price = rawPrice === "" ? NaN : Number(rawPrice);
  const rawOriginal = String(data?.originalPrice ?? "").trim();
  const originalPrice = rawOriginal === "" ? null : Number(rawOriginal);
  const rawStock = String(data?.stock ?? "").trim();
  const stock = rawStock === "" ? NaN : Number(rawStock);

  if (!name) return { ok: false, error: "Product name is required." };
  if (!category) return { ok: false, error: "Category is required." };
  if (!Number.isFinite(price) || price <= 0) {
    return { ok: false, error: "Price must be greater than zero." };
  }
  if (originalPrice !== null && (!Number.isFinite(originalPrice) || originalPrice < 0)) {
    return { ok: false, error: "Original price cannot be negative." };
  }
  if (!Number.isFinite(stock) || stock < 0) {
    return { ok: false, error: "Stock cannot be negative." };
  }

  const list = await getProducts({ includeInactive: true });
  const isEdit = Boolean(data?.id);
  const numericIds = list.map((p) => Number(p.id)).filter((n) => Number.isFinite(n));
  const id = isEdit ? String(data.id) : String(Math.max(0, ...numericIds) + 1);
  const existing = isEdit ? list.find((p) => String(p.id) === id) : null;

  if (isEdit && !existing) {
    return { ok: false, error: "Product to edit was not found." };
  }

  const skuNums = list
    .map((p) => {
      const m = String(p.sku || "").match(/^TRD-(\d+)$/i);
      return m ? Number(m[1]) : 0;
    })
    .filter((n) => Number.isFinite(n));
  const nextSkuNum = Math.max(list.length, ...skuNums) + 1;
  const sku = String(data?.sku || existing?.sku || `TRD-${String(nextSkuNum).padStart(4, "0")}`).trim();
  if (list.some((p) => String(p.id) !== id && p.sku?.toLowerCase() === sku.toLowerCase())) {
    return { ok: false, error: `SKU "${sku}" is already used by another product.` };
  }

  const providedImages = Array.isArray(data?.images)
    ? data.images.map((s) => String(s || "").trim()).filter(Boolean)
    : null;

  let image = String(data?.image || "").trim();
  let images;
  if (providedImages && providedImages.length > 0) {
    if (!image || !providedImages.includes(image)) {
      image = providedImages[0];
    }
    images = [image, ...providedImages.filter((src) => src !== image)];
  } else {
    image = image || existing?.image || "src/assets/images/headphones.png";
    images =
      Array.isArray(existing?.images) && existing.images.length
        ? [image, ...existing.images.filter((src) => src !== image)]
        : [image];
  }
  const nowIso = new Date().toISOString();

  let promotion = null;
  if (originalPrice !== null && originalPrice > price) {
    promotion = {
      enabled: true,
      type: existing?.promotion?.type || "regular",
      promoPrice: price,
      startsAt: existing?.promotion?.startsAt || "2026-12-01T00:00:00+08:00",
      endsAt: existing?.promotion?.endsAt || "2026-12-31T23:59:59+08:00",
    };
  }

  let variants = existing?.variants ? existing.variants.map((v) => ({ ...v })) : null;
  let finalStock = Math.floor(stock);

  if (variants && data?.variantStocks && typeof data.variantStocks === "object") {
    for (const v of variants) {
      if (v.id in data.variantStocks) {
        const vStock = Number(data.variantStocks[v.id]);
        if (!Number.isFinite(vStock) || vStock < 0) {
          return { ok: false, error: "Variant stock cannot be negative." };
        }
        v.stock = Math.floor(vStock);
      }
    }
    finalStock = variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
  } else if (variants && variants.length > 0 && existing && finalStock !== existing.stock) {
    const diff = finalStock - existing.stock;
    variants[0].stock = Math.max(0, variants[0].stock + diff);
    finalStock = variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
  }

  const baseRecord = { ...(existing || {}) };
  delete baseRecord.promotion;

  const record = {
    ...baseRecord,
    id,
    sku,
    name,
    brand: data?.brand !== undefined ? String(data.brand).trim() : String(existing?.brand || "").trim(),
    category,
    description: String(data?.description || "").trim(),
    price: originalPrice !== null && originalPrice > price ? originalPrice : price,
    image,
    images,
    rating: existing?.rating ?? 4.5,
    stock: finalStock,
    status: data?.status === "inactive" ? "inactive" : "active",
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
    ...(variants ? { variants } : {}),
    ...(promotion ? { promotion } : {}),
  };

  const saved = existing
    ? await api.put(`/products/${encodeURIComponent(id)}`, record)
    : await api.post("/products", record);

  const cats = await api.get("/categories");
  if (!cats.some((c) => c.name.toLowerCase() === category.toLowerCase())) {
    await api.post("/categories", {
      id: `cat_${Date.now()}`,
      name: category,
      createdAt: nowIso,
    });
  }

  return { ok: true, product: normalizeProduct(saved) };
}

export async function deleteOrDeactivateProduct(productId, orders = []) {
  const id = String(productId);
  const target = await getProductById(id);
  if (!target) return { ok: false, error: "Product not found." };

  const referencedInOrders = orders.some(
    (o) => Array.isArray(o.items) && o.items.some((item) => String(item.productId) === id)
  );

  if (referencedInOrders) {
    const updated = await api.patch(`/products/${encodeURIComponent(id)}`, {
      status: "inactive",
      updatedAt: new Date().toISOString(),
    });
    return { ok: true, mode: "deactivated", product: normalizeProduct(updated) };
  }

  await api.delete(`/products/${encodeURIComponent(id)}`);
  return { ok: true, mode: "deleted" };
}

// ---- Category Management --------------------------------------------------
export async function getCategories() {
  const [cats, prods] = await Promise.all([
    api.get("/categories"),
    getProducts({ includeInactive: true }),
  ]);
  return cats.map((c) => ({
    ...c,
    productCount: prods.filter((p) => p.category === c.name).length,
  }));
}

export async function addCategory(name) {
  const clean = String(name || "").trim();
  if (!clean) return { ok: false, error: "Category name is required." };

  const cats = await api.get("/categories");
  if (cats.some((c) => c.name.toLowerCase() === clean.toLowerCase())) {
    return { ok: false, error: `Category "${clean}" already exists.` };
  }

  const created = await api.post("/categories", {
    id: `cat_${Date.now()}`,
    name: clean,
    createdAt: new Date().toISOString(),
  });
  return { ok: true, category: created };
}

export async function updateCategory(id, newName) {
  const clean = String(newName || "").trim();
  if (!clean) return { ok: false, error: "Category name is required." };

  const cats = await api.get("/categories");
  const target = cats.find((c) => c.id === id);
  if (!target) return { ok: false, error: "Category not found." };

  if (cats.some((c) => c.id !== id && c.name.toLowerCase() === clean.toLowerCase())) {
    return { ok: false, error: `Category "${clean}" already exists.` };
  }

  const oldName = target.name;
  await api.patch(`/categories/${encodeURIComponent(id)}`, { name: clean });

  const prods = await getProducts({ includeInactive: true });
  const affected = prods.filter((p) => p.category === oldName);
  await Promise.all(
    affected.map((p) =>
      api.patch(`/products/${encodeURIComponent(p.id)}`, {
        category: clean,
        updatedAt: new Date().toISOString(),
      })
    )
  );

  return { ok: true };
}

export async function deleteCategory(id) {
  const [cats, prods] = await Promise.all([
    api.get("/categories"),
    getProducts({ includeInactive: true }),
  ]);
  const target = cats.find((c) => c.id === id);
  if (!target) return { ok: false, error: "Category not found." };

  const assignedCount = prods.filter((p) => p.category === target.name).length;
  if (assignedCount > 0) {
    return {
      ok: false,
      error: `Cannot delete "${target.name}" because ${assignedCount} product(s) are still assigned to it.`,
    };
  }

  await api.delete(`/categories/${encodeURIComponent(id)}`);
  return { ok: true };
}
