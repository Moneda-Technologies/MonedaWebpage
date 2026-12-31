const sourceImages = new Map();

const textureUrls = new WeakMap();

function loadSource(url) {
  const pending = sourceImages.get(url);
  if (pending) return pending;

  const image = new Image();
  image.fetchPriority = "high";
  image.src = url;
  const decoded = image.decode().then(() => image).finally(() => {
    sourceImages.delete(url);
  });
  sourceImages.set(url, decoded);
  return decoded;
}

function textureCanvas(width, height) {
  if (typeof OffscreenCanvas === "function" && typeof OffscreenCanvas.prototype.convertToBlob === "function") {
    return new OffscreenCanvas(width, height);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function printUnderside(model, config, logoUrl, urls) {
  if (!config.backsidePrint && config.backsideStyle !== "black-stripe") return;
  const surface = model.querySelector(".css-blanket-face--bottom");
  const logo = logoUrl ? await loadSource(logoUrl) : null;
  await document.fonts.ready;
  const width = 4096;
  const height = Math.round(width * config.depth / config.width);
  const canvas = textureCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = surface.style.backgroundColor;
  context.fillRect(0, 0, width, height);
  if (config.backsideTexture && config.backingMap) {
    const fabric = await loadSource(new URL(config.backingMap, new URL("../", import.meta.url)).href);
    context.drawImage(fabric, 0, 0, width, height);
  }
  if (config.backsideStyle === "black-stripe") {
    const stripeHeight = height * config.backsideStripeFraction;
    context.fillStyle = "#000000";
    context.fillRect(0, (height - stripeHeight) / 2, width, stripeHeight);
    surface.style.backgroundImage = await encodeTexture(canvas, urls);
    surface.replaceChildren();
    return;
  }
  context.fillStyle = config.backsideStyle === "factory-red" ? "#6b2925" : "#1e5337";
  const unit = width / 1000;
  for (const fraction of [.26, .74]) {
    for (let x = 0; x <= 1000; x += 2) {
      context.beginPath();
      context.arc(x * unit, height * fraction, .55 * unit, 0, Math.PI * 2);
      context.fill();
    }
  }
  const fontSize = width * .035;
  context.font = logo
    ? `400 ${fontSize}px "Arial Narrow", Arial, sans-serif`
    : `400 ${fontSize}px Arial, sans-serif`;
  context.letterSpacing = `${fontSize * .035}px`;
  const logoWidth = logo ? fontSize * 4 : 0;
  const logoHeight = logo ? logoWidth * logo.naturalHeight / logo.naturalWidth : 0;
  const gap = logo ? fontSize * .45 : 0;
  const textWidth = context.measureText(config.backsidePrint).width;
  const start = (width - logoWidth - gap - textWidth) / 2;
  if (logo) context.drawImage(logo, start, (height - logoHeight) / 2, logoWidth, logoHeight);
  context.fillStyle = "#505451";
  context.textBaseline = "middle";
  context.fillText(config.backsidePrint, start + logoWidth + gap, height / 2);
  const texture = await encodeTexture(canvas, urls);
  surface.style.backgroundImage = texture;
  // One opaque face contains the backing and all printing, with no competing planes.
  surface.replaceChildren();
  surface.classList.remove("css-blanket-face--printed-bottom");
}

async function encodeTexture(canvas, urls) {
  // These maps are never added to the DOM. Use the offscreen encoder so
  // on-screen animation does not compete with DOM canvas idle encoding.
  const blob = canvas.convertToBlob
    ? await canvas.convertToBlob()
    : await new Promise(resolve => canvas.toBlob(resolve));
  if (!blob) throw new Error("Could not encode blanket texture.");
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    urls.push(url);
    return `url("${url}")`;
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export function releaseCssBlanket(frame) {
  for (const url of textureUrls.get(frame) || []) URL.revokeObjectURL(url);
  textureUrls.delete(frame);
}

// Rectify a face of the isometric source into a flat texture without tinting it.
function sampleFace(image, origin, right, down, width, height) {
  const canvas = textureCanvas(width, height);
  const context = canvas.getContext("2d");
  const basis = new DOMMatrix([
    (right[0] - origin[0]) / width, (right[1] - origin[1]) / width,
    (down[0] - origin[0]) / height, (down[1] - origin[1]) / height,
    ...origin
  ]);
  context.imageSmoothingQuality = "high";
  context.setTransform(basis.inverse());
  context.drawImage(image, 0, 0);
  return canvas;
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

function makeEdgeStrip(face) {
  face.style.backgroundImage = "none";
  const strip = document.createElement("span");
  strip.className = "css-blanket-edge-strip";
  face.append(strip);
  return strip;
}

async function applyTextureAtlas(model, atlas, url, surfaceColor) {
  await loadSource(url);
  const { width, height, top, walls, bottomColor } = atlas;
  function paint(surface, [x, y, w, h]) {
    surface.style.backgroundImage = `url("${url}")`;
    surface.style.backgroundSize = `${100 * width / w}% ${100 * height / h}%`;
    surface.style.backgroundPosition = `${100 * x / (width - w)}% ${100 * y / (height - h)}%`;
    surface.style.backgroundRepeat = "no-repeat";
  }

  const topFace = model.querySelector(".css-blanket-face--top");
  if (surfaceColor) topFace.style.backgroundColor = surfaceColor;
  else paint(topFace, top);
  model.querySelector(".css-blanket-face--bottom").style.backgroundColor = bottomColor;
  for (const [index, slab] of Array.from(model.children).entries()) {
    const [front, side] = walls[index];
    for (const face of slab.querySelectorAll(".css-blanket-face--front, .css-blanket-face--back")) paint(face, front);
    for (const face of slab.querySelectorAll(".css-blanket-face--left, .css-blanket-face--right")) paint(makeEdgeStrip(face), side);
  }
}

// Every wall uses its own UV orientation so the blue edge always faces +Z.
function mapPerimeterFace(face, strip, edgeColor, shortSideRatio, applyTexture, fabricTile) {
  const direction = face.className.split("--").at(-1);
  const vertical = direction === "left" || direction === "right";
  const length = vertical ? Math.round(strip.width * shortSideRatio) : strip.width;
  const mapped = textureCanvas(vertical ? strip.height : length, vertical ? length : strip.height);
  const context = mapped.getContext("2d");
  context.translate(mapped.width / 2, mapped.height / 2);
  if (vertical) context.rotate(direction === "left" ? Math.PI / 2 : -Math.PI / 2);
  if (direction === "back") context.scale(fabricTile ? -1 : 1, -1);
  if (fabricTile) {
    const shortLength = Math.round(strip.width * shortSideRatio);
    const offsets = { front: 0, right: strip.width, back: strip.width + shortLength, left: 2 * strip.width + shortLength };
    context.translate(-length / 2 - offsets[direction], -strip.height / 2);
    context.fillStyle = context.createPattern(fabricTile, "repeat-x");
    context.fillRect(offsets[direction], 0, length, strip.height);
  } else {
    context.drawImage(strip, (strip.width - length) / 2, 0, length, strip.height,
      -length / 2, -strip.height / 2, length, strip.height);
  }
  face.style.backgroundColor = edgeColor;
  applyTexture(face, mapped);
}

function wovenBackingTile(fabric, width, height, depthRatio) {
  const perimeter = 2 * (width + Math.round(width * depthRatio));
  const halfRepeat = Math.min(fabric.naturalWidth, Math.round(perimeter / 16));
  const tile = textureCanvas(2 * halfRepeat, height);
  const context = tile.getContext("2d");
  const x = Math.floor((fabric.naturalWidth - halfRepeat) / 2);
  const y = Math.floor((fabric.naturalHeight - height) / 2);
  context.drawImage(fabric, x, y, halfRepeat, height, 0, 0, halfRepeat, height);
  context.translate(tile.width, 0);
  context.scale(-1, 1);
  context.drawImage(fabric, x, y, halfRepeat, height, 0, 0, halfRepeat, height);
  const repeat = textureCanvas(Math.round(perimeter / 8), height);
  repeat.getContext("2d").drawImage(tile, 0, 0, repeat.width, height);
  return repeat;
}

function fineSideMaterial(config, index, color) {
  const width = 4096;
  const height = Math.max(8, Math.round(width * config.layers[index].thickness / config.width));
  const canvas = textureCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = color;
  context.fillRect(0, 0, width, height);
  let seed = 9137 + index;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Native fine detail, generated independently for each material.
  const pixels = context.getImageData(0, 0, width, height);
  for (let offset = 0; offset < pixels.data.length; offset += 4) {
    const variation = (random() - .5) * (index === 2 ? 14 : 10);
    for (let channel = 0; channel < 3; channel++) {
      pixels.data[offset + channel] += variation;
    }
  }
  context.putImageData(pixels, 0, 0);
  if (index === config.layers.length - 1) {
    context.lineWidth = .65;
    for (let fiber = 0; fiber < width * height / 12; fiber++) {
      const x = random() * width;
      const y = random() * height;
      context.strokeStyle = random() < .5 ? "#ffffff32" : "#57463028";
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + 2 + random() * 5, y + (random() - .5) * 3);
      context.stroke();
    }
  }
  return canvas;
}

function textureJoinedWalls(model, image, source, left, near, backingUrl, config, fabric, corePhoto, applyTexture) {
  const backingIndex = config.layers.length - 1;
  const foamColor = "#242326";
  const bondColor = "#d1bd8f";
  const backingTint = backingColor(image, left, near, ...source.edges.slice(backingIndex, backingIndex + 2));
  const depthRatio = config.depth / config.width;
  const topColors = sampleFace(image, [left[0], left[1] + 3],
    [near[0], near[1] + 3], [left[0], left[1] + 6], 1, 1);
  const [r, g, b] = topColors.getContext("2d").getImageData(0, 0, 1, 1).data;
  const edgeBlue = `rgb(${r}, ${g}, ${b})`;
  // Fill transparent antialiasing pixels at the blue perimeter with the wall color.
  model.querySelector(".css-blanket-face--top").style.backgroundColor = edgeBlue;
  for (const [index, slab] of Array.from(model.children).entries()) {
    const walls = [...slab.querySelectorAll(".css-blanket-face:not(.css-blanket-face--top,.css-blanket-face--bottom)")];
    if (index === 0) {
      for (const wall of walls) wall.style.backgroundColor = edgeBlue;
      continue;
    }
    let strip;
    let color;
    if (index === backingIndex) {
      color = backingTint;
      const bottom = slab.querySelector(".css-blanket-face--bottom");
      bottom.style.backgroundColor = color;
      if (config.wovenBackingEdges && fabric) {
        const width = 4000;
        const height = Math.round(width * config.layers[index].thickness / config.width);
        const tile = wovenBackingTile(fabric, width, height, depthRatio);
        for (const wall of walls) {
          mapPerimeterFace(wall, { width, height }, color, depthRatio, applyTexture, tile);
        }
        continue;
      }
      if (fabric) {
        const width = fabric.naturalWidth;
        strip = textureCanvas(width, Math.max(1, Math.round(width * config.layers[index].thickness / config.width)));
        strip.getContext("2d").drawImage(fabric, 0, 0, strip.width, strip.height,
          0, 0, strip.width, strip.height);
      }
    } else if (index === 2 && corePhoto && config.coreSample) {
      // Rectify the porous core in the product photograph at its native sampling density.
      const [start, finish, down] = config.coreSample;
      const sampleWidth = Math.round(Math.hypot(finish[0] - start[0], finish[1] - start[1]));
      const sampleHeight = Math.round(Math.hypot(down[0] - start[0], down[1] - start[1]));
      strip = sampleFace(corePhoto, start, finish, down, sampleWidth, sampleHeight);
      color = foamColor;
    } else {
      const [start, end] = source.edges.slice(index, index + 2);
      const inset = (end - start) * (index === 1 ? .08 : .18);
      const from = ([x, y], offset) => [x, y + offset];
      const sampleWidth = Math.round(Math.hypot(near[0] - left[0], near[1] - left[1]));
      const sampleHeight = Math.max(1, Math.floor(end - start - 2 * inset));
      strip = sampleFace(image, from(left, start + inset), from(near, start + inset),
        from(left, end - inset), sampleWidth, sampleHeight);
      color = index === 1 ? bondColor : foamColor;
    }
    if (config.fineSideMaterials) {
      if (index === 1) color = "#e7ddc1";
      strip = fineSideMaterial(config, index, color);
      // Keep each slab's own material behind the texture, including seams.
      slab.style.setProperty("--layer-color", color);
      slab.style.setProperty("--layer-edge", color);
    }
    for (const wall of walls) {
      if (strip) mapPerimeterFace(wall, strip, color, depthRatio, applyTexture);
      else wall.style.backgroundColor = color;
    }
  }
}

async function textureBlanket(model, url, source, backingUrl, config, coreUrl, applyTexture) {
  const [image, fabric, corePhoto] = await Promise.all([
    loadSource(url),
    backingUrl ? loadSource(backingUrl).catch(() => null) : null,
    coreUrl ? loadSource(coreUrl).catch(() => null) : null
  ]);
  const [far, right, left] = source.top;
  const near = [right[0] + left[0] - far[0], right[1] + left[1] - far[1]];
  const resolution = config.surfaceResolution || 1024;
  applyTexture(model.querySelector(".css-blanket-face--top"),
    sampleFace(image, far, right, left, resolution, resolution));
  if (backingUrl) {
    model.classList.add("css-blanket-joined-walls");
    textureJoinedWalls(model, image, source, left, near, backingUrl, config, fabric, corePhoto, applyTexture);
    return;
  }
  const offset = ([x, y], amount) => [x, y + amount];
  for (const [index, slab] of Array.from(model.children).entries()) {
    const [start, end] = source.edges.slice(index, index + 2);
    const textures = new Map();
    const isBacking = index === model.children.length - 1;
    const backingTint = isBacking ? backingColor(image, left, near, start, end) : null;
    for (const face of slab.querySelectorAll(".css-blanket-face:not(.css-blanket-face--top)")) {
      const fromRight = face.matches(".css-blanket-face--right, .css-blanket-face--left");
      const bottom = face.matches(".css-blanket-face--bottom");
      if (bottom) {
        face.style.backgroundColor = backingTint;
        continue;
      }
      const corner = fromRight ? right : left;
      if (!textures.has(corner)) textures.set(corner, sampleFace(image, offset(corner, start),
        offset(near, start), offset(corner, end), 896, Math.max(2, Math.ceil(end - start))));
      const texture = textures.get(corner);
      if (fromRight) {
        applyTexture(makeEdgeStrip(face), texture);
      } else {
        applyTexture(face, texture);
      }
    }
  }
}

export function createCssBlanket(config, productName, imageUrl, { logoUrl, backsideLogoUrl, backingUrl, coreUrl, atlasUrl } = {}) {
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
  const previewLayers = [];
  let upper = layers.reduce((depth, layer) => depth + layer.thickness, 0) / 2;
  for (const [index, layer] of layers.entries()) {
    const slab = document.createElement("div");
    slab.className = "css-blanket-layer";
    const color = layer.color || layer.previewColor;
    if (color) slab.style.setProperty("--layer-color", color);
    if (layer.edgeColor || color) slab.style.setProperty("--layer-edge", layer.edgeColor || color);
    if (layer.previewColor) previewLayers.push([slab, layer]);
    if (layer.texture === "weave") slab.classList.add("css-blanket-layer--woven");
    slab.style.setProperty("--layer-depth", `calc(var(--blanket-unit) * ${layer.thickness})`);
    slab.style.setProperty("--layer-center", `calc(var(--blanket-unit) * ${upper - layer.thickness / 2})`);

    const faces = ["front", "back", "left", "right"];
    if (index === 0) faces.push("top");
    if (index === layers.length - 1) faces.push("bottom");
    for (const face of faces) {
      const surface = document.createElement("div");
      surface.className = `css-blanket-face css-blanket-face--${face}`;
      if (face === "bottom" && config.backsidePrint && !backsideLogoUrl) {
        const print = document.createElement("span");
        print.className = "css-blanket-backside-print";
        print.textContent = config.backsidePrint;
        surface.append(print);
      }
      if (face === "top" && productName) {
        const label = document.createElement("span");
        label.className = "css-blanket-surface-label";
        if (logoUrl) {
          const mark = document.createElement("img");
          mark.className = "blanket-brand-logo";
          mark.alt = "";
          mark.width = 1500;
          mark.height = 508;
          mark.src = logoUrl;
          label.append(mark);
        }
        label.append(document.createTextNode(productName));
        surface.append(label);
      }
      slab.append(surface);
    }
    model.append(slab);
    upper -= layer.thickness;
  }
  async function loadTextures() {
    model.classList.add("css-blanket-textured");
    const urls = [];
    textureUrls.set(frame, urls);
    if (atlasUrl) {
      try {
        await applyTextureAtlas(model, config.textureAtlas, atlasUrl, config.surfaceColor);
        await printUnderside(model, config, backsideLogoUrl, urls);
        return true;
      } catch (error) {
        console.warn("Unable to load precomputed blanket textures:", atlasUrl, error);
      }
    }
    const encodings = new Map();
    const pending = [];
    function applyTexture(surface, canvas) {
      if (!encodings.has(canvas)) encodings.set(canvas, encodeTexture(canvas, urls));
      pending.push(encodings.get(canvas).then(texture => {
        surface.style.backgroundImage = texture;
      }).catch(error => {
        console.warn("Unable to decode blanket texture:", imageUrl, error);
      }));
    }

    let textured = true;
    await textureBlanket(model, imageUrl, config.source, backingUrl, config, coreUrl, applyTexture).catch(error => {
      textured = false;
      console.warn("Unable to sample blanket artwork:", imageUrl, error);
    });
    await Promise.all(pending);
    await printUnderside(model, config, backsideLogoUrl, urls);
    return textured;
  }

  const prepared = { frame, pending: Boolean(config.source && imageUrl), ready: null };
  if (prepared.pending) {
    prepared.ready = loadTextures().then(textured => {
      if (textured && !config.fineSideMaterials) {
        for (const [slab, layer] of previewLayers) {
          if (!layer.color) slab.style.removeProperty("--layer-color");
          if (!layer.edgeColor && !layer.color) slab.style.removeProperty("--layer-edge");
        }
      }
      prepared.pending = false;
      prepared.ready = null;
    });
  }
  return prepared;
}

export function setCssBlanketZoom(frame, zoom) {
  const model = frame?.querySelector(".css-blanket-model");
  if (!model) return;
  model.dataset.zoom = String(zoom);
  model.style.setProperty("--blanket-zoom", String(zoom));
}
