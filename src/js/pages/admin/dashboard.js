import { requireAdmin } from "../../services/authService.js";
import { getDashboardMetrics } from "../../services/adminService.js";
import { ORDER_STATUS_LABELS } from "../../services/orderService.js";
import { formatPrice } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";
import { initAdminShell } from "../../components/admin/AdminShell.js";
import StatCard from "../../components/admin/StatCard.js";

const session = requireAdmin();
if (session) {
  initAdminShell("dashboard", "Dashboard", session);
  const root = document.getElementById("admin-dashboard-root");

  (async () => {
    try {
      const m = await getDashboardMetrics();

      root.innerHTML = `
        <section class="stat-grid" aria-label="Dashboard summary">
          ${StatCard({ label: "Total Products", value: m.totalProducts, sub: `${m.activeProducts} active in catalog` })}
          ${StatCard({ label: "Total Orders", value: m.totalOrders })}
          ${StatCard({ label: "Pending Orders", value: m.pendingOrdersCount })}
          ${StatCard({ label: "Total Customers", value: m.totalCustomers })}
          ${StatCard({ label: "Low / Out of Stock", value: m.lowStockCount, sub: "Threshold: 5 units or fewer" })}
          ${StatCard({
            label: "Simulated Sales (Completed)",
            value: formatPrice(m.simulatedSales),
            sub: `${m.completedOrdersCount} delivered/paid · demo data only`,
          })}
        </section>

        <div class="admin-two-col">
          <section class="admin-panel" aria-label="Recent orders">
            <div class="admin-panel-head">
              <h2>Recent Orders</h2>
              <a href="${routes.adminOrders()}" class="see-all">View all</a>
            </div>
            ${
              m.recentOrders.length
                ? `<div class="admin-table-wrap">
                     <table class="admin-table">
                       <thead>
                         <tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr>
                       </thead>
                       <tbody>
                         ${m.recentOrders
                           .map(
                             (o) => `
                           <tr>
                             <td><strong>${o.orderNumber}</strong></td>
                             <td>${o.customerName || o.address?.recipient || "Guest"}</td>
                             <td>${formatPrice(o.pricing.total)}</td>
                             <td><span class="status-badge status-${o.status}">${ORDER_STATUS_LABELS[o.status] || o.status}</span></td>
                           </tr>`
                           )
                           .join("")}
                       </tbody>
                     </table>
                   </div>`
                : `<p class="muted">No orders placed yet.</p>`
            }
          </section>

          <section class="admin-panel" aria-label="Low stock products">
            <div class="admin-panel-head">
              <h2>Low Stock Alerts</h2>
              <a href="${routes.adminInventory()}" class="see-all">Manage inventory</a>
            </div>
            ${
              m.lowStockItems.length
                ? `<div class="admin-table-wrap">
                     <table class="admin-table">
                       <thead>
                         <tr><th>Product</th><th>Stock</th><th>Status</th></tr>
                       </thead>
                       <tbody>
                         ${m.lowStockItems
                           .map(
                             (i) => `
                           <tr>
                             <td>
                               <strong>${i.name}</strong>
                               ${i.variantLabel ? `<div class="muted small">${i.variantLabel}</div>` : ""}
                             </td>
                             <td><strong>${i.stock}</strong></td>
                             <td><span class="stock-pill stock-${i.stockStatus.key}">${i.stockStatus.label}</span></td>
                           </tr>`
                           )
                           .join("")}
                       </tbody>
                     </table>
                   </div>`
                : `<p class="muted">All products and variants have healthy stock levels.</p>`
            }
          </section>
        </div>
      `;
    } catch (err) {
      root.innerHTML = `<div class="admin-msg is-error">${err.message}</div>`;
    }
  })();
}
