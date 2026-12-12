import "../../utils/layout.js";
import { requireCustomer } from "../../services/authService.js";
import { formatAddressLine } from "../../services/addressService.js";
import {
  canCancelOrder,
  cancelOrder,
  getOrderById,
  ORDER_STATUS_LABELS,
} from "../../services/orderService.js";
import { formatPrice } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";
import OrderTimeline from "../../components/orders/OrderTimeline.js";
import OrderItem from "../../components/orders/OrderItem.js";

const root = document.getElementById("order-details-root");
const orderId = new URLSearchParams(location.search).get("id");

async function renderOrderDetails() {
  try {
    const order = await getOrderById(orderId);

    if (!order) {
      root.innerHTML = `
        <div class="empty-state" style="margin-top:48px">
          <h1>Order not found</h1>
          <p class="muted">We could not find an order matching that ID or order number.</p>
          <a href="${routes.orders()}" class="btn btn-primary">Back to My Orders</a>
        </div>`;
      return;
    }

    document.title = `${order.orderNumber} | Trendora`;
    const dateStr = new Date(order.createdAt).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    const statusLabel = ORDER_STATUS_LABELS[order.status] || order.status;
    const allowCancel = canCancelOrder(order);

    root.innerHTML = `
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="${routes.home()}">Home</a><span>/</span>
        <a href="${routes.orders()}">My Orders</a><span>/</span>
        <span aria-current="page">${order.orderNumber}</span>
      </nav>

      <div class="order-details-layout">
        <div class="order-details-main">
          <section class="detail-card order-header-card" aria-label="Order header">
            <div>
              <span class="muted small">Order number</span>
              <h1>${order.orderNumber}</h1>
              <p class="muted small">Placed on ${dateStr}</p>
            </div>
            <div class="order-header-badges">
              <span class="status-badge status-${order.status}">${statusLabel}</span>
              <span class="status-badge">Payment: ${order.payment.status}</span>
            </div>
          </section>

          <section class="detail-card" aria-label="Order progress">
            <h2>Order Progress</h2>
            ${OrderTimeline(order.status)}
          </section>

          <section class="detail-card" aria-label="Purchased items">
            <h2>Purchased Items (${order.items.length})</h2>
            <div class="order-line-items">
              ${order.items.map(OrderItem).join("")}
            </div>
          </section>

          <section class="detail-card" aria-label="Delivery and payment information">
            <h2>Delivery Information</h2>
            <div class="info-kv">
              <div class="info-kv-row">
                <span class="muted">Recipient</span>
                <strong>${order.address.recipient}</strong>
              </div>
              <div class="info-kv-row">
                <span class="muted">Contact number</span>
                <strong>${order.address.contactNumber}</strong>
              </div>
              <div class="info-kv-row">
                <span class="muted">Delivery address</span>
                <strong style="text-align:right">${formatAddressLine(order.address)}</strong>
              </div>
              <div class="info-kv-row">
                <span class="muted">Shipping method</span>
                <strong>${order.shipping.label} (${order.shipping.eta})</strong>
              </div>
            </div>

            <hr style="margin:6px 0">

            <h2>Payment Information</h2>
            <div class="info-kv">
              <div class="info-kv-row">
                <span class="muted">Payment method</span>
                <strong>${order.payment.label}</strong>
              </div>
              <div class="info-kv-row">
                <span class="muted">Payment status</span>
                <strong style="text-transform:capitalize">${order.payment.status}</strong>
              </div>
              ${
                order.voucher
                  ? `<div class="info-kv-row text-primary">
                       <span>Voucher applied</span>
                       <strong>${order.voucher.code} (−${formatPrice(order.voucher.discount)})</strong>
                     </div>`
                  : ""
              }
            </div>
          </section>
        </div>

        <aside class="summary-sticky">
          <div class="summary-card">
            <h2>Pricing Breakdown</h2>
            <div class="summary-rows">
              <div class="summary-row">
                <span class="muted">Merchandise subtotal</span>
                <strong>${formatPrice(order.pricing.subtotal)}</strong>
              </div>
              <div class="summary-row">
                <span class="muted">Shipping fee</span>
                <strong>${formatPrice(order.pricing.shippingFee)}</strong>
              </div>
              ${
                order.pricing.discount > 0
                  ? `<div class="summary-row text-primary">
                       <span>Voucher discount</span>
                       <strong>−${formatPrice(order.pricing.discount)}</strong>
                     </div>`
                  : ""
              }
            </div>

            <hr>

            <div class="summary-total">
              <span>Total amount</span>
              <strong>${formatPrice(order.pricing.total)}</strong>
            </div>

            <div style="display:grid;gap:10px;margin-top:6px">
              ${
                allowCancel
                  ? `<button type="button" id="cancel-order-btn" class="btn btn-soft btn-block text-coral">Cancel Order</button>`
                  : ""
              }
              <a href="${routes.shop()}" class="btn btn-primary btn-block">Continue Shopping</a>
              <a href="${routes.orders()}" class="btn btn-soft btn-block">Back to My Orders</a>
            </div>
          </div>
        </aside>
      </div>`;
  } catch (err) {
    root.innerHTML = `
      <div class="empty-state" style="margin-top:48px">
        <h1>Unable to load order</h1>
        <p class="muted">${err.message}</p>
        <a href="${routes.orders()}" class="btn btn-primary">Back to My Orders</a>
      </div>`;
  }
}

const session = requireCustomer();
if (session) {
  root?.addEventListener("click", async (e) => {
    if (e.target.id !== "cancel-order-btn") return;
    const order = await getOrderById(orderId);
    if (!order) return;

    const res = await cancelOrder(order.id);
    if (res.ok) {
      await renderOrderDetails();
    }
  });

  renderOrderDetails();
}
