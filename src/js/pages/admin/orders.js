import { requireAdmin } from "../../services/authService.js";
import { formatAddressLine } from "../../services/addressService.js";
import {
  ALLOWED_STATUS_TRANSITIONS,
  getOrderById,
  getOrders,
  ORDER_STATUS_LABELS,
  updateOrderStatus,
} from "../../services/orderService.js";
import { formatPrice } from "../../utils/utils.js";
import { initAdminShell } from "../../components/admin/AdminShell.js";
import AdminEmptyState from "../../components/admin/AdminEmptyState.js";
import OrderItem from "../../components/orders/OrderItem.js";

const session = requireAdmin();
if (session) {
  initAdminShell("orders", "Orders", session);
  const root = document.getElementById("admin-orders-root");

  let statusFilter = "all";
  let selectedOrderId = null;
  let feedback = null;

  function renderOrderDetailPanel(order) {
    if (!order) return "";
    const allowed = ALLOWED_STATUS_TRANSITIONS[order.status] || [];

    return `
      <section class="admin-panel" aria-label="Order details">
        <div class="admin-panel-head">
          <h2>Order ${order.orderNumber}</h2>
          <button type="button" class="btn btn-soft btn-sm" id="close-order-detail">Close</button>
        </div>

        <div class="admin-two-col">
          <div style="display:grid;gap:8px;font-size:14px">
            <strong>Customer &amp; Delivery</strong>
            <span>Customer: ${order.customerName || order.address.recipient} ${order.customerEmail ? `(${order.customerEmail})` : ""}</span>
            <span>Contact: ${order.address.contactNumber}</span>
            <span>Address: ${formatAddressLine(order.address)}</span>
            <span>Shipping: ${order.shipping.label} (${formatPrice(order.shipping.fee)})</span>
          </div>
          <div style="display:grid;gap:8px;font-size:14px">
            <strong>Payment &amp; Summary</strong>
            <span>Method: ${order.payment.label} (Simulated · ${order.payment.status})</span>
            <span>Subtotal: ${formatPrice(order.pricing.subtotal)}</span>
            <span>Shipping: ${formatPrice(order.pricing.shippingFee)}</span>
            ${order.voucher ? `<span>Voucher (${order.voucher.code}): −${formatPrice(order.voucher.discount)}</span>` : ""}
            <strong>Total: ${formatPrice(order.pricing.total)}</strong>
          </div>
        </div>

        <div class="order-line-items">
          ${order.items.map(OrderItem).join("")}
        </div>

        <div class="admin-toolbar">
          <label class="admin-field" style="min-width:220px">
            <span>Update Order Status (Current: ${ORDER_STATUS_LABELS[order.status]})</span>
            <select id="admin-status-select" ${allowed.length === 0 ? "disabled" : ""}>
              <option value="${order.status}">${ORDER_STATUS_LABELS[order.status]} (Current)</option>
              ${allowed
                .map((s) => `<option value="${s}">${ORDER_STATUS_LABELS[s]}</option>`)
                .join("")}
            </select>
          </label>
          ${
            allowed.length > 0
              ? `<button type="button" class="btn btn-primary btn-sm" data-update-status="${order.id}">Apply Status</button>`
              : `<span class="muted small">Terminal status — no further transitions allowed.</span>`
          }
        </div>
      </section>
    `;
  }

  async function render() {
    try {
      const [orders, detailOrder] = await Promise.all([
        getOrders(),
        selectedOrderId ? getOrderById(selectedOrderId) : Promise.resolve(null),
      ]);

      const filtered =
        statusFilter === "all" ? orders : orders.filter((o) => o.status === statusFilter);

      const ordersBody = !orders.length
        ? AdminEmptyState({
            iconName: "cart",
            title: "No orders yet",
            description: "Customer orders will appear here once someone places an order.",
          })
        : !filtered.length
        ? AdminEmptyState({
            iconName: "search",
            title: "No matching orders",
            description: `No orders with status "${ORDER_STATUS_LABELS[statusFilter] || statusFilter}".`,
            actionLabel: "Reset filter",
            actionId: "reset-orders-filter",
          })
        : `<div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${filtered
                  .map((o) => {
                    const dateStr = new Date(o.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    });
                    return `
                      <tr>
                        <td><strong>${o.orderNumber}</strong></td>
                        <td>${o.customerName || o.address.recipient}</td>
                        <td>${dateStr}</td>
                        <td><strong>${formatPrice(o.pricing.total)}</strong></td>
                        <td>${o.payment.label} <span class="muted small">(${o.payment.status} · simulated)</span></td>
                        <td><span class="status-badge status-${o.status}">${ORDER_STATUS_LABELS[o.status] || o.status}</span></td>
                        <td>
                          <button type="button" class="btn btn-soft btn-sm" data-view-order="${o.id}">Details</button>
                        </td>
                      </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>`;

      root.innerHTML = `
        ${feedback ? `<div class="admin-msg ${feedback.ok ? "is-success" : "is-error"}">${feedback.text}</div>` : ""}

        ${renderOrderDetailPanel(detailOrder)}

        <section class="admin-panel admin-panel-main" aria-label="Customer orders">
          <div class="admin-panel-head">
            <h2>Orders (${filtered.length})</h2>
            <div class="admin-toolbar">
              <select id="orders-status-filter" class="select" aria-label="Filter orders by status">
                <option value="all" ${statusFilter === "all" ? "selected" : ""}>All statuses</option>
                ${Object.entries(ORDER_STATUS_LABELS)
                  .map(
                    ([k, label]) =>
                      `<option value="${k}" ${statusFilter === k ? "selected" : ""}>${label}</option>`
                  )
                  .join("")}
              </select>
            </div>
          </div>
          ${ordersBody}
        </section>
      `;
    } catch (err) {
      root.innerHTML = `<div class="admin-msg is-error">${err.message}</div>`;
    }
  }

  root.addEventListener("change", async (e) => {
    if (e.target.id === "orders-status-filter") {
      statusFilter = e.target.value;
      await render();
    }
  });

  root.addEventListener("click", async (e) => {
    const viewBtn = e.target.closest("[data-view-order]");
    if (viewBtn) {
      selectedOrderId = viewBtn.dataset.viewOrder;
      feedback = null;
      await render();
      return;
    }

    if (e.target.closest("#reset-orders-filter")) {
      statusFilter = "all";
      await render();
      return;
    }

    if (e.target.closest("#close-order-detail")) {
      selectedOrderId = null;
      await render();
      return;
    }

    const updateBtn = e.target.closest("[data-update-status]");
    if (updateBtn) {
      try {
        const nextStatus = document.getElementById("admin-status-select")?.value;
        const res = await updateOrderStatus(updateBtn.dataset.updateStatus, nextStatus);
        feedback = res.ok
          ? {
              ok: true,
              text:
                nextStatus === "cancelled"
                  ? "Order cancelled and inventory restored."
                  : `Order status updated to ${ORDER_STATUS_LABELS[nextStatus]}.`,
            }
          : { ok: false, text: res.error };
      } catch (err) {
        feedback = { ok: false, text: err.message };
      }
      await render();
    }
  });

  render();
}
