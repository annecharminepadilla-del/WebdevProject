import { requireAdmin } from "../../services/authService.js";
import { getOrders } from "../../services/orderService.js";
import {
  deleteOrDeactivateProduct,
  getCategories,
  getProductById,
  getProducts,
  saveProduct,
} from "../../services/productService.js";
import { getProductPricing } from "../../utils/promotions.js";
import { formatPrice, resolveAssetUrl } from "../../utils/utils.js";
import { initAdminShell } from "../../components/admin/AdminShell.js";
import AdminEmptyState from "../../components/admin/AdminEmptyState.js";
import AdminProductForm from "../../components/admin/AdminProductForm.js";

const session = requireAdmin();
if (session) {
  initAdminShell("products", "Products", session);
  const root = document.getElementById("admin-products-root");

  let showForm = false;
  let editingId = null;
  let search = "";
  let categoryFilter = "All";
  let statusFilter = "all";
  let feedback = null;
  let isSaving = false;

  function compressImageFile(file, maxSize = 480, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read the selected image."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image file."));
        img.onload = () => {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(dataUrl.length > 85 * 1024 ? canvas.toDataURL("image/jpeg", 0.5) : dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function render() {
    try {
      const [allProducts, categories, editingProduct] = await Promise.all([
        getProducts({ includeInactive: true }),
        getCategories(),
        editingId ? getProductById(editingId) : Promise.resolve(null),
      ]);

      const filtered = allProducts.filter((p) => {
        const q = search.trim().toLowerCase();
        const matchesQ =
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.brand?.toLowerCase().includes(q);
        const matchesCat = categoryFilter === "All" || p.category === categoryFilter;
        const matchesStatus =
          statusFilter === "all" ||
          (statusFilter === "active" && p.status !== "inactive") ||
          (statusFilter === "inactive" && p.status === "inactive") ||
          (statusFilter === "out_of_stock" && p.stock <= 0);
        return matchesQ && matchesCat && matchesStatus;
      });

      const productsBody = !allProducts.length
        ? AdminEmptyState({
            iconName: "bag",
            title: "No products found",
            description: "Add your first product to start building your catalog.",
            actionLabel: "Add Product",
            actionId: "empty-add-product-btn",
          })
        : !filtered.length
        ? AdminEmptyState({
            iconName: "search",
            title: search.trim() ? "No matching products" : "No products match this filter",
            description: search.trim()
              ? `No products matched "${search.trim()}". Try a different search term.`
              : "Try selecting a different category or status filter.",
            actionLabel: "Reset filters",
            actionId: "reset-product-filters",
          })
        : `<div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${filtered
                  .map((p) => {
                    const pricing = getProductPricing(p);
                    return `
                      <tr>
                        <td>
                          <div class="admin-product-cell">
                            <img src="${resolveAssetUrl(p.image)}" alt="${p.name}" class="admin-thumb" width="44" height="44">
                            <div>
                              <strong>${p.name}</strong>
                              ${p.brand ? `<div class="muted small">${p.brand}</div>` : ""}
                            </div>
                          </div>
                        </td>
                        <td>${p.category}</td>
                        <td>
                          <strong>${formatPrice(pricing.currentPrice)}</strong>
                          ${pricing.hasDiscount ? `<div class="muted small" style="text-decoration:line-through">${formatPrice(pricing.originalPrice)}</div>` : ""}
                        </td>
                        <td>${p.stock}</td>
                        <td>
                          <span class="status-badge ${p.status === "inactive" ? "status-cancelled" : "status-delivered"}">
                            ${p.status === "inactive" ? "Inactive" : "Active"}
                          </span>
                        </td>
                        <td>
                          <div class="admin-actions-row">
                            <button type="button" class="btn btn-soft btn-sm" data-edit-product="${p.id}">Edit</button>
                            <button type="button" class="btn btn-soft btn-sm text-coral" data-delete-product="${p.id}">Delete</button>
                          </div>
                        </td>
                      </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>`;

      root.innerHTML = `
        ${feedback ? `<div class="admin-msg ${feedback.ok ? "is-success" : "is-error"}">${feedback.text}</div>` : ""}

        ${showForm ? AdminProductForm(editingProduct, categories) : ""}

        <section class="admin-panel admin-panel-main" aria-label="Product catalog">
          <div class="admin-panel-head">
            <h2>All Products (${filtered.length})</h2>
            <button type="button" class="btn btn-primary btn-sm" id="add-product-btn">+ Add Product</button>
          </div>

          <div class="admin-toolbar">
            <input type="search" id="prod-search" class="input" value="${search}" placeholder="Search name, brand...">
            <select id="prod-cat-filter" class="select">
              <option value="All">All categories</option>
              ${categories
                .map(
                  (c) =>
                    `<option value="${c.name}" ${c.name === categoryFilter ? "selected" : ""}>${c.name}</option>`
                )
                .join("")}
            </select>
            <select id="prod-status-filter" class="select">
              <option value="all" ${statusFilter === "all" ? "selected" : ""}>All statuses</option>
              <option value="active" ${statusFilter === "active" ? "selected" : ""}>Active</option>
              <option value="inactive" ${statusFilter === "inactive" ? "selected" : ""}>Inactive</option>
              <option value="out_of_stock" ${statusFilter === "out_of_stock" ? "selected" : ""}>Out of Stock</option>
            </select>
          </div>

          ${productsBody}
        </section>
      `;

      const productForm = document.getElementById("admin-product-form");
      if (productForm && !productForm.dataset.submitBound) {
        productForm.dataset.submitBound = "true";
        productForm.addEventListener("submit", handleProductFormSubmit);
      }
    } catch (err) {
      root.innerHTML = `<div class="admin-msg is-error">${err.message}</div>`;
    }
  }

  root.addEventListener("input", async (e) => {
    if (e.target.id === "prod-search") {
      search = e.target.value;
      await render();
      const input = document.getElementById("prod-search");
      if (input) {
        input.focus();
        input.setSelectionRange(search.length, search.length);
      }
      return;
    }

    if (e.target.id === "product-image-input") {
      const preview = document.getElementById("product-image-preview");
      if (preview && e.target.value) preview.src = resolveAssetUrl(e.target.value);
    }
  });

  root.addEventListener("change", async (e) => {
    if (e.target.id === "prod-cat-filter") {
      categoryFilter = e.target.value;
      await render();
      return;
    }
    if (e.target.id === "prod-status-filter") {
      statusFilter = e.target.value;
      await render();
      return;
    }
    if (e.target.id === "preset-image-select" && e.target.value) {
      const imgInput = document.getElementById("product-image-input");
      const preview = document.getElementById("product-image-preview");
      if (imgInput) imgInput.value = e.target.value;
      if (preview) preview.src = resolveAssetUrl(e.target.value);
      return;
    }
    if (e.target.id === "product-image-upload") {
      const file = e.target.files?.[0];
      if (!file) return;
      const errEl = document.getElementById("product-form-error");
      if (errEl) errEl.hidden = true;
      try {
        const compressed = await compressImageFile(file);
        const imgInput = document.getElementById("product-image-input");
        const preview = document.getElementById("product-image-preview");
        if (imgInput) imgInput.value = compressed;
        if (preview) preview.src = compressed;
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message || "Failed to process image. Please choose a preset asset.";
          errEl.hidden = false;
        }
        e.target.value = "";
      }
    }
  });

  root.addEventListener("click", async (e) => {
    if (e.target.closest("#add-product-btn") || e.target.closest("#empty-add-product-btn")) {
      showForm = true;
      editingId = null;
      feedback = null;
      await render();
      return;
    }

    if (e.target.closest("#reset-product-filters")) {
      search = "";
      categoryFilter = "All";
      statusFilter = "all";
      await render();
      return;
    }

    if (e.target.closest("#cancel-product-form")) {
      showForm = false;
      editingId = null;
      await render();
      return;
    }

    const editBtn = e.target.closest("[data-edit-product]");
    if (editBtn) {
      editingId = editBtn.dataset.editProduct;
      showForm = true;
      feedback = null;
      await render();
      return;
    }

    const delBtn = e.target.closest("[data-delete-product]");
    if (delBtn) {
      const id = delBtn.dataset.deleteProduct;
      const prod = await getProductById(id);
      if (!prod) return;
      if (!confirm(`Delete or deactivate "${prod.name}"? Products referenced by historical orders will be marked inactive to preserve order records.`)) {
        return;
      }
      try {
        const orders = await getOrders();
        const res = await deleteOrDeactivateProduct(id, orders);
        feedback = res.ok
          ? {
              ok: true,
              text:
                res.mode === "deactivated"
                  ? `"${prod.name}" has existing order records and was marked Inactive.`
                  : `"${prod.name}" was deleted.`,
            }
          : { ok: false, text: res.error };
      } catch (err) {
        feedback = { ok: false, text: err.message };
      }
      await render();
    }
  });

  async function handleProductFormSubmit(e) {
    e.preventDefault();
    e.stopPropagation();
    if (isSaving) return;

    const form = e.currentTarget;
    const submitBtn = form.querySelector('button[type="submit"]');
    const errEl = document.getElementById("product-form-error");
    if (errEl) errEl.hidden = true;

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

    isSaving = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Saving...";
    }

    try {
      const res = await saveProduct(raw);
      if (!res.ok) {
        if (errEl) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          errEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
        return;
      }

      showForm = false;
      editingId = null;
      feedback = { ok: true, text: `Saved "${res.product.name}". Storefront updated.` };
      await render();
    } catch (err) {
      console.error("Failed to save product:", err);
      if (errEl) {
        errEl.textContent = err.message || "Failed to save product.";
        errEl.hidden = false;
        errEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    } finally {
      isSaving = false;
      if (submitBtn && document.body.contains(submitBtn)) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Save Product";
      }
    }
  }

  render();
}
