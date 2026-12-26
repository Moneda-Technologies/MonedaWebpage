import { createCssBlanket, setCssBlanketZoom } from "./blanket-css-viewer.js?v=stable-render";

let viewer;
let cssBlanket;
let selection = 0;
let selectedKey;

const preparedModels = new Map();

export function prepareBlanketModel(product, root) {
  if (product?.model?.type !== "css-3d") return null;
  if (!preparedModels.has(product.id)) {
    const image = product.image && new URL(product.image, root).href;
    preparedModels.set(product.id, createCssBlanket(product.model, product.name, image));
  }
  return preparedModels.get(product.id);
}

export async function selectBlanketModel(rig, product, root, nextCssBlanket) {
  const modelConfig = product?.model;
  const modelPath = ["glb", "gltf"].includes(modelConfig?.type) ? modelConfig.path : null;
  const key = product?.id ?? null;
  if (key === selectedKey) return;
  selectedKey = key;
  const request = ++selection;
  const stage = rig.closest(".sheet-stage");
  viewer?.hide();
  const wasCss = stage.dataset.viewer === "css-3d";
  stage.dispatchEvent(new Event("blanketproductchange"));
  cssBlanket?.remove();
  cssBlanket = null;
  if (modelConfig?.type === "css-3d") {
    cssBlanket = nextCssBlanket;
    rig.hidden = true;
    stage.append(cssBlanket);
    stage.dataset.viewer = "css-3d";
    stage._setBlanketZoom = zoom => setCssBlanketZoom(cssBlanket, zoom);
    stage.dispatchEvent(new Event("blanketviewchange"));
    return;
  }
  rig.hidden = !product || Boolean(modelPath);
  stage._setBlanketZoom = null;
  stage.dataset.viewer = modelPath ? "loading" : product ? "layered" : "empty";
  if (wasCss) stage.dispatchEvent(new Event("blanketviewchange"));
  if (!modelPath) return;

  try {
    const { createBlanketViewer, loadBlanket } = await import("./blanket-three-viewer.js");
    if (request !== selection) return;
    const url = new URL(modelPath, root);
    const model = await loadBlanket(url.href);
    if (request !== selection) return;
    viewer ??= createBlanketViewer(stage);
    viewer.show(model);
    stage._setBlanketZoom = zoom => viewer.setZoom(zoom);
    stage.dataset.viewer = "model";
  } catch (error) {
    if (request !== selection) return;
    viewer?.hide();
    rig.hidden = false;
    stage.dataset.viewer = "layered";
    console.warn("Unable to display the blanket model:", modelPath, error);
  }
}
