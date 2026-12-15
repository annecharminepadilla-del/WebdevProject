let activeKeyHandler = null;
let lastFocusedElement = null;

export function closeAdminModal() {
  const existing = document.getElementById("admin-modal-backdrop");
  if (existing) existing.remove();
  document.body.classList.remove("admin-modal-open");

  if (activeKeyHandler) {
    document.removeEventListener("keydown", activeKeyHandler);
    activeKeyHandler = null;
  }

  if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
    lastFocusedElement.focus();
  }
  lastFocusedElement = null;
}

export function openAdminModal({
  title,
  description = "",
  bodyHtml = "",
  submitLabel = "Save",
  cancelLabel = "Cancel",
  showFooter = true,
  showSubmit = true,
  wide = false,
  onSubmit = null,
} = {}) {
  closeAdminModal();
  lastFocusedElement = document.activeElement;

  const backdrop = document.createElement("div");
  backdrop.id = "admin-modal-backdrop";
  backdrop.className = "admin-modal-backdrop";

  const dialog = document.createElement("div");
  dialog.className = `admin-modal-dialog${wide ? " is-wide" : ""}`;
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "admin-modal-title");

  dialog.innerHTML = `
    <div class="admin-modal-head">
      <div>
        <h2 class="admin-modal-title" id="admin-modal-title">${title}</h2>
        ${description ? `<p class="admin-modal-desc">${description}</p>` : ""}
      </div>
      <button type="button" class="admin-modal-close" id="admin-modal-close" aria-label="Close modal">×</button>
    </div>
    <form id="admin-modal-form" method="post" action="javascript:void(0)" novalidate>
      <div class="admin-modal-body">
        ${bodyHtml}
        <div id="admin-modal-error" class="admin-msg is-error" hidden></div>
      </div>
      ${
        showFooter
          ? `<div class="admin-modal-foot">
               <button type="button" class="btn btn-soft btn-sm" id="admin-modal-cancel">${cancelLabel}</button>
               ${showSubmit ? `<button type="submit" class="btn btn-primary btn-sm" id="admin-modal-submit">${submitLabel}</button>` : ""}
             </div>`
          : ""
      }
    </form>
  `;

  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  document.body.classList.add("admin-modal-open");

  const closeBtn = document.getElementById("admin-modal-close");
  const cancelBtn = document.getElementById("admin-modal-cancel");
  const form = document.getElementById("admin-modal-form");
  const errEl = document.getElementById("admin-modal-error");
  const submitBtn = document.getElementById("admin-modal-submit");

  closeBtn?.addEventListener("click", closeAdminModal);
  cancelBtn?.addEventListener("click", closeAdminModal);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeAdminModal();
  });

  activeKeyHandler = (e) => {
    if (e.key === "Escape") closeAdminModal();
  };
  document.addEventListener("keydown", activeKeyHandler);

  let isSubmitting = false;
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onSubmit || isSubmitting) return;

    if (errEl) errEl.hidden = true;
    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Saving...";
    }

    try {
      const fd = new FormData(form);
      const data = Object.fromEntries(fd.entries());
      const result = await onSubmit(data, {
        form,
        showError: (msg) => {
          if (errEl) {
            errEl.textContent = msg;
            errEl.hidden = false;
          }
        },
        close: closeAdminModal,
      });

      if (result === true) {
        closeAdminModal();
      }
    } catch (err) {
      if (errEl) {
        errEl.textContent = err?.message || "Operation failed. Please try again.";
        errEl.hidden = false;
      }
    } finally {
      isSubmitting = false;
      if (submitBtn && document.body.contains(submitBtn)) {
        submitBtn.disabled = false;
        submitBtn.textContent = submitLabel;
      }
    }
  });

  const firstInput = dialog.querySelector("input, select, textarea, button:not(#admin-modal-close)");
  firstInput?.focus();

  return {
    dialog,
    form,
    close: closeAdminModal,
    showError: (msg) => {
      if (errEl) {
        errEl.textContent = msg;
        errEl.hidden = false;
      }
    },
  };
}
