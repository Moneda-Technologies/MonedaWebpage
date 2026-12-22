const root = new URL(".", import.meta.url);
const contact = "mailto:business@monedatechnologies.com";
const pressLabels = { sheetfed: "Sheet-fed", webfed: "Web-fed", both: "Both" };
const safeSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
let catalogueRequest;

function localUrl(path, directory) {
  if (typeof path !== "string" || !path.startsWith(directory + "/")) return null;
  const result = new URL(path, root);
  const base = new URL(directory + "/", root);
  return result.origin === base.origin && result.pathname.startsWith(base.pathname) ? result : null;
}

function categoryUrl(category) {
  return localUrl(category.page, "products")?.href ??
    new URL("products/index.html?category=" + encodeURIComponent(category.slug), root).href;
}

function productUrl(product) {
  return localUrl(product.page, "products")?.href ??
    new URL("products/product.html?product=" + encodeURIComponent(product.slug), root).href;
}

async function readData(filename) {
  const response = await fetch(new URL("data/" + filename, root), { cache: "no-cache" });
  if (!response.ok) throw new Error(filename + " could not be loaded.");
  const records = await response.json();
  return records;
}

function activeRecords(records, filename) {
  if (!Array.isArray(records)) throw new Error(filename + " must contain a list of records.");
  const ids = new Set();
  const slugs = new Set();
  const active = records.filter((record) => record?.active === true);
  for (const item of active) {
    if (!safeSlug.test(item.id ?? "") || !safeSlug.test(item.slug ?? "") ||
        typeof item.name !== "string" || !item.name.trim() || !Number.isFinite(item.sortOrder) ||
        ids.has(item.id) || slugs.has(item.slug)) {
      throw new Error("Invalid or duplicated active record in " + filename);
    }
    ids.add(item.id);
    slugs.add(item.slug);
  }
  return active.sort((first, second) => first.sortOrder - second.sortOrder);
}

function loadCatalogue() {
  catalogueRequest ??= Promise.all([readData("product-categories.json"), readData("products.json")])
    .then(([categoryData, productData]) => {
      const categories = activeRecords(categoryData?.categories, "product-categories.json");
      const categoryIds = new Set(categories.map((category) => category.id));
      const products = activeRecords(productData, "products.json")
        .filter((product) => categoryIds.has(product.categoryId));
      if (products.some(({ printing_application }) => !Object.hasOwn(pressLabels, printing_application))) {
        throw new Error("An active product has an invalid printing_application.");
      }
      return { categories, products };
    });
  return catalogueRequest;
}

function categoryOptions(category) {
  return [
    ...(category.printingSegments ?? []).filter((segment) => segment.showInPortfolio !== false).map((segment) => {
      const url = new URL(categoryUrl(category));
      url.searchParams.set("segment", segment.slug);
      return { name: segment.name, href: url.href, description: segment.description };
    }),
    ...(category.productGroups ?? []).filter((group) => group.active).map((group) => ({
      name: group.name, href: categoryUrl(group), description: group.shortDescription
    })),
    ...(category.rangeLinks ?? []).map((item) => ({ ...item, href: new URL(item.href, root).href }))
  ];
}

export async function catalogueNavigation() {
  const { categories } = await loadCatalogue();
  return categories.map((category) => ({
    name: category.name,
    href: categoryUrl(category),
    subcategories: categoryOptions(category)
  }));
}

export async function catalogueSearchEntries() {
  const { categories, products } = await loadCatalogue();
  return [
    ...categories.flatMap((category) => [{
      name: category.name, href: categoryUrl(category),
      keywords: category.shortDescription ?? ""
    }, ...categoryOptions(category).map((item) => ({
      name: item.name, href: item.href, keywords: item.description ?? ""
    }))]),
    ...products.map((product) => ({
      name: product.name, href: productUrl(product),
      keywords: [product.brand, product.shortDescription, pressLabel(product)].filter(Boolean).join(" ")
    }))
  ];
}

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((child) => child != null && child !== ""));
  return node;
}

function link(href, title, className) {
  const node = element("a", className, title);
  node.href = href;
  return node;
}

function note(message) {
  const node = element("p", "catalogue-status", message);
  node.setAttribute("role", "status");
  return node;
}

function heading(title, className = "section-title") {
  return element("h2", className, title);
}

function picture(record, { eager = false, className = "", decorative = false } = {}) {
  const fallback = element("div", "catalogue-image-status " + className, "Image unavailable");
  const source = localUrl(record.image, "assets");
  if (!source) return fallback;
  const image = element("img", className);
  image.alt = decorative ? "" : record.imageAlt || record.name;
  if (eager) image.fetchPriority = "high";
  else image.loading = "lazy";
  image.addEventListener("error", () => image.replaceWith(fallback), { once: true });
  image.src = source.href;
  return image;
}

function pageBanner(record, actions = null) {
  const background = picture({ ...record, image: record.bannerImage ?? record.image },
    { eager: true, className: "page-banner-image", decorative: true });
  const logo = localUrl(record.logo, "assets");
  const logoImage = logo && element("img", "page-banner-logo");
  if (logoImage) {
    logoImage.alt = record.brand ?? record.name;
    logoImage.src = logo.href;
    logoImage.addEventListener("error", () => logoImage.remove(), { once: true });
  }
  const copy = element("div", "page-banner-copy", logoImage,
    element("h1", "", record.bannerHeading ?? record.name),
    element("p", "", record.bannerDescription ?? record.shortDescription ?? record.description),
    actions);
  return element("section", "wrap page-banner", background, copy);
}

function breadcrumb(category, product, group) {
  const trail = element("ol", "", element("li", "", link(new URL("index.html", root), "Home")));
  if (category) trail.append(element("li", "", link(new URL("products/index.html", root), "Products")));
  if (product || group) trail.append(element("li", "", link(categoryUrl(category), category.name)));
  if (product && group && group.name !== product.name) trail.append(element("li", "", link(categoryUrl(group), group.name)));
  const current = element("li", "", (product ?? group ?? category)?.name ?? "Products");
  current.setAttribute("aria-current", "page");
  trail.append(current);
  const nav = element("nav", "breadcrumbs wrap", trail);
  nav.setAttribute("aria-label", "Breadcrumb");
  return nav;
}

function updateTitle(item) {
  document.title = item.name + " | Moneda Technologies";
  document.querySelector('meta[name="description"]')
    ?.setAttribute("content", item.shortDescription || item.description || item.name);
}

function categoryCard(category, action) {
  const card = element("a", "product-card",
    picture(category, { decorative: true }),
    element("div", "product-card-copy",
      element("h3", "", category.name),
      element("p", "", category.shortDescription || category.description),
      element("span", "card-action", action + " →")
    )
  );
  card.href = categoryUrl(category);
  return card;
}

function pressLabel(product) {
  return product.printing_application === "both" ? "Sheet-fed & Web-fed" : pressLabels[product.printing_application];
}

function productCard(product) {
  const card = element("a", "product-card catalogue-product-card",
    picture(product, { decorative: true }),
    element("div", "product-card-copy",
      element("h3", "", product.name),
      pressLabel(product) && element("span", "press-label", pressLabel(product)),
      element("p", "", product.shortDescription),
      element("span", "card-action", "View product →")
    )
  );
  card.href = productUrl(product);
  return card;
}

function categoryGrid(categories, showOptions = false) {
  if (!categories.length) return note("There are no active categories.");
  return element("div", "product-grid category-grid", ...categories.map((category) => {
    const card = categoryCard(category, "View products");
    if (!showOptions) return card;
    const options = categoryOptions(category);
    return element("article", "category-entry", card, options.length
      ? element("ul", "category-options", ...options.map((item) =>
        element("li", "", link(item.href, item.name))))
      : null);
  }));
}

function productList(title, products, message) {
  const content = products.length
    ? element("div", "product-grid", ...products.map(productCard))
    : note(message);
  return element("section", "wrap section", heading(title), content);
}

function productFilter(category, products) {
  const segments = category.printingSegments ?? Object.entries(pressLabels)
    .map(([id, name]) => ({ id, name, slug: id, printingSegment: id }));
  const options = [
    { slug: "", name: "All press types" },
    ...segments,
    ...(category.printingSegments ? [{ slug: "both", name: "Both", printingSegment: "both" }] : [])
  ];
  const select = element("select", "", ...options
    .map((segment) => {
      const option = element("option", "", segment.name);
      option.value = segment.slug;
      return option;
    }));
  const initialSlug = new URLSearchParams(location.search).get("segment");
  if (options.some((segment) => segment.slug === initialSlug)) select.value = initialSlug;
  const filter = element("label", "catalogue-filter", "Press applicability ", select);
  const result = element("div", "catalogue-results");
  result.setAttribute("aria-live", "polite");

  function update() {
    const choice = options.find((segment) => segment.slug === select.value);
    const matches = products.filter((product) =>
      !choice.slug || (choice.printingSegment === null
        ? product.segmentIds?.includes(choice.id)
        : product.printing_application === choice.printingSegment ||
          (choice.printingSegment !== "both" && product.printing_application === "both")));
    result.replaceChildren(matches.length
      ? element("div", "product-grid", ...matches.map(productCard))
      : note(products.length ? "No products match this press type." : "No individual products are listed in this category yet."));
    if (choice.showInPortfolio === false) result.prepend(note(choice.description));
  }

  select.addEventListener("change", () => {
    const url = new URL(location.href);
    if (select.value) url.searchParams.set("segment", select.value);
    else url.searchParams.delete("segment");
    history.replaceState(null, "", url);
    update();
  });
  update();
  const section = element("section", "wrap section",
    element("div", "catalogue-list-heading", heading("Products"), filter), result);
  section.id = category.rangeId ?? category.id + "-range";
  return section;
}

function enquiryLink(subject, label, className = "text-link") {
  return link(contact + "?subject=" + encodeURIComponent(subject), label, className);
}

function categoryPage(container, category, catalogue, group) {
  const listing = group ?? category;
  updateTitle(listing);
  const products = catalogue.products.filter((product) =>
    product.categoryId === category.id && (product.groupId ?? null) === (group?.id ?? null));
  const actions = element("div", "category-actions",
    enquiryLink(listing.name + " enquiry", "Make an enquiry", "button button-red"));
  if (safeSlug.test(listing.technicalAnchor ?? "")) {
    actions.append(link(new URL("index.html#" + listing.technicalAnchor, root),
      "Technical documents", "button"));
  }
  container.replaceChildren(breadcrumb(category, null, group), pageBanner(listing, actions));
  if (listing.description && listing.description !== listing.shortDescription) {
    container.append(element("div", "wrap category-summary", element("p", "", listing.description)));
  }
  const options = categoryOptions(listing);
  if (options.length) {
    container.append(element("section", "wrap section category-range",
      heading(listing.printingSegments?.length ? "Blanket Portfolio" : "Product Range"),
      element("div", "range-grid", ...options.map((item) =>
        element("article", "", element("h3", "", link(item.href, item.name)),
          item.description ? element("p", "", item.description) : null)))));
  }
  if (products.length || !options.length) container.append(productFilter(listing, products));
  const featured = products.filter((product) => listing.featuredDocumentIds?.includes(product.id));
  if (featured.length) {
    const rows = element("ul", "downloads", ...featured.map((product) => {
      const row = element("li");
      attachDocumentSummary(row, product);
      return row;
    }));
    container.append(element("section", "wrap section", heading("Technical Documentation"), rows));
  }
}

async function documentRows(product) {
  const sheets = product.tds_available ? product.tds_files.map((sheet) => ({
    ...sheet, title: sheet.name, manufacturer: true, description: "Language: " + sheet.language
  })) : [];
  const docs = [...sheets, ...(product.technicalDocuments ?? [])];
  const published = await Promise.all(docs.map(async (doc) => {
    const path = doc.manufacturer ? doc.downloadPath : doc.path;
    const downloadUrl = localUrl(path, "downloads") ?? localUrl(path, "assets");
    const viewUrl = downloadUrl;
    if (!doc.title || (doc.viewEnabled === false && doc.downloadEnabled === false) ||
        !downloadUrl?.pathname.toLowerCase().endsWith(".pdf") ||
        !viewUrl?.pathname.toLowerCase().endsWith(".pdf")) return null;
    const actions = element("div", "document-actions");
    if (doc.viewEnabled !== false) {
      const view = link(viewUrl, "View PDF", "button");
      view.target = "_blank";
      view.rel = "noopener";
      view.setAttribute("aria-label", "View " + doc.title + " PDF (opens in a new tab)");
      actions.append(view);
    }
    if (doc.downloadEnabled !== false) {
      const download = link(downloadUrl, "Download PDF", "button");
      download.download = "";
      download.setAttribute("aria-label", "Download " + doc.title + " PDF");
      actions.append(download);
    }
    return element("li", "", element("div", "", element("h3", "document-title", doc.title),
      doc.description && element("p", "", doc.description)), actions);
  }));
  return published.filter(Boolean);
}

function requestTds(product) {
  return enquiryLink(product.name + " TDS request", "Request TDS →");
}

async function attachDocumentSummary(row, product) {
  const additionalLinks = row.querySelector("[data-document-resources]");
  const documents = await documentRows(product);
  const title = element("div", "",
    element("h3", "document-title", link(productUrl(product), product.name, "inline-link")),
    additionalLinks
  );
  let actions = requestTds(product);
  if (documents.length === 1) {
    actions = documents[0].querySelector(".document-actions");
    title.append(element("p", "", documents[0].querySelector("h3").textContent));
  } else if (documents.length > 1) {
    actions = link(productUrl(product) + "#documents", "Technical documents", "button");
  }
  row.replaceChildren(title, actions);
}

async function showDocumentSection(section, product) {
  const rows = await documentRows(product);
  section.replaceChildren(heading("Technical Documentation"));
  if (rows.length) section.append(element("ul", "downloads", ...rows));
  else section.append(note("A technical data sheet is not available online."));
  if (!rows.length || !product.tds_available) section.append(requestTds(product));
}

function thicknessDiagram(diagram) {
  const figure = element("figure", "thickness-diagram");
  const source = localUrl(diagram.path, "assets");
  if (!source) {
    figure.append(note("Original thickness diagram is unavailable."));
    return figure;
  }
  const image = element("img");
  image.alt = diagram.alt || "Original product thickness diagram";
  image.width = 917;
  image.height = 246;
  const frame = element("div", "diagram-scroll", image);
  frame.tabIndex = 0;
  frame.setAttribute("role", "region");
  frame.setAttribute("aria-label", "Scrollable thickness diagram");
  const original = link(source, "Open original diagram", "inline-link");
  original.target = "_blank";
  original.rel = "noopener";
  figure.append(element("p", "diagram-scroll-hint", "Scroll the diagram to see all thicknesses."),
    frame, element("figcaption", "", diagram.caption, " ", original));
  image.addEventListener("error", () => {
    figure.replaceChildren(note("Original thickness diagram is unavailable."));
  }, { once: true });
  image.src = source.href;
  return figure;
}

function specifications(product) {
  const rows = Array.isArray(product.technicalSpecifications) ? product.technicalSpecifications :
    Object.entries(product.technicalSpecifications ?? {}).map(([label, value]) => ({ label, value }));
  if (!rows.length && !product.diagram) return null;
  const section = element("section", "", heading("Specifications"));
  section.id = "specifications";
  if (rows.length) {
    const list = element("dl", "specification-list");
    for (const entry of rows) {
      const label = entry.label + (entry.unit ? " (" + entry.unit + ")" : "");
      const value = Array.isArray(entry.values)
        ? new Intl.ListFormat("en").format(entry.values.map(String)) : entry.value;
      list.append(element("div", "", element("dt", "", label), element("dd", "", value)));
    }
    section.append(list);
  }
  if (product.diagram) section.append(thicknessDiagram(product.diagram));
  return section;
}

function productPage(container, product, catalogue) {
  updateTitle(product);
  const category = catalogue.categories.find((item) => item.id === product.categoryId);
  const group = category.productGroups?.find((item) => item.id === product.groupId && item.active);
  const benefits = Array.isArray(product.benefits) && product.benefits.length
    ? element("ul", "benefits", ...product.benefits.map((benefit) => element("li", "", benefit))) : null;
  const banner = pageBanner(product, element("div", "category-actions",
    link("#documents", "Technical Documents", "button button-red"),
    enquiryLink(product.name + " enquiry", "Make an enquiry", "button")));
  const introduction = element("section", "wrap section product-detail",
    element("div", "product-detail-copy",
      heading(product.bannerHeading ? product.name : "Product overview"),
      element("p", "", product.description),
      pressLabel(product) && element("p", "press-label", pressLabel(product)),
      benefits),
    picture(product, {
      eager: true,
      className: product.imageFit === "cover" ? "product-detail-image product-detail-image-cover" : "product-detail-image"
    }));
  const specs = specifications(product);
  const applications = product.applications
    ? element("section", "", heading("Applications"), element("p", "", product.applications)) : null;
  if (applications) applications.id = "applications";
  const documents = element("section", "wrap section", heading("Technical Documentation"), note("Checking documents…"));
  documents.id = "documents";
  const related = catalogue.products.filter((item) =>
    item.id !== product.id && product.relatedProductIds?.includes(item.id));
  container.replaceChildren(breadcrumb(category, product, group), banner, introduction);
  if (product.gallery?.length) container.append(element("section", "wrap section", heading("Product Gallery"),
    element("div", "product-grid", ...product.gallery.map((image) => picture({ ...product, image })))));
  if (specs || applications) container.append(element("div",
    "wrap section product-information" + (product.diagram ? " has-diagram" : ""), specs, applications));
  container.append(documents);
  const relatedSection = element("section", "wrap section related-products", heading("Related Products"),
    ...related.map((item) => link(productUrl(item), item.name + " →", "text-link")),
    link(categoryUrl(category), category.name + " →", "text-link"));
  relatedSection.id = "related-products";
  container.append(relatedSection);
  void showDocumentSection(documents, product);
}

function routeCatalogue(mount, catalogue) {
  const params = new URLSearchParams(location.search);
  const mode = mount.dataset.catalogue;
  if (mode === "home") {
    mount.replaceChildren(categoryGrid(catalogue.categories));
    return;
  }

  const categorySlug = params.get("category");
  if (mode === "category" || (mode === "index" && categorySlug !== null)) {
    const key = mode === "category" ? "id" : "slug";
    const requestedCategory = mode === "category" ? mount.dataset.category : categorySlug;
    const matches = (item) => item.active && item[key] === requestedCategory;
    const category = catalogue.categories.find((item) => matches(item) || item.productGroups?.some(matches));
    const group = category?.productGroups?.find(matches);
    if (category) categoryPage(mount, category, catalogue, group);
    else unavailable(mount, "Category unavailable");
    return;
  }
  if (mode === "product") {
    const product = catalogue.products.find((item) =>
      mount.dataset.product ? item.id === mount.dataset.product : item.slug === params.get("product"));
    if (product) productPage(mount, product, catalogue);
    else unavailable(mount, "Product unavailable");
    return;
  }
  const intro = pageBanner({
    name: "Our Products",
    shortDescription: "Offset printing consumables for consistent, high-quality results.",
    bannerImage: "assets/products-banner.webp"
  });
  mount.replaceChildren(breadcrumb(), intro,
    element("section", "wrap section", heading("Product Categories"), categoryGrid(catalogue.categories, true)),
    productList("Individual Products", catalogue.products, "There are no active products."));
}

function unavailable(mount, title) {
  mount.replaceChildren(element("section", "wrap section",
    element("h1", "", title),
    note("The requested listing is currently unavailable."),
    link(new URL("products/index.html", root), "Back to Products →", "text-link")));
}

function restoreFragment(mount) {
  if (!location.hash) return;
  const target = document.getElementById(location.hash.slice(1));
  if (target && mount.contains(target)) requestAnimationFrame(() => target.scrollIntoView());
}

export async function initialiseCatalogue() {
  const mount = document.querySelector("[data-catalogue]");
  const linkedDocuments = document.querySelectorAll("[data-catalogue-document]");
  try {
    const catalogue = await loadCatalogue();
    if (mount) {
      routeCatalogue(mount, catalogue);
      restoreFragment(mount);
    }
    for (const row of linkedDocuments) {
      const product = catalogue.products.find((item) => item.id === row.dataset.catalogueDocument);
      if (product) void attachDocumentSummary(row, product);
      else row.hidden = true;
    }
  } catch (error) {
    console.error(error);
    if (mount?.matches("main")) unavailable(mount, "Product catalogue unavailable");
    else if (mount) mount.replaceChildren(note("The product catalogue could not be loaded."));
    for (const row of linkedDocuments) row.replaceChildren(note("Product documentation could not be loaded."));
  }
}
