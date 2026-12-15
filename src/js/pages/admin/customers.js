import { requireAdmin } from "../../services/authService.js";
import { getCustomersWithStats } from "../../services/adminService.js";
import { ORDER_STATUS_LABELS } from "../../services/orderService.js";
import { formatPrice } from "../../utils/utils.js";
import { initAdminShell } from "../../components/admin/AdminShell.js";
import AdminEmptyState from "../../components/admin/AdminEmptyState.js";
import { openAdminModal } from "../../components/admin/AdminModal.js";
import { showAdminToast } from "../../components/admin/AdminToast.js";

const session = requireAdmin();
if (session) {
  initAdminShell("customers", "Customers", session);
  const root = document.getElementById("admin-customers-root");

  let customersCache = [];

  function openCustomerOrdersModal(customer) {
    if (!customer) return;
    const bodyHtml = customer.orders.length
      ? `<div class="admin-table-wrap">
           <table class="admin-table">
             <thead><tr><th>Order #</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
             <tbody>
               ${customer.orders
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
      : `<p class="muted" style="margin:0">This customer has not placed any orders yet.</p>`;

    openAdminModal({
      title: `${customer.fullName} — Orders (${customer.orders.length})`,
      description: `${customer.email}${customer.contactNumber ? ` · ${customer.contactNumber}` : ""}`,
      bodyHtml,
      wide: true,
      showSubmit: false,
      cancelLabel: "Close",
    });
  }

  async function render() {
    try {
      const customers = await getCustomersWithStats();
      customersCache = customers;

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
        <section class="admin-panel admin-panel-main" aria-label="Registered customers">
          <div class="admin-panel-head">
            <h2>Registered Customers (${customers.length})</h2>
          </div>
          ${customersBody}
        </section>
      `;
    } catch (err) {
      root.innerHTML = `<div class="admin-msg is-error">${err.message}</div>`;
      showAdminToast(err.message || "Failed to load customers.", { type: "error" });
    }
  }

  root.addEventListener("click", (e) => {
    const viewBtn = e.target.closest("[data-view-customer]");
    if (viewBtn) {
      const customer = customersCache.find((c) => String(c.id) === String(viewBtn.dataset.viewCustomer));
      if (customer) openCustomerOrdersModal(customer);
    }
  });

  render();
}
