import { createCssBlanket, releaseCssBlanket, setCssBlanketZoom } from "./blanket-css-viewer.js?v=viewer-startup";
import { blanketTexturePaths, withBlanketTimeout } from "./blanket-startup.js";

let viewer;
let cssBlanket;
let selection = 0;
let selectedKey;

const preparedModels = new Map();
const incompleteFrames = new WeakSet();

function trimPreparedModels(keepKey) {
  for (const [id, model] of preparedModels) {
    if (preparedModels.size <= 4) break;
    if (id === keepKey || id === selectedKey) continue;
    preparedModels.delete(id);
    if (model.pending) void model.ready.then(
      () => releaseCssBlanket(model.frame), () => releaseCssBlanket(model.frame));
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
    if (prepared.pending) void prepared.ready.catch(() => {
      if (preparedModels.get(id) === prepared) preparedModels.delete(id);
      incompleteFrames.add(prepared.frame);
      if (!prepared.frame.isConnected) releaseCssBlanket(prepared.frame);
    });
  }
  preparedModels.set(id, prepared);
  trimPreparedModels(id);
  return prepared;
}

export async function selectBlanketModel(rig, product, root, nextCssBlanket, isCurrent, retrySelection) {
  const modelConfig = product?.model;
  const modelPath = ["glb", "gltf"].includes(modelConfig?.type) ? modelConfig.path : null;
  const key = product?.id ?? null;
  const stage = rig.closest(".sheet-stage");
  if (key === selectedKey && cssBlanket && stage.dataset.textures === "ready") {
    rig.closest(".sheet-stage").dataset.viewer = "css-3d";
    return;
  }
  selectedKey = key;
  const request = ++selection;
  const stillSelected = () => request === selection && isCurrent();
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
  if (incompleteFrames.has(cssBlanket)) releaseCssBlanket(cssBlanket);
  cssBlanket = null;
  if (modelConfig?.type === "css-3d") {
    cssBlanket = nextCssBlanket.frame;
    rig.hidden = true;
    stage.dataset.textures = nextCssBlanket.pending ? "loading" : "ready";
    stage.append(cssBlanket);
    stage.dataset.viewer = "css-3d";
    stage._setBlanketZoom = zoom => setCssBlanketZoom(nextCssBlanket.frame, zoom);
    stage.dispatchEvent(new Event("blanketviewchange"));
    if (nextCssBlanket.pending) void nextCssBlanket.ready.then(() => {
      if (stillSelected()) stage.dataset.textures = "ready";
    }).catch(error => {
      if (!stillSelected()) return;
      stage.dataset.textures = "error";
      const message = stage.querySelector(".blanket-model-loading");
      if (message) {
        message.textContent = "Some model details could not load. ";
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "button";
        retry.textContent = "Retry";
        retry.addEventListener("click", retrySelection, { once: true });
        message.append(retry);
        message.style.display = "block";
      }
      console.warn("Unable to load all product materials:", key, error);
    });
    return;
  }
  rig.hidden = !product || Boolean(modelPath);
  stage._setBlanketZoom = null;
  stage.dataset.viewer = modelPath ? "loading" : product ? "layered" : "empty";
  if (wasCss) stage.dispatchEvent(new Event("blanketviewchange"));
  if (!modelPath) return;

  try {
    const { createBlanketViewer, loadBlanket } = await withBlanketTimeout(
      import("./blanket-three-viewer.js?v=viewer-performance"), "3D renderer loading timed out.");
    if (!stillSelected()) return;
    const url = new URL(modelPath, root);
    const model = await withBlanketTimeout(loadBlanket(url.href), "3D model loading timed out.");
    if (!stillSelected()) return;
    viewer ??= createBlanketViewer(stage, available => {
      rig.hidden = available;
      stage.dataset.viewer = available ? "model" : "layered";
      stage._setBlanketZoom = available ? zoom => viewer.setZoom(zoom) : null;
    });
    viewer.show(model);
  } catch (error) {
    if (!stillSelected()) return;
    viewer?.hide();
    throw error;
  }
}
