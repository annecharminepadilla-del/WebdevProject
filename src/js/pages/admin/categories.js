import { requireAdmin } from "../../services/authService.js";
import {
  addCategory,
  deleteCategory,
  getCategories,
  updateCategory,
} from "../../services/productService.js";
import { initAdminShell } from "../../components/admin/AdminShell.js";
import AdminEmptyState from "../../components/admin/AdminEmptyState.js";
import { openAdminModal } from "../../components/admin/AdminModal.js";
import { showAdminToast } from "../../components/admin/AdminToast.js";

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const session = requireAdmin();
if (session) {
  initAdminShell("categories", "Categories", session);
  const root = document.getElementById("admin-categories-root");

  let categoriesCache = [];

  function openCategoryModal(category = null) {
    const isEdit = Boolean(category);
    openAdminModal({
      title: isEdit ? "Edit Category" : "Add Category",
      description: isEdit
        ? "Rename this category across all assigned products."
        : "Create a new category to organize your Trendora catalog.",
      submitLabel: isEdit ? "Save Changes" : "Add Category",
      bodyHtml: `
        <label class="admin-field">
          <span>Category Name *</span>
          <input type="text" name="name" value="${escapeHtml(category?.name || "")}" placeholder="e.g. Home & Living" required>
        </label>
      `,
      onSubmit: async (data, { showError }) => {
        const trimmed = String(data.name || "").trim();
        if (!trimmed) {
          const msg = "Category name is required.";
          showError(msg);
          showAdminToast(msg, { type: "error" });
          return false;
        }

        const res = isEdit
          ? await updateCategory(category.id, trimmed)
          : await addCategory(trimmed);

        if (!res.ok) {
          showError(res.error);
          showAdminToast(res.error, { type: "error" });
          return false;
        }

        await render();
        showAdminToast(
          isEdit
            ? `Category updated to "${trimmed}".`
            : `Category "${res.category.name}" added successfully.`,
          { type: "success" }
        );
        return true;
      },
    });
  }

  async function render() {
    try {
      const categories = await getCategories();
      categoriesCache = categories;

      const categoryBody = categories.length
        ? `<div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Category Name</th>
                  <th>Products</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${categories
                  .map(
                    (c) => `
                    <tr>
                      <td><strong>${escapeHtml(c.name)}</strong></td>
                      <td>${c.productCount}</td>
                      <td>
                        <div class="admin-actions-row">
                          <button type="button" class="btn btn-soft btn-sm" data-edit-cat="${c.id}">Edit</button>
                          <button type="button" class="btn btn-soft btn-sm text-coral" data-delete-cat="${c.id}">Delete</button>
                        </div>
                      </td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>`
        : AdminEmptyState({
            iconName: "tag",
            title: "No categories yet",
            description: "Create categories to organize your products.",
            actionLabel: "Add Category",
            actionId: "empty-add-category-btn",
          });

      root.innerHTML = `
        <section class="admin-panel admin-panel-main" aria-label="Category list">
          <div class="admin-panel-head">
            <h2>Categories (${categories.length})</h2>
            <button type="button" class="btn btn-primary btn-sm" id="add-category-btn">+ Add Category</button>
          </div>
          ${categoryBody}
        </section>
      `;
    } catch (err) {
      root.innerHTML = `<div class="admin-msg is-error">${err.message}</div>`;
      showAdminToast(err.message || "Failed to load categories.", { type: "error" });
    }
  }

  root.addEventListener("click", async (e) => {
    if (e.target.closest("#add-category-btn") || e.target.closest("#empty-add-category-btn")) {
      openCategoryModal(null);
      return;
    }

    const editBtn = e.target.closest("[data-edit-cat]");
    if (editBtn) {
      const target = categoriesCache.find((c) => String(c.id) === String(editBtn.dataset.editCat));
      if (target) openCategoryModal(target);
      return;
    }

    const delBtn = e.target.closest("[data-delete-cat]");
    if (delBtn) {
      try {
        const res = await deleteCategory(delBtn.dataset.deleteCat);
        if (!res.ok) {
          showAdminToast(res.error || "Unable to delete category.", { type: "warning" });
          return;
        }
        await render();
        showAdminToast("Category deleted successfully.", { type: "success" });
      } catch (err) {
        showAdminToast(err.message || "Failed to delete category.", { type: "error" });
      }
    }
  });

  render();
}
