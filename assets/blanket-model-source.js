import { createCssBlanket, releaseCssBlanket, setCssBlanketZoom } from "./blanket-css-viewer.js?v=viewer-startup";
import { blanketTexturePaths } from "./blanket-startup.js";

let viewer;
let cssBlanket;
let selection = 0;
let selectedKey;

const preparedModels = new Map();

function trimPreparedModels(keepKey) {
  for (const [id, model] of preparedModels) {
    if (preparedModels.size <= 4) break;
    if (id === keepKey || id === selectedKey) continue;
    preparedModels.delete(id);
    if (model.pending) void model.ready.then(() => releaseCssBlanket(model.frame));
    else releaseCssBlanket(model.frame);
  }
}

export function prepareBlanketModel(product, root) {
  if (product?.model?.type !== "css-3d") return null;
  const id = product.id;
  let prepared = preparedModels.get(id);
  if (prepared) preparedModels.delete(id);
  else {
    const paths = blanketTexturePaths(product);
    const image = paths.image && new URL(paths.image, root).href;
    const logoUrl = new URL("assets/Asset 1Logo White.svg", root).href;
    const backsideLogoUrl = product.model.backsideLogo
      ? new URL(product.model.backsideLogo, root).href : null;
    const backingUrl = paths.backing ? new URL(paths.backing, root).href : null;
    const coreUrl = paths.core ? new URL(paths.core, root).href : null;
    const atlasUrl = paths.atlas ? new URL(paths.atlas, root).href : null;
    prepared = createCssBlanket(product.model, product.name, image, { logoUrl, backsideLogoUrl, backingUrl, coreUrl, atlasUrl });
  }
  preparedModels.set(id, prepared);
  trimPreparedModels(id);
  return prepared;
}

export async function selectBlanketModel(rig, product, root, nextCssBlanket) {
  const modelConfig = product?.model;
  const modelPath = ["glb", "gltf"].includes(modelConfig?.type) ? modelConfig.path : null;
  const key = product?.id ?? null;
  if (key === selectedKey && cssBlanket) {
    rig.closest(".sheet-stage").dataset.viewer = "css-3d";
    return;
  }
  selectedKey = key;
  const request = ++selection;
  const stage = rig.closest(".sheet-stage");
  const message = stage.querySelector(".blanket-model-loading");
  if (message) {
    message.textContent = "Loading product materials…";
    message.style.removeProperty("display");
  }
  viewer?.hide();
  const wasCss = stage.dataset.viewer === "css-3d";
  stage.dispatchEvent(new Event("blanketproductchange"));
  delete stage.dataset.textures;
  cssBlanket?.remove();
  cssBlanket = null;
  if (modelConfig?.type === "css-3d") {
    cssBlanket = nextCssBlanket.frame;
    rig.hidden = true;
    stage.dataset.textures = nextCssBlanket.pending ? "loading" : "ready";
    stage.append(cssBlanket);
    stage.dataset.viewer = "css-3d";
    stage._setBlanketZoom = zoom => setCssBlanketZoom(cssBlanket, zoom);
    stage.dispatchEvent(new Event("blanketviewchange"));
    if (nextCssBlanket.pending) void nextCssBlanket.ready.then(() => {
      if (request === selection) stage.dataset.textures = "ready";
    }).catch(error => {
      if (request !== selection) return;
      stage.dataset.textures = "error";
      stage.dataset.viewer = "empty";
      const message = stage.querySelector(".blanket-model-loading");
      if (message) {
        message.textContent = "Unable to load this product's 3D materials. ";
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "button";
        retry.textContent = "Retry";
        retry.addEventListener("click", () => location.reload(), { once: true });
        message.append(retry);
        message.style.display = "block";
      }
      console.error("Unable to load product materials:", key, error);
    });
    return;
  }
  rig.hidden = !product || Boolean(modelPath);
  stage._setBlanketZoom = null;
  stage.dataset.viewer = modelPath ? "loading" : product ? "layered" : "empty";
  if (wasCss) stage.dispatchEvent(new Event("blanketviewchange"));
  if (!modelPath) return;

  try {
    const { createBlanketViewer, loadBlanket } = await import("./blanket-three-viewer.js?v=viewer-performance");
    if (request !== selection) return;
    const url = new URL(modelPath, root);
    const model = await loadBlanket(url.href);
    if (request !== selection) return;
    viewer ??= createBlanketViewer(stage, available => {
      rig.hidden = available;
      stage.dataset.viewer = available ? "model" : "layered";
      stage._setBlanketZoom = available ? zoom => viewer.setZoom(zoom) : null;
    });
    viewer.show(model);
  } catch (error) {
    if (request !== selection) return;
    viewer?.hide();
    rig.hidden = false;
    stage.dataset.viewer = "layered";
    console.warn("Unable to display the blanket model:", modelPath, error);
  }
}
