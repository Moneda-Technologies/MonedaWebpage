const root = new URL("../", import.meta.url);
const categories = {
  "offset-printing-rubber-blankets": {
    name: "Offset Printing Rubber Blankets", tab: "blankets"
  },
  "press-room-chemicals": { name: "Press Room Chemicals", tab: "chemicals" },
  "underpacking-solutions": { name: "Underpacking Solutions", tab: "mpack" }
};
const pressTypes = { sheetfed: "Sheet-fed", webfed: "Web-fed", both: "Sheet-fed and web-fed" };
const canonicalPaths = {
  "magnum-sf": "products/magnum-sf.html",
  "wash-fc": "products/wash-fc.html",
  "m-pack-paper": "products/m-pack.html"
};
const checks = new Map();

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
  const path = canonicalPaths[product.slug] || `products/product.html?product=${encodeURIComponent(product.slug)}`;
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
  const tds = product.tds_available === true && Array.isArray(product.tds_files) ? product.tds_files : [];
  const other = Array.isArray(product.technicalDocuments) ? product.technicalDocuments : [];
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

function genericDetail(mount, product) {
  const category = product.group === "barring"
    ? { name: "Blanket Barring", tab: "barring" }
    : categories[product.categoryId];
  const categoryHash = category.tab === "blankets"
    ? `#products/blankets/${product.group}` : `#products/${category.tab}`;
  const categoryUrl = new URL("index.html" + categoryHash, root);
  const breadcrumbs = el("nav", "breadcrumbs wrap", el("ol", "",
    el("li", "", link(new URL("index.html", root), "Home")),
    el("li", "", link(categoryUrl, category.name)), el("li", "", product.name)));
  breadcrumbs.setAttribute("aria-label", "Breadcrumb");
  breadcrumbs.querySelector("li:last-child").setAttribute("aria-current", "page");
  const title = el("section", "wrap section named-product",
    el("p", "catalogue-type", category.name),
    el("h1", "", product.name),
    el("p", "named-product-type", product.type),
    el("p", "", product.description || product.shortDescription),
    el("div", "category-actions",
      link(`mailto:business@monedatechnologies.com?subject=${encodeURIComponent(product.name + " enquiry")}`, "Make an enquiry", "button button-red"),
      link(categoryUrl, "Back to product range", "button")));
  const specs = [];
  if (product.thickness) specs.push(["Thickness", product.thickness]);
  if (pressTypes[product.printing_application]) specs.push(["Press applicability", pressTypes[product.printing_application]]);
  const information = el("div", "wrap section product-information");
  if (specs.length) {
    const rows = specs.map(([label, value]) => el("div", "", el("dt", "", label), el("dd", "", value)));
    information.append(el("section", "", el("h2", "section-title", "Specifications"), el("dl", "specification-list", ...rows)));
  }
  if (product.characteristics?.length) {
    const items = product.characteristics.map(item => el("li", "", item));
    information.append(el("section", "", el("h2", "section-title", "Technical Characteristics"), el("ul", "benefits", ...items)));
  }
  const section = el("section", "wrap section");
  section.id = "documents";
  section.hidden = true;
  mount.replaceChildren(breadcrumbs, title, ...(information.children.length ? [information] : []), section);
  document.title = `${product.name} | Moneda Technologies`;
  document.querySelector('meta[name="description"]')?.setAttribute("content", product.description || product.type);
  return renderDocuments(section, product);
}

async function init() {
  const response = await fetch(new URL("data/products.json", root));
  if (!response.ok) throw new Error("Product information is unavailable.");
  const products = await response.json();
  const bySlug = new Map(products.map(product => [product.slug, product]));
  const jobs = [];
  for (const section of document.querySelectorAll("[data-product-docs]")) {
    const product = bySlug.get(section.dataset.productDocs);
    if (product) jobs.push(renderDocuments(section, product));
  }
  const detail = document.querySelector("[data-product-detail]");
  if (detail) {
    const product = bySlug.get(new URLSearchParams(location.search).get("product"));
    if (product) jobs.push(genericDetail(detail, product));
    else detail.querySelector("h1").textContent = "Product unavailable";
  }
  const library = document.querySelector("[data-technical-library]");
  if (library) {
    jobs.push(Promise.all(products.map(async product =>
      (await documents(product)).map(doc => documentRow(doc, product, true))
    )).then(rows => library.prepend(...rows.flat())));
  }
  await Promise.all(jobs);
}

void init().catch(error => {
  console.error(error);
  const detail = document.querySelector("[data-product-detail] h1");
  if (detail) detail.textContent = "Product information is temporarily unavailable.";
});
