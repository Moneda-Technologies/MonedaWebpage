const siteRootUrl = new URL(".", import.meta.url);
const currentRoute = location.pathname;
const params = new URLSearchParams(location.search);
const categoryPaths = new Map([
  ["offset-printing-rubber-blankets", "products/offset-printing-rubber-blankets.html"],
  ["coating-plates", "products/offset-printing-rubber-blankets.html#coating"],
  ["press-room-chemicals", "products/press-room-chemicals.html"],
  ["underpacking-solutions", "products/m-pack.html"],
  ["blanket-barring", "products/blanket-barring.html"]
]);
const queryDestination = categoryPaths.get(params.get("category")) || "products/index.html";
const redirects = new Map([
  ["about.html", "index.html#about"],
  ["contact.html", "index.html#contact"],
  ["products/coating-plates.html", categoryPaths.get("coating-plates")],
  ["products/underpacking-solutions.html", categoryPaths.get("underpacking-solutions")],
  ...(params.has("category") ? [["products/", queryDestination], ["products/index.html", queryDestination]] : [])
].map(([path, destination]) => [new URL(path, siteRootUrl).pathname, destination]));
const destination = redirects.get(currentRoute);
if (destination && new URL(destination, siteRootUrl).href !== location.href) {
  location.replace(new URL(destination, siteRootUrl));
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
    ...(!document.querySelector('link[href*="assets/prototype.css"]')
      ? [loadAsset('link', 'href', 'assets/prototype.css')] : []),
    loadAsset('script', 'src', 'assets/prototype.js')
  ]);
  if (currentRoute.startsWith(new URL('products/', siteRootUrl).pathname)) {
    header.querySelector('[data-nav="products"]').setAttribute('aria-current', 'page');
  }
  const currentHeader = document.querySelector('header');
  if (!currentHeader.hasAttribute('data-static-navigation')) currentHeader.replaceWith(header);
  document.querySelector('footer').replaceWith(footer);
}
