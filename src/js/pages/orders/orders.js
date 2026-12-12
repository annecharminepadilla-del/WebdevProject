import "../../utils/layout.js";
import { requireCustomer } from "../../services/authService.js";
import { getOrders } from "../../services/orderService.js";
import { mount } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";
import FilterTabs from "../../components/common/FilterTabs.js";
import OrderCard from "../../components/orders/OrderCard.js";

const shopLink = document.getElementById("orders-shop-link");
if (shopLink) shopLink.href = routes.shop();

const STATUS_FILTERS = ["All", "Pending", "Processing", "Shipped", "Delivered", "Cancelled"];
const tabsEl = document.getElementById("orders-filter-tabs");
const listEl = document.getElementById("orders-list");
const subtitleEl = document.getElementById("orders-subtitle");

let activeFilter = "All";

async function renderOrders(session) {
  try {
    const allOrders = await getOrders({ customerId: session.userId });
    const filtered =
      activeFilter === "All"
        ? allOrders
        : allOrders.filter((o) => o.status === activeFilter.toLowerCase());

    if (subtitleEl) {
      subtitleEl.textContent = allOrders.length
        ? `${allOrders.length} ${allOrders.length === 1 ? "order" : "orders"} placed`
        : "You haven't placed any orders yet";
    }

    if (!allOrders.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <h2>No orders yet</h2>
          <p class="muted">When you place an order, it will appear here so you can track its status.</p>
          <a href="${routes.shop()}" class="btn btn-primary">Start Shopping</a>
        </div>`;
      return;
    }

    listEl.innerHTML = filtered.length
      ? filtered.map(OrderCard).join("")
      : `<div class="empty-state">
           <h3>No ${activeFilter.toLowerCase()} orders</h3>
           <p class="muted">Try selecting another status filter above.</p>
         </div>`;
  } catch (err) {
    listEl.innerHTML = `
      <div class="empty-state">
        <h2>Unable to load orders</h2>
        <p class="muted">${err.message}</p>
      </div>`;
  }
}

const session = requireCustomer();
if (session) {
  mount("orders-filter-tabs", FilterTabs(STATUS_FILTERS));

  tabsEl?.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-filter]");
    if (!tab || tab.getAttribute("aria-pressed") === "true") return;

    tabsEl.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
    tab.setAttribute("aria-pressed", "true");
    activeFilter = tab.dataset.filter;
    renderOrders(session);
  });

  renderOrders(session);
}
