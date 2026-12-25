export function createCssBlanket(config, productName) {
  const { width, depth } = config;
  const frame = document.createElement("div");
  frame.className = "css-blanket-frame";
  frame.setAttribute("aria-hidden", "true");
  frame.style.setProperty("--blanket-ratio", `${width} / ${depth}`);
  frame.style.setProperty("--blanket-unit", `calc(100cqw / ${width})`);

  const model = document.createElement("div");
  model.className = "css-blanket-model";
  model.dataset.zoom = "1";
  frame.append(model);

  const layers = config.layers;
  let upper = layers.reduce((depth, layer) => depth + layer.thickness, 0) / 2;
  for (const [index, layer] of layers.entries()) {
    const slab = document.createElement("div");
    slab.className = "css-blanket-layer";
    slab.style.setProperty("--layer-color", layer.color);
    slab.style.setProperty("--layer-edge", layer.edgeColor || layer.color);
    if (layer.texture === "weave") slab.classList.add("css-blanket-layer--woven");
    slab.style.setProperty("--layer-depth", `calc(var(--blanket-unit) * ${layer.thickness})`);
    slab.style.setProperty("--layer-center", `calc(var(--blanket-unit) * ${upper - layer.thickness / 2})`);

    const faces = ["front", "back", "left", "right"];
    if (index === 0) faces.push("top");
    if (index === layers.length - 1) faces.push("bottom");
    for (const face of faces) {
      const surface = document.createElement("div");
      surface.className = `css-blanket-face css-blanket-face--${face}`;
      if (face === "top" && productName) {
        const label = document.createElement("span");
        label.className = "css-blanket-surface-label";
        label.textContent = productName;
        surface.append(label);
      }
      slab.append(surface);
    }
    model.append(slab);
    upper -= layer.thickness;
  }
  return frame;
}

export function setCssBlanketZoom(frame, zoom) {
  const model = frame?.querySelector(".css-blanket-model");
  if (!model) return;
  model.dataset.zoom = String(zoom);
  model.style.setProperty("--blanket-zoom", String(zoom));
}
