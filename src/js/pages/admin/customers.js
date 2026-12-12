import { requireAdmin } from "../../services/authService.js";
import { getCustomersWithStats } from "../../services/adminService.js";
import { ORDER_STATUS_LABELS } from "../../services/orderService.js";
import { formatPrice } from "../../utils/utils.js";
import { initAdminShell } from "../../components/admin/AdminShell.js";
import AdminEmptyState from "../../components/admin/AdminEmptyState.js";

const session = requireAdmin();
if (session) {
  initAdminShell("customers", "Customers", session);
  const root = document.getElementById("admin-customers-root");

  let selectedCustomerId = null;

  async function render() {
    try {
      const customers = await getCustomersWithStats();
      const selected = selectedCustomerId
        ? customers.find((c) => c.id === selectedCustomerId)
        : null;

      const customersBody = customers.length
        ? `<div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Contact</th>
                  <th>Registered</th>
                  <th>Total Orders</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${customers
                  .map((c) => {
                    const regDate = new Date(c.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    });
                    return `
                      <tr>
                        <td><strong>${c.fullName}</strong></td>
                        <td>${c.email}</td>
                        <td>${c.contactNumber || "—"}</td>
                        <td>${regDate}</td>
                        <td><strong>${c.totalOrders}</strong></td>
                        <td><span class="status-badge status-delivered">${c.status}</span></td>
                        <td>
                          <button type="button" class="btn btn-soft btn-sm" data-view-customer="${c.id}">View Orders</button>
                        </td>
                      </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>`
        : AdminEmptyState({
            iconName: "shield",
            title: "No customers yet",
            description: "Registered customers will appear here.",
          });

      root.innerHTML = `
        ${
          selected
            ? `<section class="admin-panel" aria-label="Customer orders">
                 <div class="admin-panel-head">
                   <h2>${selected.fullName} — Orders (${selected.orders.length})</h2>
                   <button type="button" class="btn btn-soft btn-sm" id="close-customer-orders">Close</button>
                 </div>
                 <p class="muted small">Email: ${selected.email} ${selected.contactNumber ? `· Contact: ${selected.contactNumber}` : ""}</p>
                 ${
                   selected.orders.length
                     ? `<div class="admin-table-wrap">
                          <table class="admin-table">
                            <thead><tr><th>Order #</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
                            <tbody>
                              ${selected.orders
                                .map(
                                  (o) => `
                                <tr>
                                  <td><strong>${o.orderNumber}</strong></td>
                                  <td>${new Date(o.createdAt).toLocaleDateString()}</td>
                                  <td>${formatPrice(o.pricing.total)}</td>
                                  <td><span class="status-badge status-${o.status}">${ORDER_STATUS_LABELS[o.status] || o.status}</span></td>
                                </tr>`
                                )
                                .join("")}
                            </tbody>
                          </table>
                        </div>`
                     : `<p class="muted">This customer has not placed any orders yet.</p>`
                 }
               </section>`
            : ""
        }

        <section class="admin-panel admin-panel-main" aria-label="Customer list">
          <div class="admin-panel-head">
            <h2>Registered Customers (${customers.length})</h2>
          </div>
          ${customersBody}
        </section>
      `;
    } catch (err) {
      root.innerHTML = `<div class="admin-msg is-error">${err.message}</div>`;
    }
  }

  root.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-view-customer]");
    if (btn) {
      selectedCustomerId = btn.dataset.viewCustomer;
      await render();
      return;
    }
    if (e.target.closest("#close-customer-orders")) {
      selectedCustomerId = null;
      await render();
    }
  });

  render();
}
