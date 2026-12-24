let selection;
let modelViewerModule;

export async function selectBlanketModel(rig, product, root) {
  selection?.abort();
  const controller = new AbortController();
  selection = controller;
  const { signal } = controller;
  const stage = rig.closest(".sheet-stage");
  stage.querySelector("model-viewer")?.remove();
  rig.hidden = !product;
  stage.dataset.viewer = product ? "layered" : "empty";
  if (!product?.model3d || !["glb", "gltf"].includes(product.model3dFormat)) return;

  try {
    const url = new URL(product.model3d, root);
    const availability = await fetch(url, { method: "HEAD", signal });
    if (!availability.ok || availability.headers.get("content-type")?.includes("text/html")) return;
    modelViewerModule ??= import("https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js")
      .catch(error => { modelViewerModule = null; throw error; });
    await modelViewerModule;
    if (signal.aborted) return;

    const viewer = document.createElement("model-viewer");
    viewer.alt = product.name;
    viewer.setAttribute("camera-orbit", stage.dataset.cameraOrbit || "0deg 52deg auto");
    // Keep it measurable during loading so the renderer can initialize.
    viewer.style.visibility = "hidden";
    viewer.addEventListener("load", () => {
      if (signal.aborted) return;
      viewer.style.visibility = "";
      rig.hidden = true;
      stage.dataset.viewer = "model";
    }, { once: true });
    viewer.addEventListener("error", () => {
      viewer.remove();
      if (signal.aborted) return;
      rig.hidden = false;
      stage.dataset.viewer = "layered";
    }, { once: true });
    viewer.src = url.href;
    stage.append(viewer);
  } catch {
    // The layered blanket stays visible when the file or renderer is unavailable.
  }
}
