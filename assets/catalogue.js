import { prepareBlanketModel, selectBlanketModel } from "./blanket-model-source.js?v=stable-render";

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
  if (typeof path !== "string" || !/^downloads\/(?:[\w(). -]+\/)*[\w(). -]+\.pdf$/i.test(path)) return null;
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

function initBlanketConfigurator(selector, onSelection) {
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
  let renderedHash;

  function setLocation(group, productSlug) {
    const hash = "#" + group + (productSlug ? "/" + productSlug : "");
    if (location.hash !== hash) history.pushState(null, "", hash);
    renderSelection();
  }

  function renderProduct(product, group, preparedModel, docs) {
    rig.dataset.productId = product.id;
    document.getElementById("sheet-surface-name").textContent = product.name;
    document.getElementById("sheet-model-code").textContent = product.thickness || "";
    void selectBlanketModel(rig, product, root, preparedModel);
    document.getElementById("sheet-stage").setAttribute("aria-label", product.name + " interactive printing blanket model");
    document.querySelector(".blanket-category-watermark").textContent = groups[group];
    const thickness = parseFloat(product.thickness);
    if (Number.isFinite(thickness)) rig.style.setProperty("--sheet-thick", Math.max(8, Math.min(30, Math.round(thickness / 1.95 * 22))) + "px");
    else rig.style.removeProperty("--sheet-thick");

    const description = product.description || product.shortDescription;
    const compatibility = product.inkCompatibility;
    const tier = product.performanceTier;
    const rowHeading = (label, value) => el("div", "blanket-metric-heading",
      el("span", "", label), value && el("strong",
        String(value).toLowerCase() === "not specified" ? "blanket-value-unspecified" : "", value));

    const inkScale = el("div", "blanket-ink-scale");
    if (Number.isFinite(product.inkPosition)) {
      const marker = el("span", "blanket-ink-range");
      marker.style.left = Math.max(0, Math.min(100, product.inkPosition)) + "%";
      marker.setAttribute("aria-hidden", "true");
      inkScale.append(marker);
    } else if (product.inkRange) {
      const range = el("span", "blanket-ink-range");
      const [start, end] = product.inkRange;
      range.style.left = start + "%";
      range.style.width = end - start + "%";
      inkScale.append(range);
    }

    const metrics = [
      ["dotSharpness", "Dot sharpness", "teal"],
      ["durabilityDustResistance", "Durability / Dust Resist", "gold"],
      ["pressSpeedRating", "Press Speed Rating", "white"]
    ].map(([key, label, color]) => {
      const value = product[key];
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
    const quote = product.quoteEnabled !== false
      ? link(new URL("index.html#contact", root), "Request Specification / Quote \u2192", "blanket-panel-quote")
      : el("button", "blanket-panel-quote", "Request Specification / Quote");
    if (product.quoteEnabled === false) quote.disabled = true;
    const actions = el("div", "blanket-panel-actions", tdsActions, quote);
    const spec = (label, value) => el("div", "", el("dt", "", label),
      el("dd", "", value || "Not specified"));
    panel.replaceChildren(
      el("div", "blanket-panel-title",
        el("div", "blanket-panel-identity",
          el("div", "blanket-panel-labels", el("span", "blanket-panel-brand", product.brand),
            product.application && el("span", "", product.application)),
          el("h1", "", product.name),
          el("p", "blanket-panel-description", description || "Description not specified")),
        el("div", "blanket-panel-badges",
          product.thickness && el("span", "blanket-thickness-badge", product.thickness),
          compatibility && el("span", "", compatibility))),
      ...(tier ? [el("section", "blanket-metric blanket-tier",
        rowHeading("Performance tier", tier),
        el("div", "blanket-tier-options", ...["STD", "PRO", "PRO+", "MAX", "FLAGSHIP"].map(label => {
          const selected = label === tier;
          const option = el("span", "", label);
          if (selected) option.setAttribute("aria-current", "true");
          return option;
        })))] : []),
      el("section", "blanket-metric blanket-ink",
        rowHeading("Ink compatibility", compatibility || "Not specified"),
        inkScale,
        el("div", "blanket-ink-labels", ...["Conventional", "Hybrid", "UV"].map(label => el("span", "", label)))),
      ...metrics,
      el("dl", "blanket-panel-specs", spec("Thickness [mm]", product.thickness),
        spec("Application", product.applicationDetails || product.application)),
      ...(product.technicalCharacteristics?.length ? [el("section", "blanket-panel-characteristics",
        el("h2", "", "Technical characteristics"),
        el("ul", "", ...product.technicalCharacteristics.map(item => el("li", "", item))))] : []),
      actions
    );
    panel.dataset.productId = product.id;
    const tds = docs.filter(doc => doc.tds);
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
  }

  async function renderSelection() {
    if (products && renderedHash === location.hash) return;
    const hash = location.hash;
    if (products) renderedHash = hash;
    const [requestedGroup, requestedProduct] = location.hash.slice(1).split("/");
    const group = Object.hasOwn(groups, requestedGroup) ? requestedGroup : "conv";
    if (!products) {
      panel.replaceChildren(el("h1", "", groups[group]), el("p", "", failed
        ? "Product information could not be loaded. Please reload the page."
        : "Loading products..."));
      return;
    }
    const items = products.filter(product => product.group === group && product.active !== false);
    const nextProduct = items.find(product => product.id === requestedProduct) || items[0];
    const preparation = prepareBlanketModel(nextProduct, root);
    const [preparedModel, docs] = preparation || nextProduct?.tds || nextProduct?.documents
      ? await Promise.all([preparation, nextProduct ? documents(nextProduct) : []])
      : [null, []];
    if (renderedHash !== hash) return;
    selectedProduct = nextProduct;
    onSelection(nextProduct, group);
    for (const anchor of tabs.querySelectorAll("a")) {
      if (anchor.hash === "#" + group) {
        anchor.setAttribute("aria-current", "page");
        tabs.scrollTo({ left: anchor.offsetLeft - tabs.offsetLeft - 16, behavior: "instant" });
      }
      else anchor.removeAttribute("aria-current");
    }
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
        card.dataset.productSlug = product.id;
        const preview = el("img");
        const source = product.model?.source;
        if (source) {
          preview.classList.add("blanket-extruded-thumbnail");
          preview.addEventListener("load", () => {
            const [far, right, left] = source.top;
            const near = [right[0] + left[0] - far[0], right[1] + left[1] - far[1]];
            const edge = source.edges.at(-1);
            const clip = [far, right, [right[0], right[1] + edge],
              [near[0], near[1] + edge], [left[0], left[1] + edge], left]
              .map(([x, y]) => `${x / preview.naturalWidth * 100}% ${y / preview.naturalHeight * 100}%`);
            preview.style.clipPath = `polygon(${clip.join(",")})`;
          }, { once: true });
        }
        preview.alt = "";
        preview.loading = "lazy";
        preview.src = new URL(product.image || blanketPlaceholder.href, root);
        if (product.thickness) card.append(el("span", "blanket-selector-thickness", product.thickness));
        card.append(preview, el("h3", "", product.name),
          el("p", "", product.shortDescription || product.type || product.technicalCharacteristics?.[0] || ""));
        return card;
      }));
      renderedGroup = group;
    }
    for (const card of selector.children) {
      card.setAttribute("aria-pressed", String(card.dataset.productSlug === selectedProduct.id));
    }
    if (panel.dataset.productId !== selectedProduct.id) renderProduct(selectedProduct, group, preparedModel, docs);
    selector.dataset.group = group;
    selector.dataset.selectedProduct = selectedProduct.id;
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
    const items = products.filter(product => product.group === selectedProduct.group && product.active !== false);
    const next = (items.indexOf(selectedProduct) + Number(button.dataset.step) + items.length) % items.length;
    setLocation(selectedProduct.group, items[next].id);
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
  const related = document.querySelector("[data-related-products]");
  let catalogue;
  try {
    const library = document.querySelector("[data-technical-library]");
    const [products, categoryList] = await Promise.all([
      readData("products.json"),
      library || related ? readData("product-categories.json") : []
    ]);
    const byId = new Map(products.map(product => [product.id, product]));
    const categories = new Map(categoryList.map(category => [category.id, category]));
    const route = new URL(location.href);
    route.hash = "";
    const detail = byId.get(document.querySelector("[data-product-docs]")?.dataset.productDocs);
    const category = detail ? categories.get(detail.categoryId)
      : categoryList.find(item => categoryUrl(item).href === route.href);
    const updateRelated = () => renderRelated(related, categories, category);
    if (mount) catalogue = initBlanketConfigurator(mount, updateRelated);
    else updateRelated(detail);
    const jobs = [];
    for (const section of document.querySelectorAll("[data-product-docs]")) {
      const product = byId.get(section.dataset.productDocs);
      if (product) {
        const page = section.closest("main");
        if (page) renderProductDetail(page, product);
        jobs.push(renderDocuments(section, product));
      }
    }
    if (catalogue) catalogue.render(products.filter(product => product.categoryId === "offset-printing-rubber-blankets"));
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
      jobs.push(Promise.all(products.map(async product =>
        (await documents(product)).map(doc => documentRow(doc, product, categories))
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
