import { requireAdmin } from "../../services/authService.js";
import { adjustStock, getInventoryItems, LOW_STOCK_THRESHOLD } from "../../services/inventoryService.js";
import { getCategories } from "../../services/productService.js";
import { initAdminShell } from "../../components/admin/AdminShell.js";
import AdminEmptyState from "../../components/admin/AdminEmptyState.js";
import InventoryTable from "../../components/admin/InventoryTable.js";

const session = requireAdmin();
if (session) {
  initAdminShell("inventory", "Inventory", session);
  const root = document.getElementById("admin-inventory-root");

  let search = "";
  let categoryFilter = "All";
  let statusFilter = "all";
  let feedback = null;

  async function render() {
    try {
      const [items, categories] = await Promise.all([
        getInventoryItems(LOW_STOCK_THRESHOLD),
        getCategories(),
      ]);

      const filtered = items.filter((item) => {
        const q = search.trim().toLowerCase();
        const matchesQ =
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.variantLabel.toLowerCase().includes(q);
        const matchesCat = categoryFilter === "All" || item.category === categoryFilter;
        const matchesStatus = statusFilter === "all" || item.stockStatus.key === statusFilter;
        return matchesQ && matchesCat && matchesStatus;
      });

      const invBody = !items.length
        ? AdminEmptyState({
            iconName: "bag",
            title: "No inventory available",
            description: "Your product inventory will appear here.",
          })
        : !filtered.length
        ? AdminEmptyState({
            iconName: "search",
            title: search.trim() ? "No matching inventory" : "No items match this filter",
            description: search.trim()
              ? `No inventory items matched "${search.trim()}".`
              : "Try selecting a different category or stock status filter.",
            actionLabel: "Reset filters",
            actionId: "reset-inv-filters",
          })
        : InventoryTable(filtered);

      root.innerHTML = `
        ${feedback ? `<div class="admin-msg ${feedback.ok ? "is-success" : "is-error"}">${feedback.text}</div>` : ""}

        <section class="admin-panel admin-panel-main" aria-label="Inventory management">
          <div class="admin-panel-head">
            <h2>Stock Levels (${filtered.length} items)</h2>
            <span class="muted small">Low-stock threshold: ${LOW_STOCK_THRESHOLD} units</span>
          </div>

          <div class="admin-toolbar">
            <input type="search" id="inv-search" class="input" value="${search}" placeholder="Search product, variant...">
            <select id="inv-cat-filter" class="select">
              <option value="All">All categories</option>
              ${categories
                .map(
                  (c) =>
                    `<option value="${c.name}" ${c.name === categoryFilter ? "selected" : ""}>${c.name}</option>`
                )
                .join("")}
            </select>
            <select id="inv-status-filter" class="select">
              <option value="all" ${statusFilter === "all" ? "selected" : ""}>All stock statuses</option>
              <option value="in_stock" ${statusFilter === "in_stock" ? "selected" : ""}>In Stock</option>
              <option value="low_stock" ${statusFilter === "low_stock" ? "selected" : ""}>Low Stock</option>
              <option value="out_of_stock" ${statusFilter === "out_of_stock" ? "selected" : ""}>Out of Stock</option>
            </select>
          </div>

          ${invBody}
        </section>
      `;
    } catch (err) {
      root.innerHTML = `<div class="admin-msg is-error">${err.message}</div>`;
    }
  }

  root.addEventListener("input", async (e) => {
    if (e.target.id === "inv-search") {
      search = e.target.value;
      await render();
      const input = document.getElementById("inv-search");
      if (input) {
        input.focus();
        input.setSelectionRange(search.length, search.length);
      }
    }
  });

  root.addEventListener("change", async (e) => {
    if (e.target.id === "inv-cat-filter") {
      categoryFilter = e.target.value;
      await render();
    } else if (e.target.id === "inv-status-filter") {
      statusFilter = e.target.value;
      await render();
    }
  });

  root.addEventListener("click", async (e) => {
    if (e.target.closest("#reset-inv-filters")) {
      search = "";
      categoryFilter = "All";
      statusFilter = "all";
      await render();
      return;
    }

    const row = e.target.closest("tr[data-inv-product]");
    if (!row) return;

    const productId = row.dataset.invProduct;
    const variantId = row.dataset.invVariant || null;

    try {
      if (e.target.closest("[data-inv-dec]")) {
        const res = await adjustStock(productId, variantId, { mode: "delta", value: -1 });
        feedback = res.ok ? { ok: true, text: `Stock updated to ${res.stock}.` } : { ok: false, text: res.error };
        await render();
        return;
      }

      if (e.target.closest("[data-inv-inc]")) {
        const res = await adjustStock(productId, variantId, { mode: "delta", value: 1 });
        feedback = res.ok ? { ok: true, text: `Stock updated to ${res.stock}.` } : { ok: false, text: res.error };
        await render();
        return;
      }

      if (e.target.closest("[data-inv-set]")) {
        const val = row.querySelector(".inv-adjust-input")?.value;
        const res = await adjustStock(productId, variantId, { mode: "set", value: Number(val) });
        feedback = res.ok ? { ok: true, text: `Stock set to ${res.stock}.` } : { ok: false, text: res.error };
        await render();
      }
    } catch (err) {
      feedback = { ok: false, text: err.message };
      await render();
    }
  });

  render();
}
