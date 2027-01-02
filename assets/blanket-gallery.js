const views = ["sideView", "crossSection", "bottomView"];
const imageChecks = new Map();
let lightbox;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function createLightbox() {
  const dialog = element("dialog", "blanket-gallery-dialog");
  const title = element("h2", "blanket-gallery-title");
  title.id = "blanket-gallery-title";
  dialog.setAttribute("aria-labelledby", title.id);
  const header = element("header", "blanket-gallery-header");
  const toolbar = element("div", "blanket-gallery-tools");
  const viewport = element("div", "blanket-gallery-viewport");
  const photo = element("img", "blanket-gallery-photo");
  const hint = element("span", "blanket-gallery-hint", "Scroll to zoom");
  const percentage = element("output", "blanket-gallery-percentage", "100%");
  percentage.setAttribute("aria-label", "Image zoom");
  photo.draggable = false;
  viewport.append(photo, hint);
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let trigger;
  let dimensions;
  const points = new Map();

  function render() {
    if (!dimensions) return;
    const { width, height, box } = dimensions;
    const fit = Math.min(viewport.clientWidth / box.width, viewport.clientHeight / box.height);
    const xCenter = box.x + box.width / 2;
    const yCenter = box.y + box.height / 2;
    photo.style.width = `${width * fit}px`;
    photo.style.height = `${height * fit}px`;
    photo.style.left = `calc(50% - ${xCenter * fit}px)`;
    photo.style.top = `calc(50% - ${yCenter * fit}px)`;
    photo.style.transformOrigin = `${xCenter * fit}px ${yCenter * fit}px`;
    const xLimit = Math.max(0, (box.width * fit * zoom - viewport.clientWidth) / 2);
    const yLimit = Math.max(0, (box.height * fit * zoom - viewport.clientHeight) / 2);
    panX = Math.max(-xLimit, Math.min(xLimit, panX));
    panY = Math.max(-yLimit, Math.min(yLimit, panY));
    photo.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    viewport.classList.toggle("is-zoomed", zoom > 1);
    percentage.value = `${Math.round(zoom * 100)}%`;
    resetButton.disabled = zoom === 1;
  }

  function changeZoom(value, anchor) {
    const next = Math.min(5, Math.max(1, value));
    if (anchor) {
      const bounds = viewport.getBoundingClientRect();
      const x = anchor[0] - bounds.left - bounds.width / 2;
      const y = anchor[1] - bounds.top - bounds.height / 2;
      panX = x - (x - panX) * next / zoom;
      panY = y - (y - panY) * next / zoom;
    }
    zoom = next;
    render();
  }

  function reset() {
    panX = 0;
    panY = 0;
    changeZoom(1);
  }

  function control(symbol, label, action) {
    const button = element("button", "blanket-gallery-control", symbol);
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", action);
    toolbar.append(button);
    return button;
  }

  control("−", "Zoom out of image", () => changeZoom(zoom / 1.25));
  control("+", "Zoom in on image", () => changeZoom(zoom * 1.25));
  toolbar.append(percentage);
  const resetButton = control("↺", "Reset image zoom", reset);
  const close = control("×", "Close image preview", () => dialog.close());
  header.append(title, toolbar);
  dialog.append(header, viewport);

  viewport.addEventListener("wheel", event => {
    event.preventDefault();
    event.stopPropagation();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1);
    changeZoom(zoom * Math.exp(-delta * .002), [event.clientX, event.clientY]);
  }, { passive: false });

  viewport.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    points.set(event.pointerId, [event.clientX, event.clientY]);
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener("pointermove", event => {
    const previous = points.get(event.pointerId);
    if (!previous) return;
    const current = [event.clientX, event.clientY];
    const other = [...points].find(([id]) => id !== event.pointerId)?.[1];
    points.set(event.pointerId, current);
    if (other) {
      const before = Math.hypot(previous[0] - other[0], previous[1] - other[1]);
      const after = Math.hypot(current[0] - other[0], current[1] - other[1]);
      if (before > 0) changeZoom(zoom * after / before, [(current[0] + other[0]) / 2, (current[1] + other[1]) / 2]);
    } else if (zoom > 1) {
      panX += current[0] - previous[0];
      panY += current[1] - previous[1];
      render();
    }
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    viewport.addEventListener(type, event => points.delete(event.pointerId));
  }
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    dialog.close();
  });
  dialog.addEventListener("close", () => {
    points.clear();
    reset();
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  });
  new ResizeObserver(render).observe(viewport);
  document.body.append(dialog);

  return {
    open(url, label, button, imageDimensions) {
      trigger = button;
      dimensions = imageDimensions;
      dialog.style.setProperty("--gallery-aspect", String(dimensions.box.width / dimensions.box.height));
      dialog.style.setProperty("--gallery-native-height", `${dimensions.box.height}px`);
      title.textContent = label;
      photo.alt = label;
      photo.src = url;
      dialog.showModal();
      reset();
      close.focus();
    }
  };
}

// Frame the visible pixels without cropping or resampling the stored photograph.
function getImageDimensions(photo) {
  const width = photo.naturalWidth;
  const height = photo.naturalHeight;
  const box = { x: 0, y: 0, width, height };
  const scale = Math.min(1, 256 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return { width, height, box };
  context.drawImage(photo, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let left = canvas.width, right = -1, top = canvas.height, bottom = -1;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (data[(y * canvas.width + x) * 4 + 3] <= 24) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left) return { width, height, box };
  // Add a small safe margin for partially transparent fibres.
  const x = Math.max(0, left - 3) * width / canvas.width;
  const y = Math.max(0, top - 3) * height / canvas.height;
  const xEnd = Math.min(canvas.width, right + 4) * width / canvas.width;
  const yEnd = Math.min(canvas.height, bottom + 4) * height / canvas.height;
  return { width, height, box: { x, y, width: xEnd - x, height: yEnd - y } };
}

function loadImageDimensions(url) {
  if (!imageChecks.has(url)) {
    const photo = new Image();
    photo.src = url;
    imageChecks.set(url, photo.decode().then(() => getImageDimensions(photo)).catch(() => {
      imageChecks.delete(url);
      return null;
    }));
  }
  return imageChecks.get(url);
}

export function mountBlanketGallery(product, root) {
  if (!product || !views.some(field => product[field])) return null;
  const gallery = element("div", "blanket-gallery blanket-gallery--pending");
  pendingGalleries.set(gallery, async () => {
    const previews = await loadPreviews(product, root);
    if (!gallery.isConnected) return;
    if (!previews.length) {
      gallery.remove();
      return;
    }
    gallery.replaceChildren(element("h2", "blanket-gallery-heading", "Cross Section"), ...previews);
    gallery.classList.remove("blanket-gallery--pending");
  });
  queueMicrotask(() => {
    if (gallery.isConnected) galleryObserver.observe(gallery);
  });
  return gallery;
}

export function unmountBlanketGallery(panel) {
  const gallery = panel.querySelector(".blanket-gallery--pending");
  if (gallery) galleryObserver.unobserve(gallery);
}

const pendingGalleries = new WeakMap();
const galleryObserver = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    galleryObserver.unobserve(target);
    const load = pendingGalleries.get(target);
    pendingGalleries.delete(target);
    if (target.isConnected) void load();
  }
}, { rootMargin: "120px" });

async function loadPreviews(product, root) {
  const previews = await Promise.all(views.map(async field => {
    const path = product[field];
    if (path == null || path === "") return null;
    const warn = reason => console.warn(`Blanket gallery: ${product.id} ${field} "${path}": ${reason}`);
    const url = typeof path === "string" && URL.canParse(path, root) ? new URL(path, root) : null;
    if (!url || url.origin !== root.origin || !url.pathname.startsWith(new URL("assets/Blankets/", root).pathname)) {
      warn("expected an image in assets/Blankets/");
      return null;
    }
    let thumbnail = new URL(`previews/${url.pathname.split("/").at(-1)}.webp`, url);
    let dimensions = await loadImageDimensions(thumbnail.href);
    if (!dimensions) {
      thumbnail = url;
      dimensions = await loadImageDimensions(url.href);
    }
    if (!dimensions) {
      warn("image could not be loaded or decoded");
      return null;
    }

    const label = { sideView: "Side View", crossSection: "Layer Construction", bottomView: "Bottom View" }[field];
    const title = `${product.name} · Cross Section · ${label}`;
    const button = element("button", "blanket-gallery-preview");
    button.type = "button";
    button.setAttribute("aria-label", `Enlarge ${title}`);
    button.setAttribute("aria-haspopup", "dialog");
    const photo = element("img", "blanket-gallery-thumbnail");
    photo.src = thumbnail.href;
    photo.decoding = "async";
    photo.alt = "";
    const icon = element("span", "blanket-gallery-magnifier");
    icon.setAttribute("aria-hidden", "true");
    const frame = element("span", "blanket-gallery-thumbnail-frame");
    const inset = element("span", "blanket-gallery-thumbnail-inset");
    const { width, height, box } = dimensions;
    inset.style.setProperty("--thumbnail-aspect", String(box.width / box.height));
    photo.style.width = `${width / box.width * 100}%`;
    photo.style.height = `${height / box.height * 100}%`;
    photo.style.left = `${-box.x / box.width * 100}%`;
    photo.style.top = `${-box.y / box.height * 100}%`;
    inset.append(photo);
    frame.append(inset);
    button.append(frame, icon);
    button.addEventListener("click", async () => {
      button.setAttribute("aria-busy", "true");
      const original = await loadImageDimensions(url.href);
      button.removeAttribute("aria-busy");
      if (!button.isConnected) return;
      if (!original) {
        warn("full-resolution image could not be loaded");
        return;
      }
      lightbox ??= createLightbox();
      lightbox.open(url.href, title, button, original);
    });
    return button;
  }));

  return previews.filter(Boolean);
}
