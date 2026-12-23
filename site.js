const siteRootUrl = new URL(".", import.meta.url);
const currentRoute = location.pathname;
const params = new URLSearchParams(location.search);
const blanketsSection = new Map([
  ["sheet-fed", "conv"],
  ["newspaper-web", "web"],
  ["business-forms", "forms"]
]).get(params.get("segment"));
const blanketsView = "products/blankets" + (blanketsSection ? "/" + blanketsSection : "");
const categoryViews = new Map([
  ["offset-printing-rubber-blankets", blanketsView],
  ["coating-plates", "products/blankets/coating"],
  ["press-room-chemicals", "products/chemicals"],
  ["underpacking-solutions", "products/mpack"]
]);
const productView = categoryViews.get(params.get("category")) ?? "products";
const redirects = new Map([
  ["about.html", "about"],
  ["contact.html", "contact"],
  ["products/", productView],
  ["products/index.html", productView],
  ...Array.from(categoryViews, ([slug, view]) => ["products/" + slug + ".html", view])
].map(([path, view]) => [new URL(path, siteRootUrl).pathname, view]));
const prototypeEntry = redirects.get(currentRoute);
const productPages = new Map([
  ["magnum-sf", "magnum-sf.html"],
  ["wash-fc", "wash-fc.html"],
  ["m-pack-paper", "m-pack.html"]
]);

if (currentRoute === new URL("products/product.html", siteRootUrl).pathname &&
    productPages.has(params.get("product"))) {
  const page = productPages.get(params.get("product"));
  const destination = new URL("products/" + page, siteRootUrl);
  destination.hash = location.hash;
  location.replace(destination);
} else if (prototypeEntry) {
  location.replace(new URL('index.html#' + prototypeEntry, siteRootUrl));
} else {
  void loadSharedChrome().catch(console.error);
}

function loadAsset(tag, attribute, path) {
  const asset = document.createElement(tag);
  if (tag === 'link') asset.rel = 'stylesheet';
  asset[attribute] = new URL(path, siteRootUrl);
  return new Promise((resolve, reject) => {
    asset.addEventListener('load', resolve, { once: true });
    asset.addEventListener('error', () => reject(new Error('Unable to load ' + path)), { once: true });
    document.head.prepend(asset);
  });
}

async function loadSharedChrome() {
  const homepage = new URL('index.html', siteRootUrl);
  const response = await fetch(homepage);
  if (!response.ok) throw new Error('Unable to load shared navigation.');
  const template = new DOMParser().parseFromString(await response.text(), 'text/html');
  const header = template.querySelector('header');
  const footer = template.querySelector('footer');
  for (const shell of [header, footer]) {
    for (const element of shell.querySelectorAll('[href], [src]')) {
      const attribute = element.hasAttribute('href') ? 'href' : 'src';
      element.setAttribute(attribute, new URL(element.getAttribute(attribute), homepage).href);
    }
  }
  for (const link of header.querySelectorAll('[aria-current]')) link.removeAttribute('aria-current');
  await Promise.all([
    loadAsset('link', 'href', 'assets/prototype.css'),
    loadAsset('script', 'src', 'assets/prototype.js')
  ]);
  document.querySelector('header').replaceWith(header);
  document.querySelector('footer').replaceWith(footer);
}
