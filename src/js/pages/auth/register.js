import "../../utils/layout.js";
import { getSession, registerCustomer } from "../../services/authService.js";
import { routes } from "../../utils/routes.js";

if (getSession()) {
  location.replace(routes.home());
}

const form = document.getElementById("register-form");
const errorEl = document.getElementById("auth-error");
const successEl = document.getElementById("auth-success");

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorEl.hidden = true;
  successEl.hidden = true;

  try {
    const fd = new FormData(form);
    const res = await registerCustomer(Object.fromEntries(fd.entries()));

    if (!res.ok) {
      errorEl.textContent = res.error;
      errorEl.hidden = false;
      return;
    }

    successEl.textContent = "Account created! Redirecting to storefront...";
    successEl.hidden = false;
    location.href = routes.home();
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.hidden = false;
  }
});
