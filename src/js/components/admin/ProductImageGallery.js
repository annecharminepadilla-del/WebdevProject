import { resolveAssetUrl } from "../../utils/utils.js";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_IMAGES = 8;
const MAX_DIMENSION = 800;
const MAX_TOTAL_GALLERY_BYTES = 84 * 1024;

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(`"${file.name}" is not a valid image.`));
      img.onload = () => resolve(img);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error("Could not reprocess image."));
    img.onload = () => resolve(img);
    img.src = dataUrl;
  });
}

function renderCanvasDataUrl(img, maxDim, quality) {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, width, height);

  const webp = canvas.toDataURL("image/webp", quality);
  if (webp.startsWith("data:image/webp")) return webp;
  return canvas.toDataURL("image/jpeg", quality);
}

async function compressSingleFile(file) {
  const img = await loadImageFromFile(file);
  let dataUrl = renderCanvasDataUrl(img, MAX_DIMENSION, 0.78);
  if (dataUrl.length > 28 * 1024) {
    dataUrl = renderCanvasDataUrl(img, 640, 0.68);
  }
  return dataUrl;
}

/**
 * Ensures the combined gallery JSON payload stays safely within JSON Server's 100 KB limit.
 */
export async function fitGalleryToPayloadBudget(images = []) {
  const totalBytes = () => images.reduce((sum, src) => sum + String(src).length, 0);
  if (totalBytes() <= MAX_TOTAL_GALLERY_BYTES) return images;

  const perImageBudget = Math.max(6 * 1024, Math.floor(MAX_TOTAL_GALLERY_BYTES / Math.max(1, images.length)));
  const result = [];

  for (const src of images) {
    if (!String(src).startsWith("data:") || src.length <= perImageBudget) {
      result.push(src);
      continue;
    }
    const img = await loadImageFromDataUrl(src);
    let compact = renderCanvasDataUrl(img, 560, 0.62);
    if (compact.length > perImageBudget) {
      compact = renderCanvasDataUrl(img, 420, 0.5);
    }
    if (compact.length > perImageBudget) {
      compact = renderCanvasDataUrl(img, 320, 0.42);
    }
    result.push(compact);
  }

  return result;
}

export function mountProductImageGallery(
  container,
  { initialImages = [], maxImages = MAX_IMAGES, onProcessingChange = null, onError = null } = {}
) {
  if (!container) return null;

  let images = Array.isArray(initialImages) ? initialImages.filter(Boolean).slice(0, maxImages) : [];
  let isProcessing = false;

  const notifyError = (msg) => {
    if (typeof onError === "function") onError(msg);
  };

  const setProcessing = (state) => {
    isProcessing = state;
    if (typeof onProcessingChange === "function") onProcessingChange(state);
    const statusEl = container.querySelector("[data-upload-status]");
    if (statusEl) statusEl.hidden = !state;
  };

  function render() {
    const galleryHtml = !images.length
      ? `<div class="admin-gallery-empty">No images uploaded yet. The first uploaded image will be set as primary.</div>`
      : `<div class="admin-gallery-grid">
           ${images
             .map(
               (src, idx) => `
               <div class="admin-gallery-card ${idx === 0 ? "is-primary" : ""}" data-gallery-index="${idx}">
                 <div class="admin-gallery-thumb">
                   <img src="${resolveAssetUrl(src)}" alt="Product image ${idx + 1}">
                 </div>
                 <div class="admin-gallery-actions">
                   ${
                     idx === 0
                       ? `<span class="admin-primary-badge">Primary</span>`
                       : `<button type="button" class="btn btn-soft btn-sm" data-set-primary="${idx}">Set Primary</button>`
                   }
                   <button type="button" class="btn btn-soft btn-sm text-coral" data-remove-image="${idx}" aria-label="Remove image ${idx + 1}">Remove</button>
                 </div>
               </div>`
             )
             .join("")}
         </div>`;

    container.innerHTML = `
      <div style="display:grid;gap:14px">
        <div class="admin-upload-zone" data-upload-zone tabindex="0" role="button" aria-label="Upload product images">
          <input type="file" data-gallery-file-input accept="image/png,image/jpeg,image/webp" multiple>
          <p class="admin-upload-title">Upload product images</p>
          <p class="admin-upload-sub">Drag and drop PNG, JPG, or WebP files here, or browse up to ${maxImages} images.</p>
          <button type="button" class="btn btn-soft btn-sm" data-browse-images>Browse Files</button>
        </div>
        <div class="admin-upload-status" data-upload-status ${isProcessing ? "" : "hidden"}>Compressing images...</div>
        ${galleryHtml}
      </div>
    `;
  }

  async function handleFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;

    const validFiles = [];
    for (const file of incoming) {
      if (!ALLOWED_TYPES.has(file.type)) {
        notifyError(`Unsupported file "${file.name}". Please upload PNG, JPG, or WebP images.`);
        continue;
      }
      validFiles.push(file);
    }

    if (!validFiles.length) return;

    const remainingSlots = maxImages - images.length;
    if (remainingSlots <= 0) {
      notifyError(`Maximum of ${maxImages} images per product reached.`);
      return;
    }

    const toProcess = validFiles.slice(0, remainingSlots);
    if (validFiles.length > remainingSlots) {
      notifyError(`Only ${remainingSlots} more image(s) allowed (maximum ${maxImages} per product).`);
    }

    setProcessing(true);
    try {
      for (const file of toProcess) {
        const compressed = await compressSingleFile(file);
        images.push(compressed);
      }
      images = await fitGalleryToPayloadBudget(images);
      render();
    } catch (err) {
      notifyError(err?.message || "Failed to process selected image(s).");
    } finally {
      setProcessing(false);
    }
  }

  container.addEventListener("click", (e) => {
    const browseBtn = e.target.closest("[data-browse-images]");
    const zone = e.target.closest("[data-upload-zone]");
    if (browseBtn || (zone && !e.target.closest("input[type='file']"))) {
      container.querySelector("[data-gallery-file-input]")?.click();
      return;
    }

    const primaryBtn = e.target.closest("[data-set-primary]");
    if (primaryBtn) {
      const idx = Number(primaryBtn.dataset.setPrimary);
      if (Number.isInteger(idx) && idx > 0 && idx < images.length) {
        const [picked] = images.splice(idx, 1);
        images.unshift(picked);
        render();
      }
      return;
    }

    const removeBtn = e.target.closest("[data-remove-image]");
    if (removeBtn) {
      const idx = Number(removeBtn.dataset.removeImage);
      if (Number.isInteger(idx) && idx >= 0 && idx < images.length) {
        images.splice(idx, 1);
        render();
      }
    }
  });

  container.addEventListener("change", async (e) => {
    const input = e.target.closest("[data-gallery-file-input]");
    if (!input) return;
    await handleFiles(input.files);
    input.value = "";
  });

  container.addEventListener("dragover", (e) => {
    const zone = e.target.closest("[data-upload-zone]");
    if (!zone) return;
    e.preventDefault();
    zone.classList.add("is-dragover");
  });

  container.addEventListener("dragleave", (e) => {
    const zone = e.target.closest("[data-upload-zone]");
    if (!zone) return;
    zone.classList.remove("is-dragover");
  });

  container.addEventListener("drop", async (e) => {
    const zone = e.target.closest("[data-upload-zone]");
    if (!zone) return;
    e.preventDefault();
    zone.classList.remove("is-dragover");
    await handleFiles(e.dataTransfer?.files);
  });

  render();

  return {
    getImages: () => [...images],
    isProcessing: () => isProcessing,
  };
}
