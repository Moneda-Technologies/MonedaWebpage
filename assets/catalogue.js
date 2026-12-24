import { selectBlanketModel } from "./blanket-model-source.js";

const root = new URL("../", import.meta.url);
const checks = new Map();
const blanketPlaceholder = new URL("assets/blanket-placeholder.png", root);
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

function productUrl(product) {
  const path = product.group === "barring" ? "products/blanket-barring.html"
    : product.categoryId === "offset-printing-rubber-blankets"
      ? "products/offset-printing-rubber-blankets.html#" + product.group
      : product.group === "mpack" ? "products/m-pack.html"
        : "products/press-room-chemicals.html";
  return new URL(path, root);
}

function pdfUrl(path) {
  if (typeof path !== "string" || !/^downloads\/[\w.-]+\.pdf$/i.test(path)) return null;
  return new URL(path, root);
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
  const tds = product.tdsAvailable === true && product.tdsPath
    ? [{ name: product.tdsTitle || product.name + " Technical Data Sheet", path: product.tdsPath, language: product.tdsLanguage }]
    : product.tds_available === true && Array.isArray(product.tds_files) ? product.tds_files : [];
  const other = product.additionalDocuments || product.technicalDocuments || [];
  const records = [
    ...tds.map(doc => ({ ...doc, title: doc.name, tds: true })),
    ...other
  ];
  const valid = await Promise.all(records.map(async doc => {
    const url = pdfUrl(doc.path);
    if (!doc.title || !url || (doc.viewEnabled === false && doc.downloadEnabled === false)) return null;
    return (await checkPdf(url)) ? { ...doc, url } : null;
  }));
  return valid.filter(Boolean);
}

function documentRow(doc, product, showProductLink = false) {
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
      showProductLink && link(productUrl(product), product.name, "catalogue-link"),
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

function catalogueCard(product) {
  const card = el("article", "blanket-product-card",
        product.image && catalogueImage(product),
        product.thickness && el("p", "blanket-card-thickness", product.thickness),
        el("h3", "", product.name), el("p", "blanket-card-type", product.type),
        (product.description || product.shortDescription) && el("p", "", product.description || product.shortDescription),
        product.characteristics?.length && el("ul", "",
          ...product.characteristics.map(text => el("li", "", text))),
        product.technicalSpecifications?.length && el("dl", "blanket-card-specs",
          ...product.technicalSpecifications.map(spec =>
            el("div", "", el("dt", "", spec.label), el("dd", "", spec.value)))),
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
  const groups = { conv: "Conventional", uv: "UV & Combi", web: "Web & Newspaper",
    coating: "Coating Plates & Blankets", forms: "Business Forms" };
  const tabs = document.querySelector(".blanket-category-nav");
  const panel = document.getElementById("blanket-spec-panel");
  const rig = document.getElementById("sheet-rig");
  const controls = document.querySelector(".blanket-selector-controls");
  let products = null;
  let selectedProduct = null;

  let renderedGroup = null;
  let failed = false;

  function setLocation(group, productSlug) {
    const hash = "#" + group + (productSlug ? "/" + productSlug : "");
    if (location.hash !== hash) history.pushState(null, "", hash);
    renderSelection();
  }

  function renderProduct(product, group) {
    rig.dataset.productId = product.id;
    document.getElementById("sheet-surface-name").textContent = product.name;
    document.getElementById("sheet-model-code").textContent = product.thickness || "";
    void selectBlanketModel(rig, product, root);
    document.getElementById("sheet-stage").setAttribute("aria-label", product.name + " interactive printing blanket model");
    document.querySelector(".blanket-category-watermark").textContent = product.category;
    const thickness = parseFloat(product.thickness);
    if (Number.isFinite(thickness)) rig.style.setProperty("--sheet-thick", Math.max(8, Math.min(30, Math.round(thickness / 1.95 * 22))) + "px");
    else rig.style.removeProperty("--sheet-thick");

    const description = product.description || product.shortDescription;
    const compatibility = product.inkCompatibility;
    const rowHeading = (label, value) => el("div", "blanket-metric-heading",
      el("span", "", label), value && el("strong",
        String(value).toLowerCase() === "not specified" ? "blanket-value-unspecified" : "", value));

    const inkScale = el("div", "blanket-ink-scale");
    if (compatibility && Number.isFinite(compatibility.min) && Number.isFinite(compatibility.max)) {
      const range = el("span", "blanket-ink-range");
      range.style.left = Math.max(0, Math.min(100, compatibility.min * 50)) + "%";
      range.style.width = Math.max(0, Math.min(2, compatibility.max) - Math.max(0, compatibility.min)) * 50 + "%";
      inkScale.append(range);
    }

    const metrics = [
      ["dotSharpness", "Dot sharpness", "teal"],
      ["durabilityDustResistance", "Durability / Dust Resist", "gold"],
      ["pressSpeedRating", "Press Speed Rating", "white"]
    ].map(([key, label, color]) => {
      const value = product.performance?.[key];
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        const track = el("div", "blanket-progress");
        track.setAttribute("aria-hidden", "true");
        return el("div", "blanket-metric", rowHeading(label, "Not specified"), track);
      }
      const bar = el("progress", "blanket-progress " + color);
      bar.max = 100;
      bar.value = value;
      bar.setAttribute("aria-label", label);
      return el("div", "blanket-metric", rowHeading(label, value + "%"), bar);
    });

    const unavailableTds = el("button", "blanket-panel-tds", "TDS unavailable");
    unavailableTds.disabled = true;
    const tdsActions = el("div", "blanket-tds-actions", unavailableTds);
    const quote = product.quoteEnabled
      ? link(new URL("index.html#contact", root), "Request Specification / Quote \u2192", "blanket-panel-quote")
      : el("button", "blanket-panel-quote", "Request Specification / Quote");
    if (!product.quoteEnabled) quote.disabled = true;
    const actions = el("div", "blanket-panel-actions", tdsActions, quote);
    const spec = (label, value) => el("div", "", el("dt", "", label),
      el("dd", "", value || "Not specified"));
    panel.replaceChildren(
      el("div", "blanket-panel-title",
        el("div", "blanket-panel-identity",
          el("div", "blanket-panel-labels", el("span", "blanket-panel-brand", product.brand),
            product.pressType && el("span", "", product.pressType)),
          el("h1", "", product.name),
          el("p", "blanket-panel-description", description || "Description not specified")),
        el("div", "blanket-panel-badges",
          product.thickness && el("span", "blanket-thickness-badge", product.thickness),
          compatibility?.label && el("span", "", compatibility.label))),
      el("section", "blanket-metric blanket-ink",
        rowHeading("Ink compatibility", compatibility?.label || "Not specified"),
        inkScale,
        el("div", "blanket-ink-labels", ...["Conventional", "Hybrid", "UV"].map(label => el("span", "", label)))),
      ...metrics,
      el("dl", "blanket-panel-specs", spec("Thickness [mm]", product.thickness),
        spec("Application", product.application)),
      actions
    );
    panel.dataset.productId = product.id;
    void documents(product).then(docs => {
      const tds = docs.filter(doc => doc.tds);
      if (!tds.length) return;
      const links = tds.flatMap(doc => {
        const actions = [];
        if (doc.viewEnabled !== false) {
          const view = link(doc.url, "View TDS", "blanket-panel-tds");
          view.target = "_blank";
          view.rel = "noopener";
          actions.push(view);
        }
        if (doc.downloadEnabled !== false) {
          const download = link(doc.url, "Download TDS", "blanket-panel-tds");
          download.download = "";
          actions.push(download);
        }
        return actions;
      });
      if (links.length) tdsActions.replaceChildren(...links);
    }).catch(console.error);
  }

  function renderSelection() {
    const [requestedGroup, requestedProduct] = location.hash.slice(1).split("/");
    const group = Object.hasOwn(groups, requestedGroup) ? requestedGroup : "conv";
    for (const anchor of tabs.querySelectorAll("a")) {
      if (anchor.hash === "#" + group) {
        anchor.setAttribute("aria-current", "page");
        tabs.scrollTo({ left: anchor.offsetLeft - tabs.offsetLeft - 16, behavior: "instant" });
      }
      else anchor.removeAttribute("aria-current");
    }
    if (!products) {
      panel.replaceChildren(el("h1", "", groups[group]), el("p", "", failed
        ? "Product information could not be loaded. Please reload the page."
        : "Loading products..."));
      return;
    }
    const items = products.filter(product => product.group === group && product.active !== false).sort((a, b) => a.displayOrder - b.displayOrder);
    selectedProduct = items.find(product => product.slug === requestedProduct) || items[0];
    if (!selectedProduct) {
      void selectBlanketModel(rig, null, root);
      panel.replaceChildren(el("h1", "", groups[group]), el("p", "", "No products are currently available in this category."));
      selector.replaceChildren();
      renderedGroup = null;
      document.getElementById("blanket-selector-count").textContent = "0 products";
      controls.querySelectorAll("button").forEach(button => { button.disabled = true; });
      return;
    }
    if (renderedGroup !== group) {
      selector.replaceChildren(...items.map(product => {
        const card = el("button", "blanket-selector-card");
        card.type = "button";
        card.dataset.productSlug = product.slug;
        const preview = el("img");
        preview.src = new URL(product.thumbnail || product.image || blanketPlaceholder.href, root);
        preview.alt = "";
        preview.loading = "lazy";
        if (product.thickness) card.append(el("span", "blanket-selector-thickness", product.thickness));
        card.append(preview, el("h3", "", product.name),
          el("p", "", product.shortDescription || product.type || product.technicalCharacteristics?.[0] || ""));
        return card;
      }));
      renderedGroup = group;
    }
    for (const card of selector.children) {
      card.setAttribute("aria-pressed", String(card.dataset.productSlug === selectedProduct.slug));
    }
    renderProduct(selectedProduct, group);
    selector.dataset.group = group;
    selector.dataset.selectedProduct = selectedProduct.slug;
    document.getElementById("blanket-selector-count").textContent = (items.indexOf(selectedProduct) + 1) + " of " + items.length;
    controls.querySelectorAll("button").forEach(button => { button.disabled = items.length < 2; });
    const active = selector.querySelector('[aria-pressed="true"]');
    selector.scrollTo({ left: active.offsetLeft - selector.offsetLeft - 8, behavior: "instant" });
  }

  tabs.addEventListener("click", event => {
    const anchor = event.target.closest("a");
    if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setLocation(anchor.hash.slice(1));
  });
  selector.addEventListener("click", event => {
    const card = event.target.closest("[data-product-slug]");
    if (card) setLocation(selector.dataset.group, card.dataset.productSlug);
  });
  controls.addEventListener("click", event => {
    const button = event.target.closest("[data-step]");
    if (!button || !selectedProduct) return;
    const items = products.filter(product => product.group === selectedProduct.group);
    const next = (items.indexOf(selectedProduct) + Number(button.dataset.step) + items.length) % items.length;
    setLocation(selectedProduct.group, items[next].slug);
  });
  window.addEventListener("hashchange", renderSelection);
  window.addEventListener("popstate", renderSelection);
  renderSelection();
  return {
    render(records) { products = records; renderSelection(); },
    fail() { failed = true; products = null; renderSelection(); }
  };
}

async function init() {
  const mount = document.querySelector("[data-blanket-configurator]");
  const catalogue = mount ? initBlanketConfigurator(mount) : null;
  try {
    const response = await fetch(new URL("data/products.json", root));
    if (!response.ok) throw new Error("Product information is unavailable.");
    const products = await response.json();
    const bySlug = new Map(products.map(product => [product.slug, product]));
    const jobs = [];
    for (const section of document.querySelectorAll("[data-product-docs]")) {
      const product = bySlug.get(section.dataset.productDocs);
      if (product) jobs.push(renderDocuments(section, product));
    }
    if (catalogue) jobs.push(catalogue.render(products));
    for (const grid of document.querySelectorAll("[data-catalogue-group]")) {
      const items = products.filter(product => product.group === grid.dataset.catalogueGroup);
      if (!items.length) grid.append(el("p", "", "No products are currently available in this category."));
      for (const product of items) {
        const card = catalogueCard(product);
        grid.append(card);
        jobs.push(appendCardDocuments(card, product));
      }
    }
    const library = document.querySelector("[data-technical-library]");
    if (library) {
      jobs.push(Promise.all(products.map(async product =>
        (await documents(product)).map(doc => documentRow(doc, product, true))
      )).then(rows => library.prepend(...rows.flat())));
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
