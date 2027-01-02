import { mountBlanketGallery, unmountBlanketGallery } from "./blanket-gallery.js?v=viewer-startup";
import { blanketGroups as groups, findBlanket, readProducts, withBlanketTimeout } from "./blanket-startup.js";

const root = new URL("../", import.meta.url);
let modelSource;
function readModelSource() {
  return modelSource ??= withBlanketTimeout(import("./blanket-model-source.js?v=viewer-startup"),
    "Blanket viewer loading timed out.").catch(error => {
    modelSource = null;
    throw error;
  });
}
const checks = new Map();
const blanketPlaceholder = new URL("assets/blanket-placeholder.png", root);
// Original pixel dimensions for the selector artwork coordinate system.
const selectorArtworkSizes = {
  "active-sf": [1320, 818],
  "active-prime": [1320, 818],
  "magnum-sf": [1320, 818],
  "sf-db6": [1416, 878]
};
function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter(value => value != null && value !== "" && value !== false));
  return node;
}

function link(href, title, className) {
  const node = el("a", className, title);
  node.href = href;
  return node;
}

function categoryUrl(category) {
  return new URL("products/" + category.slug + ".html", root);
}

function productUrl(product, categories) {
  const url = categoryUrl(categories.get(product.categoryId));
  if (product.categoryId === "offset-printing-rubber-blankets") {
    url.hash = product.group + "/" + product.id;
  } else if (product.id === "wash-fc") {
    return new URL("products/wash-fc.html", root);
  } else if (product.id !== "m-pack-paper") {
    url.hash = product.id;
  }
  return url;
}

function renderRelated(mount, categories, category) {
  if (!mount || !category) return;
  const recommendations = (category.relatedCategoryIds || [])
    .map(id => categories.get(id))
    .filter(item => item && item.id !== category.id)
    .map(item => {
      const action = link(categoryUrl(item), "");
      if (item.image) {
        const image = el("img");
        image.alt = "";
        image.loading = "lazy";
        image.src = new URL(item.image, root);
        action.append(image);
      } else {
        action.append(el("div", "related-products-image related-products-image--barring",
          el("span", "", "M-TECH"), el("span", "related-products-bars", "▰ ▰ ▰")));
      }
      action.append(el("div", "related-products-copy",
        el("h3", "", item.name), el("p", "", item.shortDescription), el("span", "related-products-arrow", "→")));
      return el("li", "", action);
    });
  mount.hidden = recommendations.length !== 3;
  mount.replaceChildren(el("h2", "", "Related Products"), el("ul", "", ...recommendations));
}

async function readData(file) {
  const response = await fetch(new URL("data/" + file, root), { cache: "no-cache" });
  if (!response.ok) throw new Error("Could not load " + file);
  return response.json();
}

function pdfUrl(path) {
  if (typeof path !== "string" || !/^downloads\/(?:[\w(). +\-]+\/)*[\w(). +\-]+\.pdf$/i.test(path)) return null;
  const url = new URL(path, root);
  return url.origin === root.origin && url.pathname.startsWith(new URL("downloads/", root).pathname) ? url : null;
}

function checkPdf(url) {
  if (!checks.has(url.href)) {
    checks.set(url.href, fetch(url, { method: "HEAD", signal: AbortSignal.timeout(4000) })
      .then(response => response.ok && /^application\/pdf\b/i.test(response.headers.get("content-type") || ""))
      .catch(() => false));
  }
  return checks.get(url.href);
}

async function documents(product) {
  const records = [...(product.documents || [])];
  if (product.tds) records.unshift({
    title: product.tdsTitle || product.name + " Technical Data Sheet",
    path: product.tds,
    language: product.tdsLanguage,
    tds: true
  });
  const valid = await Promise.all(records.map(async doc => {
    const url = pdfUrl(doc.path);
    if (!doc.title || !url || (doc.viewEnabled === false && doc.downloadEnabled === false)) return null;
    return (await checkPdf(url)) ? { ...doc, url } : null;
  }));
  return valid.filter(Boolean);
}

function documentRow(doc, product, categories) {
  const actions = el("div", "document-actions");
  if (doc.viewEnabled !== false) {
    const view = link(doc.url, doc.tds ? "View TDS" : "View PDF", "button");
    view.target = "_blank";
    view.rel = "noopener";
    view.setAttribute("aria-label", `View ${doc.title} (opens in a new tab)`);
    actions.append(view);
  }
  if (doc.downloadEnabled !== false) {
    const download = link(doc.url, "Download PDF", "button");
    download.download = "";
    download.setAttribute("aria-label", `Download ${doc.title}`);
    actions.append(download);
  }
  const description = doc.description || (doc.language && `Language: ${doc.language}`);
  return el("li", "catalogue-document",
    el("div", "", el("h3", "document-title", doc.title),
      categories && link(productUrl(product, categories), product.name, "catalogue-link"),
      description && el("p", "", description)), actions);
}

async function renderDocuments(section, product) {
  const docs = await documents(product);
  if (!docs.length) return;
  const title = docs.some(doc => doc.tds) ? "Technical Data Sheets" : "Technical Documentation";
  section.replaceChildren(el("h2", "section-title", title),
    el("ul", "downloads", ...docs.map(doc => documentRow(doc, product))));
  section.hidden = false;
  if (location.hash === "#documents") section.scrollIntoView();
}

function catalogueImage(product) {
  const image = el("img", "blanket-card-image");
  image.src = new URL(product.image, root);
  image.alt = product.imageAlt || product.name;
  image.loading = "lazy";
  return image;
}

function specificationRows(product) {
  const specs = [...(product.technicalSpecifications || [])];
  if (product.underpackingSizes?.length) specs.push({
    label: "Published thicknesses",
    unit: "µm",
    values: product.underpackingSizes.map(size => size.microns)
  });
  return specs.map(({ label, value, values, unit }) =>
    el("div", "", el("dt", "", unit ? label + " (" + unit + ")" : label),
      el("dd", "", value ?? values?.join(", "))));
}

function renderProductDetail(page, product) {
  const bindText = (selector, value) => {
    const target = page.querySelector(selector);
    if (target && value != null) target.textContent = value;
  };
  const bindImage = (selector, path, alt) => {
    const target = page.querySelector(selector);
    if (!target || !path) return;
    target.src = new URL(path, root);
    if (alt != null) target.alt = alt;
  };
  bindText(".breadcrumbs [aria-current]", product.name);
  bindText(".page-banner-copy h1", product.bannerHeading || product.name);
  bindText(".page-banner-copy > p", product.bannerDescription || product.shortDescription);
  bindText(".product-detail-copy .section-title[data-product-name]", product.name);
  bindText(".product-detail-copy > p:not(.press-label)", product.description || product.shortDescription);
  bindText(".press-label", product.application);
  bindText("#applications > p", product.applications || product.applicationDetails);
  bindImage(".page-banner-image", product.bannerImage);
  bindImage(".page-banner-logo", product.logo, product.brand);
  bindImage(".product-detail-image", product.image, product.imageAlt || product.name);
  bindImage(".diagram-scroll img", product.diagram?.path, product.diagram?.alt);
  const diagramLink = page.querySelector(".thickness-diagram figcaption a");
  if (diagramLink && product.diagram?.path) {
    diagramLink.href = new URL(product.diagram.path, root);
    if (product.diagram.caption) diagramLink.parentElement.replaceChildren(product.diagram.caption + " ", diagramLink);
  }
  const benefits = page.querySelector(".benefits");
  if (benefits) benefits.replaceChildren(...(product.benefits || []).map(benefit => el("li", "", benefit)));
  const specs = page.querySelector(".specification-list");
  if (specs) specs.replaceChildren(...specificationRows(product));
  const sizes = page.querySelector("[data-underpacking-sizes]");
  if (sizes) sizes.replaceChildren(...(product.underpackingSizes || []).map(size =>
    el("tr", "hover:bg-slate-50",
      el("td", "py-2.5 px-4 font-semibold", size.microns + " µm"),
      el("td", "py-2.5 px-4", size.mm + " mm"),
      el("td", "py-2.5 px-4", size.thou + " thou"),
      el("td", "py-2.5 px-4", el("span",
        "inline-block w-4 h-4 rounded-full border border-slate-300 bg-swatch-" + size.color)))));
  const widths = page.querySelector("[data-roll-widths]");
  if (widths) widths.replaceChildren(...(product.rollWidths || []).map(width =>
    el("span", "px-3.5 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800", width)));
}

function catalogueCard(product) {
  const card = el("article", "blanket-product-card",
        product.image && catalogueImage(product),
        product.thickness && el("p", "blanket-card-thickness", product.thickness),
        el("h3", "", product.name), product.type && el("p", "blanket-card-type", product.type),
        (product.description || product.shortDescription) && el("p", "", product.description || product.shortDescription),
        product.technicalCharacteristics?.length && el("ul", "",
          ...product.technicalCharacteristics.map(text => el("li", "", text))),
        product.technicalSpecifications?.length && el("dl", "blanket-card-specs",
          ...specificationRows(product)),
        product.applications && el("p", "", product.applications));
  return card;
}

async function appendCardDocuments(card, product) {
  for (const doc of (await documents(product)).filter(doc => doc.viewEnabled !== false)) {
    const action = link(doc.url, doc.tds ? "View TDS" : "View PDF", "blanket-card-tds");
    action.target = "_blank";
    action.rel = "noopener";
    action.setAttribute("aria-label", "View " + doc.title + " (opens in a new tab)");
    card.append(action);
  }
}

function initBlanketConfigurator(selector) {
  const tabs = document.querySelector(".blanket-category-nav");
  const panel = document.getElementById("blanket-spec-panel");
  const rig = document.getElementById("sheet-rig");
  void readModelSource().catch(() => {
    // Selection reports an import failure with a retry control.
  });
  const controls = document.querySelector(".blanket-selector-controls");
  let products = null;
  let selectedProduct = null;

  const currentLabel = document.querySelector(".blanket-selector-current");
  const previous = controls.querySelector('[data-step="-1"]');
  const next = controls.querySelector('[data-step="1"]');

  function updateSelectorControls() {
    previous.disabled = selector.scrollLeft <= 1;
    next.disabled = selector.scrollLeft + selector.clientWidth >= selector.scrollWidth - 1;
  }

  selector.addEventListener("scroll", updateSelectorControls, { passive: true });
  new ResizeObserver(updateSelectorControls).observe(selector);
  let failed = false;
  let renderedHash;

  function setLocation(group, productSlug) {
    const hash = "#" + group + (productSlug ? "/" + productSlug : "");
    if (location.hash !== hash) history.pushState(null, "", hash);
    void loadSelection();
  }

  function renderProduct(product, group) {
    rig.dataset.productId = product.id;
    document.getElementById("sheet-surface-name").textContent = product.name;
    document.getElementById("sheet-stage").setAttribute("aria-label", product.name + " interactive printing blanket model");
    document.querySelector(".blanket-category-watermark").textContent = groups[group];
    const thickness = parseFloat(product.thickness);
    if (Number.isFinite(thickness)) rig.style.setProperty("--sheet-thick", Math.max(5, Math.min(16, Math.round(thickness / 1.95 * 10))) + "px");
    else rig.style.removeProperty("--sheet-thick");

    const description = product.description || product.shortDescription;
    const tdsUrl = pdfUrl(product.tds);
    const tds = tdsUrl
      ? link(tdsUrl, "View TDS \u2197", "blanket-panel-tds")
      : el("div", "blanket-panel-tds", "TDS unavailable");
    if (tdsUrl) {
      tds.target = "_blank";
      tds.rel = "noopener";
    }
    const quote = product.quoteEnabled !== false
      ? link(new URL("index.html#contact", root), "Request Specification / Quote \u2192", "blanket-panel-quote")
      : null;
    const spec = (label, value) => {
      if (value == null || String(value).trim() === "" || ["undefined", "null"].includes(String(value).trim().toLowerCase())) return null;
      return el("div", "", el("dt", "", label), el("dd", "", String(value).trim()));
    };
    const applicationBadges = (product.applicationBadges || []).filter(badge =>
      badge && typeof badge.label === "string" && badge.label.trim()
    );
    const tiers = ["STD", "PRO", "PRO+", "MAX", "FLAGSHIP"];
    const tier = product.performanceTier;
    const tierSection = tiers.includes(tier) && el("section", "blanket-panel-tiers",
      el("h2", "", "Performance tier"),
      el("ul", "", ...tiers.map(option => {
        const item = el("li", "", option);
        if (option === tier) item.setAttribute("aria-current", "true");
        return item;
      })));
    const inkCompatibility = product.inkCompatibility?.trim().toLowerCase();
    const inkLogo = product.inkLogo === "uv" || group === "uv" || inkCompatibility === "uv" ? "uv"
      : inkCompatibility?.startsWith("conv") ? "conv"
      : group === "conv" ? "conv" : null;
    panel.replaceChildren(...[
      el("div", "blanket-panel-title",
        Object.assign(el("img", "blanket-brand-logo"), {
          src: new URL("assets/Mtech.png", root).href, alt: "M-TECH", width: 1500, height: 508
        }),
        inkLogo && el("div", `blanket-ink-badge blanket-ink-badge--${inkLogo}`,
          Object.assign(el("img", "blanket-cmyk-logo"), {
            src: new URL(inkLogo === "uv" ? "assets/CMYKUV.png" : "assets/CMYK.png", root).href,
            alt: inkLogo === "uv" ? "UV Inks" : "Conventional Inks",
            width: 500, height: 500
          }))),
      el("h1", "", product.name),
      el("p", "blanket-panel-type", product.type || (group === "conv" ? product.application : groups[group])),
      description && el("p", "blanket-panel-description", description),
      tierSection,
      el("dl", "blanket-panel-specs", ...[
        spec("Thickness", product.thickness),
        spec("Application", product.applicationDetails || product.application),
        group === "uv" && spec("Ink compatibility", product.inkCompatibility)
      ].filter(Boolean)),
      applicationBadges.length && el("ul", "blanket-application-icons",
        ...applicationBadges.map(({ label, image }) => el("li", "",
          typeof image === "string" && image.trim() &&
            Object.assign(el("img"), { src: new URL(image, root).href, alt: "", width: 32, height: 32 }),
          el("span", "", label.trim())))),
      ...(product.technicalCharacteristics?.length ? [el("section", "blanket-panel-characteristics",
        el("h2", "", "Technical characteristics"),
        el("ul", "", ...product.technicalCharacteristics.map(item => el("li", "", item))))] : []),
      el("div", "blanket-panel-actions", mountBlanketGallery(product, root), tds, quote)
    ].filter(Boolean));
    panel.dataset.productId = product.id;
    panel.removeAttribute("aria-busy");

  }

  function renderSelection() {
    if (products && renderedHash === location.hash) return;
    const hash = location.hash;
    if (products) renderedHash = hash;
    const { group, items, product: nextProduct } = findBlanket(products, hash);
    if (!products) {
      if (failed) {
        rig.closest(".sheet-stage").dataset.viewer = "empty";
        panel.removeAttribute("aria-busy");
        delete panel.dataset.productId;
        const retry = el("button", "button", "Retry loading products");
        retry.type = "button";
        retry.addEventListener("click", loadSelection, { once: true });
        panel.replaceChildren(el("h1", "", groups[group]),
          el("p", "", "Product information could not be loaded."), retry);
      }
      return;
    }
    if (panel.dataset.productId !== nextProduct?.id && nextProduct) renderProduct(nextProduct, group);
    const selectionChanged = selectedProduct?.id !== nextProduct?.id;
    selectedProduct = nextProduct;
    for (const anchor of tabs.querySelectorAll("a")) {
      if (anchor.hash === "#" + group) {
        anchor.setAttribute("aria-current", "page");
        const tab = anchor.getBoundingClientRect();
        const track = tabs.getBoundingClientRect();
        if (tab.left < track.left || tab.right > track.right) {
          tabs.scrollBy({ left: tab.left + tab.width / 2 - track.left - track.width / 2, behavior: "instant" });
        }
      }
      else anchor.removeAttribute("aria-current");
    }
    if (!selectedProduct) {
      rig.closest(".sheet-stage").dataset.viewer = "empty";
      unmountBlanketGallery(panel);
      panel.replaceChildren(el("h1", "", groups[group]), el("p", "", "No products are currently available in this category."));
      selector.replaceChildren();
      currentLabel.textContent = "";
      updateSelectorControls();
      return;
    }
    if (selectionChanged) {
      const alternatives = items.filter(product => product.id !== selectedProduct.id);
      const focusedIndex = [...selector.children].indexOf(document.activeElement);
      selector.replaceChildren(...alternatives.map(product => {
        const card = el("button", "blanket-selector-card");
        card.type = "button";
        card.dataset.productSlug = product.id;
        const preview = el("img");
        const source = product.model?.source;
        const original = new URL(product.image || blanketPlaceholder.href, root);
        const artworkSize = selectorArtworkSizes[product.id];
        if (source) {
          preview.classList.add("blanket-extruded-thumbnail");
          preview.addEventListener("load", () => {
            const [far, right, left] = source.top;
            const near = [right[0] + left[0] - far[0], right[1] + left[1] - far[1]];
            const edge = source.edges.at(-1);
            const clip = [far, right, [right[0], right[1] + edge],
              [near[0], near[1] + edge], [left[0], left[1] + edge], left]
              .map(([x, y]) => {
                const [width, height] = artworkSize || [preview.naturalWidth, preview.naturalHeight];
                return `${x / width * 100}% ${y / height * 100}%`;
              });
            preview.style.clipPath = `polygon(${clip.join(",")})`;
          }, { once: true });
        }
        preview.alt = "";
        preview.loading = "lazy";
        preview.decoding = "async";
        preview.fetchPriority = "low";
        preview.src = artworkSize ? new URL(`previews/${original.pathname.split("/").at(-1)}.webp`, original) : original;
        card.append(preview, el("div", "blanket-selector-card-copy",
          el("h3", "", product.name),
          product.thickness && el("p", "blanket-selector-thickness", product.thickness)));
        return card;
      }));
      if (!alternatives.length) selector.append(el("p", "blanket-selector-empty", "No other products in this category."));
      currentLabel.replaceChildren("Viewing ", el("strong", "", selectedProduct.name));
      if (focusedIndex >= 0) selector.children[Math.min(focusedIndex, alternatives.length - 1)]?.focus({ preventScroll: true });
      updateSelectorControls();
    }
    selector.dataset.group = group;
    selector.dataset.selectedProduct = selectedProduct.id;
    const modelRequest = selectionRequest;
    const isCurrent = () => modelRequest === selectionRequest &&
      location.hash === hash && selectedProduct?.id === nextProduct.id;
    // Populate information and alternatives before starting the independent viewer.
    void (async () => {
      if (!isCurrent()) return;
      try {
        const { prepareBlanketModel, selectBlanketModel } = await readModelSource();
        if (!isCurrent()) return;
        const preparedModel = prepareBlanketModel(nextProduct, root);
        await selectBlanketModel(rig, nextProduct, root, preparedModel,
          isCurrent, loadSelection);
      } catch (error) {
        if (!isCurrent()) return;
        rig.closest(".sheet-stage").dataset.viewer = "empty";
        const retry = el("button", "button", "Retry loading 3D model");
        retry.type = "button";
        retry.addEventListener("click", loadSelection, { once: true });
        const message = rig.closest(".sheet-stage").querySelector(".blanket-model-loading");
        message.textContent = "The 3D viewer could not be loaded. ";
        message.append(retry);
        message.style.display = "block";
        console.error("Unable to prepare product model:", nextProduct.id, error);
      }
    })();
  }

  tabs.addEventListener("click", event => {
    const anchor = event.target.closest("a");
    if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (anchor.pathname !== location.pathname || anchor.origin !== location.origin) return;
    event.preventDefault();
    setLocation(anchor.hash.slice(1));
  });
  selector.addEventListener("click", event => {
    const card = event.target.closest("[data-product-slug]");
    if (card) setLocation(selector.dataset.group, card.dataset.productSlug);
  });
  controls.addEventListener("click", event => {
    const button = event.target.closest("[data-step]");
    if (!button) return;
    const [first, second] = selector.children;
    const step = second ? second.offsetLeft - first.offsetLeft : selector.clientWidth;
    const direction = Number(button.dataset.step);
    selector.scrollBy({ left: direction * step, behavior: "auto" });
  });
  let selectionRequest = 0;
  async function loadSelection() {
    const request = ++selectionRequest;
    const hash = location.hash;
    const stage = rig.closest(".sheet-stage");
    stage.dataset.viewer = "loading";
    const message = stage.querySelector(".blanket-model-loading");
    message.textContent = "Loading 3D model…";
    message.style.removeProperty("display");
    rig.hidden = true;
    panel.setAttribute("aria-busy", "true");
    try {
      const records = await readProducts(hash);
      if (request !== selectionRequest || hash !== location.hash) return;
      products = records;
      renderedHash = undefined;
      await renderSelection();
      panel.removeAttribute("aria-busy");
    } catch (error) {
      if (request !== selectionRequest) return;
      panel.removeAttribute("aria-busy");
      delete panel.dataset.productId;
      stage.dataset.viewer = "empty";
      const retry = el("button", "button", "Retry loading products");
      retry.type = "button";
      retry.addEventListener("click", loadSelection, { once: true });
      panel.replaceChildren(el("p", "", "Product information could not be loaded."), retry);
      console.error(error);
    }
  }
  window.addEventListener("hashchange", loadSelection);
  renderSelection();
  return {
    render(records) {
      if (products) return;
      const { group } = findBlanket(null, location.hash);
      if (!records.some(product => product.group === group)) return loadSelection();
      products = records;
      return renderSelection();
    },
    fail() { failed = true; products = null; renderSelection(); }
  };
}

async function init() {
  const mount = document.querySelector("[data-blanket-configurator]");
  const related = document.querySelector("[data-related-products]");
  const catalogue = mount ? initBlanketConfigurator(mount) : null;
  try {
    const library = document.querySelector("[data-technical-library]");
    const productsRequest = readProducts();
    // Keep related-card requests behind the selected blanket on its first load.
    const readCategories = () => library || related
      ? readData("product-categories.json").catch(error => { console.error(error); return []; })
      : Promise.resolve([]);
    const categoriesRequest = catalogue ? null : readCategories();
    const products = await productsRequest;
    if (catalogue) catalogue.render(products.filter(product => product.categoryId === "offset-printing-rubber-blankets"));
    const categoryList = await (categoriesRequest || readCategories());
    const byId = new Map(products.map(product => [product.id, product]));
    const categories = new Map(categoryList.map(category => [category.id, category]));
    const route = new URL(location.href);
    const routePath = route.pathname.replace(/\.html$|\/$/g, "");
    const detail = byId.get(document.querySelector("[data-product-docs]")?.dataset.productDocs);
    const category = detail ? categories.get(detail.categoryId)
      : categoryList.find(item => categoryUrl(item).pathname.replace(/\.html$/, "") === routePath);
    renderRelated(related, categories, category);
    const jobs = [];
    for (const section of document.querySelectorAll("[data-product-docs]")) {
      const product = byId.get(section.dataset.productDocs);
      if (product) {
        const page = section.closest("main");
        if (page) renderProductDetail(page, product);
        jobs.push(renderDocuments(section, product));
      }
    }
    for (const grid of document.querySelectorAll("[data-catalogue-group]")) {
      const items = products.filter(product => product.group === grid.dataset.catalogueGroup && product.active !== false);
      if (!items.length) grid.append(el("p", "", "No products are currently available in this category."));
      for (const product of items) {
        const card = catalogueCard(product);
        card.id = product.id;
        grid.append(card);
        jobs.push(appendCardDocuments(card, product));
      }
    }
    if (!mount && location.hash) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
    if (library) {
      const observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        void readProducts(location.hash, true).then(records => Promise.all(records.map(async product =>
          (await documents(product)).map(doc => documentRow(doc, product, categories))
        ))).then(rows => library.prepend(...rows.flat())).catch(console.error);
      });
      observer.observe(library);
    }
    await Promise.all(jobs);
  } catch (error) {
    catalogue?.fail();
    throw error;
  }
}

void init().catch(error => {
  console.error(error);

});
