import "../../utils/layout.js";
import { requireCustomer } from "../../services/authService.js";
import { formatAddressLine } from "../../services/addressService.js";
import { getOrderById } from "../../services/orderService.js";
import { formatPrice, icon } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";

const session = requireCustomer();
const root = document.getElementById("confirmation-root");
const orderId = new URLSearchParams(location.search).get("id");

async function initConfirmation() {
  if (!session) return;

  try {
    const order = await getOrderById(orderId);
    if (!order) {
      root.innerHTML = `
        <div class="empty-state" style="margin-top:48px">
          <h1>Order not found</h1>
          <p class="muted">We could not find that order record.</p>
          <div class="confirmation-actions">
            <a href="${routes.orders()}" class="btn btn-primary">View My Orders</a>
            <a href="${routes.shop()}" class="btn btn-soft">Continue Shopping</a>
          </div>
        </div>`;
      return;
    }

    const dateStr = new Date(order.createdAt).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    const totalUnits = order.items.reduce((sum, i) => sum + i.quantity, 0);

    root.innerHTML = `
      <section class="confirmation-card" aria-label="Order confirmation">
        <span class="confirmation-icon">${icon("shield", 32)}</span>
        <div>
          <span class="chip">ORDER CONFIRMED</span>
          <h1 style="margin-top:10px">Thank you! Your order has been placed.</h1>
          <p class="muted" style="margin-top:6px">
            Your order is currently <strong>pending</strong>. Payment selection (${order.payment.label}) has been recorded with your order.
          </p>
        </div>

        <div class="confirmation-meta">
          <div>
            <span class="muted small">Order number</span>
            <strong>${order.orderNumber}</strong>
          </div>
          <div>
            <span class="muted small">Order date</span>
            <strong>${dateStr}</strong>
          </div>
          <div>
            <span class="muted small">Purchased items</span>
            <strong>${totalUnits} ${totalUnits === 1 ? "item" : "items"} (${order.items.length} ${order.items.length === 1 ? "product" : "products"})</strong>
          </div>
          <div>
            <span class="muted small">Final payable amount</span>
            <strong class="text-primary">${formatPrice(order.pricing.total)}</strong>
          </div>
          <div>
            <span class="muted small">Selected payment method</span>
            <strong>${order.payment.label}</strong>
          </div>
          <div>
            <span class="muted small">Delivery address</span>
            <strong>${order.address.recipient}</strong>
            <span class="muted small">${formatAddressLine(order.address)}</span>
          </div>
        </div>

        <div class="confirmation-actions">
          <a href="${routes.orderDetails(order.id)}" class="btn btn-primary">View Order Details</a>
          <a href="${routes.orders()}" class="btn btn-soft">View My Orders</a>
          <a href="${routes.shop()}" class="btn btn-soft">Continue Shopping</a>
        </div>
      </section>`;
  } catch (err) {
    root.innerHTML = `
      <div class="empty-state" style="margin-top:48px">
        <h1>Unable to load order confirmation</h1>
        <p class="muted">${err.message}</p>
        <a href="${routes.orders()}" class="btn btn-primary">View My Orders</a>
      </div>`;
  }
}

initConfirmation();
