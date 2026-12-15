import { getSession, logout } from "../services/authService.js";
import { addToCart, updateCartCount } from "../services/cartService.js";
import { flash } from "./utils.js";
import { routes } from "./routes.js";
import { initChatbot } from "../components/chatbot.js";

const footer = document.getElementById("site-footer");

if (footer && !footer.hasChildNodes()) footer.innerHTML = `
  <div class="container footer-inner">
    <div>
      <a href="${routes.home()}" class="logo">trendora</a>
      <p>© ${new Date().getFullYear()} Trendora. All rights reserved.</p>
    </div>
    <nav class="footer-links" aria-label="Footer">
      <a href="${routes.about()}">About</a>
      <a href="${routes.orders()}">My Orders</a>
      <a href="${routes.cart()}">Cart</a>
      <a href="${routes.adminLogin()}">Admin</a>
    </nav>
  </div>`;

document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
updateCartCount();

function syncAuthLink() {
  const session = getSession();
  document.querySelectorAll("[data-auth-link]").forEach((link) => {
    if (!session) {
      link.textContent = "Sign in";
      link.href = routes.login();
      link.removeAttribute("data-logged-in");
      return;
    }

    const firstName = String(session.fullName || "Account").split(" ")[0];
    if (session.role === "admin") {
      link.textContent = `${firstName} (Admin)`;
      link.href = routes.adminDashboard();
    } else {
      link.textContent = `${firstName} · Logout`;
      link.href = "#logout";
      link.dataset.loggedIn = "true";
    }
  });
}

syncAuthLink();

document.addEventListener("click", async (e) => {
  const authLink = e.target.closest("[data-auth-link][data-logged-in='true']");
  if (authLink) {
    e.preventDefault();
    logout();
    syncAuthLink();
    if (document.body.dataset.page === "login") return;
    location.reload();
    return;
  }

  const btn = e.target.closest("[data-add-to-cart]");
  if (!btn) return;
  try {
    const res = await addToCart(btn.dataset.addToCart);
    flash(btn, res.ok ? "Added ✓" : "Out of stock");
  } catch (err) {
    flash(btn, "API offline");
    console.error(err);
  }
});

initChatbot();
