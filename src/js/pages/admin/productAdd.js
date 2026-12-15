import { requireAdmin } from "../../services/authService.js";
import { getCategories, getProductById, saveProduct } from "../../services/productService.js";
import { getProductPricing } from "../../utils/promotions.js";
import { formatPrice } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";
import { initAdminShell } from "../../components/admin/AdminShell.js";
import { queueAdminToast, showAdminToast } from "../../components/admin/AdminToast.js";
import { mountProductImageGallery } from "../../components/admin/ProductImageGallery.js";

const DEFAULT_CATEGORIES = ["Gadgets", "Clothing", "Footwear", "Bags", "Accessories", "Gaming"];

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const session = requireAdmin();
if (session) {
  const editId = new URLSearchParams(location.search).get("id");
  const isEditMode = Boolean(editId);

  initAdminShell("products", isEditMode ? "Edit Product" : "Add Product", session);
  document.title = `Trendora Admin | ${isEditMode ? "Edit Product" : "Add Product"}`;

  const root = document.getElementById("admin-product-add-root");
  let isSaving = false;

  async function init() {
    try {
      const [categories, existingProduct] = await Promise.all([
        getCategories(),
        isEditMode ? getProductById(editId) : Promise.resolve(null),
      ]);

      if (isEditMode && !existingProduct) {
        root.innerHTML = `
          <section class="admin-panel">
            <div class="admin-empty-state">
              <h2>Product not found</h2>
              <p class="muted">The product you tried to edit does not exist or was deleted.</p>
              <a href="${routes.adminProducts()}" class="btn btn-primary btn-sm">Back to Products</a>
            </div>
          </section>
        `;
        showAdminToast("Product not found.", { type: "error" });
        return;
      }

      const catNames = categories.length ? categories.map((c) => c.name) : DEFAULT_CATEGORIES;
      if (existingProduct?.category && !catNames.includes(existingProduct.category)) {
        catNames.unshift(existingProduct.category);
      }

      const p = existingProduct || {
        id: "",
        name: "",
        brand: "",
        category: catNames[0] || "Gadgets",
        sku: "",
        description: "",
        price: "",
        originalPrice: "",
        stock: 10,
        status: "active",
        images: [],
      };

      const pricing = existingProduct ? getProductPricing(existingProduct) : null;
      const sellingPrice = pricing ? pricing.currentPrice : p.price;
      const origPrice = pricing && pricing.hasDiscount ? pricing.originalPrice : "";
      const hasVariants = Array.isArray(p.variants) && p.variants.length > 0;
      const initialImages =
        Array.isArray(p.images) && p.images.length
          ? p.images
          : p.image
          ? [p.image]
          : [];

      const pageTitle = isEditMode ? "Edit Product" : "Add New Product";
      const pageDesc = isEditMode
        ? "Update your product information."
        : "Add a new product to your Trendora catalog.";
      const submitLabel = isEditMode ? "Update Product" : "Save Product";

      root.innerHTML = `
        <section class="admin-panel" aria-label="Page header">
          <nav class="admin-breadcrumb" aria-label="Breadcrumb">
            <a href="${routes.adminDashboard()}">Dashboard</a>
            <span>/</span>
            <a href="${routes.adminProducts()}">Products</a>
            <span>/</span>
            <span>${isEditMode ? "Edit Product" : "Add Product"}</span>
          </nav>
          <div class="admin-page-intro">
            <div>
              <h2>${pageTitle}</h2>
              <p>${pageDesc}</p>
            </div>
            <a href="${routes.adminProducts()}" class="btn btn-soft btn-sm">Back to Products</a>
          </div>
        </section>

        <form id="admin-add-product-form" class="admin-form-sections" method="post" action="javascript:void(0)" novalidate>
          <input type="hidden" name="id" value="${escapeHtml(p.id)}">

          <section class="admin-panel" aria-label="Basic information">
            <h3 class="admin-form-section-title">Basic Information</h3>
            <div class="admin-form-grid">
              <label class="admin-field">
                <span>Product Name *</span>
                <input type="text" name="name" value="${escapeHtml(p.name)}" required placeholder="e.g. Wireless Earbuds">
              </label>
              <label class="admin-field">
                <span>Brand</span>
                <input type="text" name="brand" value="${escapeHtml(p.brand || "")}" placeholder="e.g. Auralux">
              </label>
              <label class="admin-field">
                <span>Category *</span>
                <select name="category" required>
                  ${catNames
                    .map(
                      (name) =>
                        `<option value="${escapeHtml(name)}" ${name === p.category ? "selected" : ""}>${escapeHtml(name)}</option>`
                    )
                    .join("")}
                </select>
              </label>
              <label class="admin-field">
                <span>SKU ${isEditMode ? "" : "(optional)"}</span>
                <input type="text" name="sku" value="${escapeHtml(p.sku || "")}" placeholder="Auto-generated if left blank">
              </label>
              <label class="admin-field admin-field-full">
                <span>Description</span>
                <textarea name="description" rows="3" placeholder="Short product description">${escapeHtml(p.description || "")}</textarea>
              </label>
            </div>
          </section>

          <section class="admin-panel" aria-label="Pricing">
            <h3 class="admin-form-section-title">Pricing</h3>
            <div class="admin-form-grid">
              <label class="admin-field">
                <span>Selling Price (₱) *</span>
                <input type="number" name="price" id="add-price-input" step="0.01" min="0.01" value="${escapeHtml(sellingPrice)}" required placeholder="0.00">
              </label>
              <label class="admin-field">
                <span>Original Price (optional, ₱)</span>
                <input type="number" name="originalPrice" id="add-original-price-input" step="0.01" min="0" value="${escapeHtml(origPrice)}" placeholder="Leave blank if not on sale">
              </label>
            </div>
            <div id="add-discount-preview" class="admin-discount-preview" hidden></div>
          </section>

          <section class="admin-panel" aria-label="Inventory">
            <h3 class="admin-form-section-title">Inventory</h3>
            <div class="admin-form-grid">
              <label class="admin-field">
                <span>${isEditMode ? "Stock Quantity *" : "Initial Stock Quantity *"}</span>
                <input type="number" name="stock" min="0" step="1" value="${escapeHtml(p.stock)}" required ${hasVariants ? "readonly" : ""}>
              </label>
              <label class="admin-field">
                <span>Product Status</span>
                <select name="status">
                  <option value="active" ${p.status !== "inactive" ? "selected" : ""}>Active</option>
                  <option value="inactive" ${p.status === "inactive" ? "selected" : ""}>Inactive</option>
                </select>
              </label>
              ${
                hasVariants
                  ? `<div class="admin-field admin-field-full">
                       <span>Variant Stock Quantities</span>
                       <div class="admin-form-grid">
                         ${p.variants
                           .map(
                             (v) => `
                           <label class="admin-field">
                             <span>${escapeHtml(Object.values(v.attributes || {}).join(" / "))}</span>
                             <input type="number" name="variant_stock_${escapeHtml(v.id)}" min="0" step="1" value="${escapeHtml(v.stock)}" required>
                           </label>`
                           )
                           .join("")}
                       </div>
                     </div>`
                  : ""
              }
            </div>
          </section>

          <section class="admin-panel" aria-label="Product image">
            <h3 class="admin-form-section-title">Product Image</h3>
            <div id="add-product-gallery"></div>
          </section>

          <div id="product-form-error" class="admin-msg is-error" hidden></div>

          <div class="admin-form-actions-bar">
            <a href="${routes.adminProducts()}" class="btn btn-soft btn-sm">Cancel</a>
            <button type="submit" id="save-product-btn" class="btn btn-primary btn-sm">${submitLabel}</button>
          </div>
        </form>
      `;

      const form = document.getElementById("admin-add-product-form");
      const priceInput = document.getElementById("add-price-input");
      const origInput = document.getElementById("add-original-price-input");
      const discountEl = document.getElementById("add-discount-preview");
      const errEl = document.getElementById("product-form-error");
      const submitBtn = document.getElementById("save-product-btn");
      const galleryContainer = document.getElementById("add-product-gallery");

      const gallery = mountProductImageGallery(galleryContainer, {
        initialImages,
        onProcessingChange: (processing) => {
          if (submitBtn && !isSaving) {
            submitBtn.disabled = processing;
            submitBtn.textContent = processing ? "Processing images..." : submitLabel;
          }
        },
        onError: (msg) => showAdminToast(msg, { type: "error" }),
      });

      const updateDiscountPreview = () => {
        const price = Number(priceInput?.value);
        const orig = Number(origInput?.value);
        if (discountEl && Number.isFinite(price) && price > 0 && Number.isFinite(orig) && orig > price) {
          const pct = Math.round(((orig - price) / orig) * 100);
          discountEl.textContent = `Discount applied: ${pct}% OFF (Saves ${formatPrice(orig - price)})`;
          discountEl.hidden = false;
        } else if (discountEl) {
          discountEl.hidden = true;
        }
      };

      updateDiscountPreview();
      priceInput?.addEventListener("input", updateDiscountPreview);
      origInput?.addEventListener("input", updateDiscountPreview);

      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isSaving) return;

        if (gallery?.isProcessing()) {
          showAdminToast("Please wait for image compression to finish.", { type: "warning" });
          return;
        }

        if (errEl) errEl.hidden = true;
        const images = gallery ? gallery.getImages() : [];
        if (!images.length) {
          const msg = "Please upload at least one product image.";
          if (errEl) {
            errEl.textContent = msg;
            errEl.hidden = false;
            errEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
          showAdminToast(msg, { type: "error" });
          return;
        }

        const fd = new FormData(form);
        const raw = Object.fromEntries(fd.entries());
        const variantStocks = {};
        for (const [k, v] of Object.entries(raw)) {
          if (k.startsWith("variant_stock_")) {
            variantStocks[k.replace("variant_stock_", "")] = Number(v);
          }
        }
        if (Object.keys(variantStocks).length > 0) {
          raw.variantStocks = variantStocks;
        }
        raw.images = images;
        raw.image = images[0];

        isSaving = true;
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = isEditMode ? "Updating..." : "Saving...";
        }

        try {
          const res = await saveProduct(raw);
          if (!res.ok) {
            if (errEl) {
              errEl.textContent = res.error;
              errEl.hidden = false;
              errEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
            showAdminToast(res.error || "Product validation failed.", { type: "error" });
            return;
          }

          queueAdminToast(
            isEditMode
              ? `Product "${res.product.name}" updated successfully.`
              : `Product "${res.product.name}" created successfully.`,
            { type: "success" }
          );
          location.href = routes.adminProducts();
        } catch (err) {
          const msg = err?.message || "Failed to save product. Please try again.";
          if (errEl) {
            errEl.textContent = msg;
            errEl.hidden = false;
            errEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
          showAdminToast(msg, { type: "error" });
        } finally {
          isSaving = false;
          if (submitBtn && document.body.contains(submitBtn)) {
            submitBtn.disabled = false;
            submitBtn.textContent = submitLabel;
          }
        }
      });
    } catch (err) {
      root.innerHTML = `<div class="admin-msg is-error">${err.message}</div>`;
      showAdminToast(err.message || "Unable to load product form.", { type: "error" });
    }
  }

  init();
}
