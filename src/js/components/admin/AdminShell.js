import { logout } from "../../services/authService.js";
import { icon } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";
import { initAdminAI } from "./AdminAI.js";

export function initAdminShell(activeKey, pageTitle, session) {
  const sidebar = document.getElementById("admin-sidebar");
  const topbar = document.querySelector(".admin-topbar");
  const adminName = session?.fullName || "Administrator";

  if (topbar) {
    topbar.innerHTML = `
      <div class="admin-topbar-left">
        <button type="button" class="admin-menu-btn" id="admin-menu-btn" aria-label="Toggle menu">☰</button>
        <h1 class="admin-page-heading" id="admin-page-title">${pageTitle}</h1>
      </div>
      <div class="admin-topbar-actions">
        <span class="admin-header-name" id="admin-profile-name">${adminName}</span>
        <a href="${routes.home()}" class="admin-header-btn">
          ${icon("store", 16)}
          <span>Back to Store</span>
        </a>
        <button type="button" id="admin-logout-btn" class="admin-header-btn admin-header-logout">
          ${icon("logout", 16)}
          <span>Logout</span>
        </button>
      </div>
    `;
  }

  if (sidebar) {
    const navItems = [
      { key: "dashboard", label: "Dashboard", icon: "dashboard", href: routes.adminDashboard() },
      { key: "products", label: "Products", icon: "package", href: routes.adminProducts() },
      { key: "categories", label: "Categories", icon: "tags", href: routes.adminCategories() },
      { key: "inventory", label: "Inventory", icon: "warehouse", href: routes.adminInventory() },
      { key: "orders", label: "Orders", icon: "bag", href: routes.adminOrders() },
      { key: "customers", label: "Customers", icon: "users", href: routes.adminCustomers() },
    ];

    sidebar.innerHTML = `
      <div class="admin-brand">
        <a href="${routes.adminDashboard()}" class="logo">trendora</a>
        <button type="button" class="admin-drawer-close" id="admin-drawer-close" aria-label="Close navigation">×</button>
      </div>

      <nav class="admin-nav" aria-label="Admin navigation">
        ${navItems
          .map(
            (n) => `
              <a href="${n.href}" class="admin-nav-item ${n.key === activeKey ? "active" : ""}">
                ${icon(n.icon, 18)}
                <span>${n.label}</span>
              </a>`
          )
          .join("")}
      </nav>
    `;
  }

  const menuBtn = document.getElementById("admin-menu-btn");

  let backdrop = document.getElementById("admin-backdrop");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "admin-backdrop";
    backdrop.className = "admin-backdrop";
    document.body.appendChild(backdrop);
  }

  const closeDrawer = () => {
    sidebar?.classList.remove("is-open");
    backdrop.classList.remove("is-open");
    menuBtn?.setAttribute("aria-expanded", "false");
  };

  const openDrawer = () => {
    sidebar?.classList.add("is-open");
    backdrop.classList.add("is-open");
    menuBtn?.setAttribute("aria-expanded", "true");
  };

  menuBtn?.setAttribute("aria-expanded", "false");
  menuBtn?.addEventListener("click", () => {
    if (sidebar?.classList.contains("is-open")) closeDrawer();
    else openDrawer();
  });

  document.getElementById("admin-drawer-close")?.addEventListener("click", closeDrawer);
  backdrop.addEventListener("click", closeDrawer);
  sidebar?.addEventListener("click", (e) => {
    if (e.target.closest("a.admin-nav-item")) closeDrawer();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeDrawer();
  });

  document.getElementById("admin-logout-btn")?.addEventListener("click", () => {
    logout();
    location.href = routes.adminLogin();
  });

  initAdminAI(session);
}
