import { requireAdmin } from "../../services/authService.js";
import { getOrders } from "../../services/orderService.js";
import {
  deleteOrDeactivateProduct,
  getCategories,
  getProductById,
  getProducts,
} from "../../services/productService.js";
import { getProductPricing } from "../../utils/promotions.js";
import { formatPrice, resolveAssetUrl } from "../../utils/utils.js";
import { initAdminShell } from "../../components/admin/AdminShell.js";
import AdminEmptyState from "../../components/admin/AdminEmptyState.js";
import { consumeQueuedAdminToast, showAdminToast } from "../../components/admin/AdminToast.js";
import { routes } from "../../utils/routes.js";

const session = requireAdmin();
if (session) {
  initAdminShell("products", "Products", session);
  const root = document.getElementById("admin-products-root");

  let search = "";
  let categoryFilter = "All";
  let statusFilter = "all";
  let feedback = null;

  async function render() {
    try {
      const [allProducts, categories] = await Promise.all([
        getProducts({ includeInactive: true }),
        getCategories(),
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
    }
  });

  root.addEventListener("click", async (e) => {
    if (e.target.closest("#add-product-btn") || e.target.closest("#empty-add-product-btn")) {
      location.href = routes.adminProductAdd();
      return;
    }

    if (e.target.closest("#reset-product-filters")) {
      search = "";
      categoryFilter = "All";
      statusFilter = "all";
      await render();
      return;
    }

    const editBtn = e.target.closest("[data-edit-product]");
    if (editBtn) {
      location.href = routes.adminProductAdd(editBtn.dataset.editProduct);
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
        if (res.ok) {
          const msg =
            res.mode === "deactivated"
              ? `"${prod.name}" has existing order records and was marked Inactive.`
              : `"${prod.name}" was deleted.`;
          feedback = { ok: true, text: msg };
          showAdminToast(msg, { type: res.mode === "deactivated" ? "warning" : "success" });
        } else {
          feedback = { ok: false, text: res.error };
          showAdminToast(res.error || "Failed to delete product.", { type: "error" });
        }
      } catch (err) {
        feedback = { ok: false, text: err.message };
        showAdminToast(err.message || "Failed to delete product.", { type: "error" });
      }
      await render();
    }
  });

  window.addEventListener("trendora:inventory-updated", () => render());
  consumeQueuedAdminToast();
  render();
}
