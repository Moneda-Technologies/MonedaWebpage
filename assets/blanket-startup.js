const root = new URL("../", import.meta.url);
const requests = new Map();

export async function withBlanketTimeout(operation, message) {
  let timer;
  try {
    return await Promise.race([operation, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), 15000);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

function readJson(path) {
  if (!requests.has(path)) {
    requests.set(path, fetch(new URL(path, root), {
      cache: "no-cache", signal: AbortSignal.timeout(15000)
    })
      .then(response => {
        if (!response.ok) throw new Error("Could not load " + path);
        return response.json();
      }).catch(error => {
        requests.delete(path);
        throw error;
      }));
  }
  return requests.get(path);
}

export const blanketGroups = {
  conv: "Conventional",
  uv: "UV",
  web: "Web & Newspaper",
  coating: "Coating Plates & Blankets",
  forms: "Business Forms"
};

const blanketFiles = {
  conv: "conventional-blankets.json",
  uv: "uv-combi-blankets.json",
  web: "web-newspaper-blankets.json",
  coating: "coating-plates-blankets.json",
  forms: "business-forms.json"
};

export async function readProducts(hash = location.hash, includeLibrary = false) {
  if (document.querySelector("[data-blanket-configurator], script[data-preload-blanket]")) {
    const { group } = findBlanket(null, hash);
    return readJson("data/products/" + blanketFiles[group]);
  }
  const index = await readJson("data/products/product-index.json");
  const ids = [...document.querySelectorAll("[data-product-docs]")].map(node => node.dataset.productDocs);
  const groups = [...document.querySelectorAll("[data-catalogue-group]")].map(node => node.dataset.catalogueGroup);
  const selected = includeLibrary ? index
    : index.filter(product => ids.includes(product.id) || groups.includes(product.group));
  const files = [...new Set(selected.map(product => product.file))];
  const records = (await Promise.all(files.map(readJson))).flat();
  const byId = new Map(records.map(product => [product.id, product]));
  return index.map(product => byId.get(product.id) || product);
}

export function findBlanket(blankets, hash) {
  const [requestedGroup, requestedId] = hash.slice(1).split("/");
  // The former Combi tab opened Magnum Duo when no product was specified.
  const group = requestedGroup === "combi" ? "uv"
    : Object.hasOwn(blanketGroups, requestedGroup) ? requestedGroup : "conv";
  const slug = requestedId || (requestedGroup === "combi" ? "magnum-duo" : undefined);
  const productId = group === "uv" && slug === "magnum-uv" ? "uv-r" : slug;
  const items = blankets?.filter(product => product.group === group && product.active !== false) || [];
  return { group, items, product: items.find(item => item.id === productId) || items[0] };
}

export function blanketTexturePaths(product) {
  const model = product.model;
  return {
    image: model.sideArtwork?.image || product.image,
    backing: model.backingMap,
    core: model.coreSample ? model.coreImage || product.sideView : null,
    atlas: model.textureAtlas?.image
  };
}

// The blanket page starts this module independently of the viewer's module graph.
if (document.querySelector("script[data-preload-blanket]")) {
  void readProducts().then(products => {
    const { product } = findBlanket(products.filter(item => item.categoryId === "offset-printing-rubber-blankets"), location.hash);
    if (product?.model?.type !== "css-3d" || !(product.model.source || product.model.sideArtwork)) return;
    const { image, backing, core, atlas } = blanketTexturePaths(product);
    const paths = atlas ? [atlas] : [image, backing, core];
    for (const path of new Set(paths.filter(Boolean))) {
      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "image";
      link.fetchPriority = "high";
      link.href = new URL(path, root);
      document.head.append(link);
    }
  }, () => {
    // The catalogue reports a failed data request using its existing error state.
  });
}
