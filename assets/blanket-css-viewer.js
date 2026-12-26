const sourceImages = new Map();

function loadSource(url) {
  if (!sourceImages.has(url)) {
    const image = new Image();
    image.src = url;
    sourceImages.set(url, image.decode().then(() => image).catch(error => {
      sourceImages.delete(url);
      throw error;
    }));
  }
  return sourceImages.get(url);
}

// Rectify a face of the isometric source into a flat texture without tinting it.
function sampleFace(image, origin, right, down, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  const basis = new DOMMatrix([
    (right[0] - origin[0]) / width, (right[1] - origin[1]) / width,
    (down[0] - origin[0]) / height, (down[1] - origin[1]) / height,
    ...origin
  ]);
  context.setTransform(basis.inverse());
  context.drawImage(image, 0, 0);
  return canvas;
}

function faceTexture(...args) {
  return `url("${sampleFace(...args).toDataURL()}")`;
}

function backingColor(image, left, near, start, end) {
  const inset = (end - start) * 0.3;
  const canvas = sampleFace(image, [left[0], left[1] + start + inset],
    [near[0], near[1] + start + inset], [left[0], left[1] + end - inset], 128, 4);
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  const channels = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 250) continue;
    channels.forEach((_, channel) => { channels[channel] += data[i + channel]; });
    count++;
  }
  return count ? `rgb(${channels.map(total => Math.round(total / count)).join(", ")})` : "#e6dcc8";
}

async function textureBlanket(model, url, source) {
  const image = await loadSource(url);
  if (!model.isConnected) return;
  const [far, right, left] = source.top;
  const near = [right[0] + left[0] - far[0], right[1] + left[1] - far[1]];
  model.querySelector(".css-blanket-face--top").style.backgroundImage =
    faceTexture(image, far, right, left, 512, 512);
  const offset = ([x, y], amount) => [x, y + amount];
  for (const [index, slab] of Array.from(model.children).entries()) {
    const [start, end] = source.edges.slice(index, index + 2);
    for (const face of slab.querySelectorAll(".css-blanket-face:not(.css-blanket-face--top)")) {
      const fromRight = face.matches(".css-blanket-face--right, .css-blanket-face--left");
      const bottom = face.matches(".css-blanket-face--bottom");
      if (bottom) {
        face.style.backgroundColor = backingColor(image, left, near, start, end);
        continue;
      }
      const corner = fromRight ? right : left;
      const texture = faceTexture(image, offset(corner, start), offset(near, start),
        offset(corner, end), 384, 12);
      face.style.backgroundImage = texture;
      if (fromRight) {
        face.style.backgroundImage = "none";
        const strip = document.createElement("span");
        strip.className = "css-blanket-edge-strip";
        strip.style.backgroundImage = texture;
        face.append(strip);
      }
    }
  }
}

export function createCssBlanket(config, productName, imageUrl) {
  const { width, depth } = config;
  const frame = document.createElement("div");
  frame.className = "css-blanket-frame";
  frame.setAttribute("aria-hidden", "true");
  frame.style.setProperty("--blanket-ratio", `${width} / ${depth}`);
  // Deeper sheets need more vertical clearance inside the fixed viewport.
  frame.style.setProperty("--blanket-fit", String(Math.min(1, Math.sqrt(0.7 * width / depth))));
  frame.style.setProperty("--blanket-unit", `calc(100cqw / ${width})`);
  frame.style.setProperty("--blanket-side-length", `calc(var(--blanket-unit) * ${depth})`);
  if (config.source) {
    frame.dataset.source = imageUrl;
    if (width === depth) frame.classList.add("css-blanket-isometric");
  }

  const model = document.createElement("div");
  model.className = "css-blanket-model";
  model.dataset.zoom = "1";
  frame.append(model);

  const layers = config.layers;
  let upper = layers.reduce((depth, layer) => depth + layer.thickness, 0) / 2;
  for (const [index, layer] of layers.entries()) {
    const slab = document.createElement("div");
    slab.className = "css-blanket-layer";
    if (layer.color) slab.style.setProperty("--layer-color", layer.color);
    if (layer.edgeColor || layer.color) slab.style.setProperty("--layer-edge", layer.edgeColor || layer.color);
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
  if (config.source && imageUrl) {
    model.classList.add("css-blanket-textured");
    void textureBlanket(model, imageUrl, config.source).catch(error => {
      console.warn("Unable to sample blanket artwork:", imageUrl, error);
    });
  }
  return frame;
}

export function setCssBlanketZoom(frame, zoom) {
  const model = frame?.querySelector(".css-blanket-model");
  if (!model) return;
  model.dataset.zoom = String(zoom);
  model.style.setProperty("--blanket-zoom", String(zoom));
}
