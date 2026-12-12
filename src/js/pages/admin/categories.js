import { requireAdmin } from "../../services/authService.js";
import {
  addCategory,
  deleteCategory,
  getCategories,
  updateCategory,
} from "../../services/productService.js";
import { initAdminShell } from "../../components/admin/AdminShell.js";
import AdminEmptyState from "../../components/admin/AdminEmptyState.js";

const session = requireAdmin();
if (session) {
  initAdminShell("categories", "Categories", session);
  const root = document.getElementById("admin-categories-root");

  let editingId = null;
  let feedback = null;

  async function render() {
    try {
      const categories = await getCategories();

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
                  .map((c) => {
                    const isEditing = editingId === c.id;
                    return `
                      <tr>
                        <td>
                          ${
                            isEditing
                              ? `<input type="text" class="input" id="edit-cat-input" value="${c.name}">`
                              : `<strong>${c.name}</strong>`
                          }
                        </td>
                        <td>${c.productCount}</td>
                        <td>
                          <div class="admin-actions-row">
                            ${
                              isEditing
                                ? `<button type="button" class="btn btn-primary btn-sm" data-save-cat="${c.id}">Save</button>
                                   <button type="button" class="btn btn-soft btn-sm" id="cancel-edit-cat">Cancel</button>`
                                : `<button type="button" class="btn btn-soft btn-sm" data-edit-cat="${c.id}">Edit</button>
                                   <button type="button" class="btn btn-soft btn-sm text-coral" data-delete-cat="${c.id}">Delete</button>`
                            }
                          </div>
                        </td>
                      </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>`
        : AdminEmptyState({
            iconName: "tag",
            title: "No categories yet",
            description: "Create categories to organize your products.",
            actionLabel: "Add Category",
            actionId: "focus-add-category",
          });

      root.innerHTML = `
        ${feedback ? `<div class="admin-msg ${feedback.ok ? "is-success" : "is-error"}">${feedback.text}</div>` : ""}

        <section class="admin-panel" aria-label="Add category">
          <div class="admin-panel-head">
            <h2>Add Category</h2>
          </div>
          <form id="add-category-form" class="admin-toolbar">
            <input type="text" name="name" id="new-category-input" class="input" placeholder="New category name" required>
            <button type="submit" class="btn btn-primary btn-sm">Add Category</button>
          </form>
        </section>

        <section class="admin-panel admin-panel-main" aria-label="Category list">
          <div class="admin-panel-head">
            <h2>Categories (${categories.length})</h2>
          </div>
          ${categoryBody}
        </section>
      `;
    } catch (err) {
      root.innerHTML = `<div class="admin-msg is-error">${err.message}</div>`;
    }
  }

  root.addEventListener("submit", async (e) => {
    if (e.target.id !== "add-category-form") return;
    e.preventDefault();
    try {
      const name = new FormData(e.target).get("name");
      const res = await addCategory(name);
      feedback = res.ok
        ? { ok: true, text: `Category "${res.category.name}" added.` }
        : { ok: false, text: res.error };
    } catch (err) {
      feedback = { ok: false, text: err.message };
    }
    await render();
  });

  root.addEventListener("click", async (e) => {
    if (e.target.closest("#focus-add-category")) {
      document.getElementById("new-category-input")?.focus();
      return;
    }

    const editBtn = e.target.closest("[data-edit-cat]");
    if (editBtn) {
      editingId = editBtn.dataset.editCat;
      feedback = null;
      await render();
      return;
    }

    if (e.target.closest("#cancel-edit-cat")) {
      editingId = null;
      await render();
      return;
    }

    const saveBtn = e.target.closest("[data-save-cat]");
    if (saveBtn) {
      try {
        const val = document.getElementById("edit-cat-input")?.value;
        const res = await updateCategory(saveBtn.dataset.saveCat, val);
        if (res.ok) editingId = null;
        feedback = res.ok
          ? { ok: true, text: "Category updated across catalog." }
          : { ok: false, text: res.error };
      } catch (err) {
        feedback = { ok: false, text: err.message };
      }
      await render();
      return;
    }

    const delBtn = e.target.closest("[data-delete-cat]");
    if (delBtn) {
      try {
        const res = await deleteCategory(delBtn.dataset.deleteCat);
        feedback = res.ok
          ? { ok: true, text: "Category deleted." }
          : { ok: false, text: res.error };
      } catch (err) {
        feedback = { ok: false, text: err.message };
      }
      await render();
    }
  });

  render();
}
