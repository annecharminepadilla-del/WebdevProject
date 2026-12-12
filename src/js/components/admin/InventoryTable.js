import { resolveAssetUrl } from "../../utils/utils.js";

export default function InventoryTable(rows) {
  if (!rows.length) {
    return `<p class="muted">No inventory items match your filters.</p>`;
  }

  return `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>Product</th>
            <th>Category</th>
            <th>Current Stock</th>
            <th>Status</th>
            <th>Adjust Stock</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `
            <tr data-inv-product="${r.productId}" data-inv-variant="${r.variantId || ""}">
              <td>
                <div class="admin-product-cell">
                  <img src="${resolveAssetUrl(r.image)}" alt="${r.name}" class="admin-thumb" width="44" height="44">
                  <div>
                    <strong>${r.name}</strong>
                    ${r.variantLabel ? `<div class="muted small">${r.variantLabel}</div>` : ""}
                  </div>
                </div>
              </td>
              <td>${r.category}</td>
              <td><strong>${r.stock}</strong></td>
              <td><span class="stock-pill stock-${r.stockStatus.key}">${r.stockStatus.label}</span></td>
              <td>
                <div class="inv-adjust-group">
                  <button type="button" class="btn btn-soft btn-sm" data-inv-dec>-</button>
                  <input type="number" class="inv-adjust-input" min="0" value="${r.stock}" aria-label="Set stock for ${r.name}">
                  <button type="button" class="btn btn-soft btn-sm" data-inv-inc>+</button>
                  <button type="button" class="btn btn-primary btn-sm" data-inv-set>Set</button>
                </div>
              </td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>`;
}
