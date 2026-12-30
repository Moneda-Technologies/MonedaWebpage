const root = new URL("../", import.meta.url);
let productsRequest;

export const blanketGroups = {
  conv: "Conventional",
  uv: "UV & Combi",
  web: "Web & Newspaper",
  coating: "Coating Plates & Blankets",
  forms: "Business Forms"
};

export function readProducts() {
  return productsRequest ??= fetch(new URL("data/products.json", root), { cache: "no-cache" })
    .then(response => {
      if (!response.ok) throw new Error("Could not load products.json");
      return response.json();
    });
}

export function findBlanket(blankets, hash) {
  const [requestedGroup, requestedId] = hash.slice(1).split("/");
  const group = Object.hasOwn(blanketGroups, requestedGroup) ? requestedGroup : "conv";
  const items = blankets?.filter(product => product.group === group && product.active !== false) || [];
  return { group, items, product: items.find(item => item.id === requestedId) || items[0] };
}

export function blanketTexturePaths(product) {
  const model = product.model;
  return {
    image: product.image,
    backing: model.backingMap,
    core: model.coreSample ? model.coreImage || product.sideView : null,
    atlas: model.textureAtlas?.image
  };
}

// The blanket page starts this module independently of the viewer's module graph.
if (document.querySelector("script[data-preload-blanket]")) {
  void readProducts().then(products => {
    const { product } = findBlanket(products.filter(item => item.categoryId === "offset-printing-rubber-blankets"), location.hash);
    if (product?.model?.type !== "css-3d" || !product.model.source) return;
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
