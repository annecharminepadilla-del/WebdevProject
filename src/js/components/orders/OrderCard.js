import { formatPrice, resolveAssetUrl } from "../../utils/utils.js";
import { ORDER_STATUS_LABELS } from "../../services/orderService.js";
import { routes } from "../../utils/routes.js";

export default function OrderCard(order) {
  const dateStr = new Date(order.createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const totalUnits = order.items.reduce((sum, i) => sum + i.quantity, 0);
  const previewItems = order.items.slice(0, 3);
  const extraCount = order.items.length - previewItems.length;
  const statusLabel = ORDER_STATUS_LABELS[order.status] || order.status;

  return `
    <article class="order-card">
      <div class="order-card-head">
        <div>
          <strong class="order-number">${order.orderNumber}</strong>
          <span class="muted small"> · Placed on ${dateStr}</span>
        </div>
        <span class="status-badge status-${order.status}">${statusLabel}</span>
      </div>

      <div class="order-card-body">
        <div class="order-thumbs">
          ${previewItems
            .map(
              (item) =>
                `<img src="${resolveAssetUrl(item.image)}" alt="${item.name}" width="56" height="56" loading="lazy">`
            )
            .join("")}
          ${extraCount > 0 ? `<span class="order-extra-count">+${extraCount}</span>` : ""}
        </div>

        <div class="order-card-meta">
          <p class="order-preview-names">
            ${previewItems.map((i) => i.name).join(", ")}${extraCount > 0 ? ` and ${extraCount} more` : ""}
          </p>
          <span class="muted small">${totalUnits} ${totalUnits === 1 ? "item" : "items"} · ${order.payment.label}</span>
        </div>

        <div class="order-card-total">
          <span class="muted small">Total</span>
          <strong>${formatPrice(order.pricing.total)}</strong>
        </div>
      </div>

      <div class="order-card-foot">
        <a href="${routes.orderDetails(order._id)}" class="btn btn-soft btn-sm">View Details</a>
      </div>
    </article>`;
}
