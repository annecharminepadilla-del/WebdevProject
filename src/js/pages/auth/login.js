import "../../utils/layout.js";
import { getSession, login } from "../../services/authService.js";
import { routes } from "../../utils/routes.js";

const params = new URLSearchParams(location.search);
const redirectParam = params.get("redirect");

const existing = getSession();
if (existing) {
  location.replace(existing.role === "admin" ? routes.adminDashboard() : routes.home());
}

const form = document.getElementById("login-form");
const passwordInput = document.getElementById("login-password");
const togglePasswordBtn = document.getElementById("toggle-password");
const errorEl = document.getElementById("auth-error");
const customerDemoBtn = document.getElementById("customer-demo-btn");
const adminDemoBtn = document.getElementById("admin-demo-btn");

function getSafeCustomerRedirect() {
  if (!redirectParam) return routes.home();
  try {
    const target = new URL(redirectParam, location.href);
    if (target.origin === location.origin && !target.pathname.includes("admin-")) {
      return target.href;
    }
  } catch {
    // Ignore malformed redirect parameter
  }
  return routes.home();
}

function redirectByRole(role) {
  if (role === "admin") {
    location.href = routes.adminDashboard();
  } else {
    location.href = getSafeCustomerRedirect();
  }
}

function showError(msg) {
  if (!errorEl) return;
  errorEl.textContent = msg;
  errorEl.hidden = false;
}

togglePasswordBtn?.addEventListener("click", () => {
  if (!passwordInput) return;
  const showing = passwordInput.type === "text";
  passwordInput.type = showing ? "password" : "text";
  togglePasswordBtn.setAttribute("aria-pressed", String(!showing));
  togglePasswordBtn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
});

async function handleLogin(identifier, password) {
  if (errorEl) errorEl.hidden = true;
  try {
    const res = await login(identifier, password);
    if (!res.ok) {
      showError(res.error);
      return;
    }
    redirectByRole(res.user.role);
  } catch (err) {
    showError(err.message);
  }
}

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  await handleLogin(fd.get("identifier"), fd.get("password"));
});

customerDemoBtn?.addEventListener("click", () =>
  handleLogin("customer@trendora.com", "Customer123!")
);

adminDemoBtn?.addEventListener("click", () =>
  handleLogin("admin@trendora.com", "Admin123!")
);
