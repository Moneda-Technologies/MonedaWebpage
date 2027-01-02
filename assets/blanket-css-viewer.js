import { withBlanketTimeout } from "./blanket-startup.js";
import { createPolyesterPlate } from "./polyester-plate-viewer.js";
import { attachMylar } from "./kleber-mylar.js";

const sourceImages = new Map();

const textureUrls = new WeakMap();
let undersidePatternId = 0;

function undersideMarkings(width, height, color, density = 1) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const node = (tag, attributes) => {
    const element = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
  };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("css-blanket-underside-markings");
  const pitch = width / (256 * density);
  const radius = width / 256 * .23 / Math.sqrt(density);
  const id = `blanket-underside-dots-${++undersidePatternId}`;
  const defs = node("defs", {});
  const pattern = node("pattern", { id, width: pitch, height: pitch, patternUnits: "userSpaceOnUse" });
  pattern.append(node("circle", { cx: pitch / 2, cy: pitch / 2, r: radius, fill: color }));
  defs.append(pattern);
  svg.append(defs);
  for (const fraction of [.26, .74]) {
    const row = node("g", { transform: `translate(0 ${height * fraction - pitch / 2})` });
    row.append(node("rect", { width, height: pitch, fill: `url(#${id})` }));
    svg.append(row);
  }
  return svg;
}

function loadSource(url) {
  const pending = sourceImages.get(url);
  if (pending) return pending;

  const image = new Image();
  image.fetchPriority = "high";
  image.src = url;
  const decoded = withBlanketTimeout(image.decode(), "Blanket image did not decode in time.").then(() => image).catch(error => {
    if (sourceImages.get(url) === decoded) sourceImages.delete(url);
    throw error;
  });
  // Retain decoded originals for product switching, with a bounded cache.
  if (sourceImages.size >= 12) sourceImages.delete(sourceImages.keys().next().value);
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
  if (!config.backsidePrint) return;
  const surface = model.querySelector(".css-blanket-face--bottom");
  let missingArtwork;
  const logo = logoUrl ? await loadSource(logoUrl).catch(error => {
    missingArtwork = error;
    return null;
  }) : null;
  const width = 4096;
  const height = Math.round(width * config.depth / config.width);
  // Printed markings stay vector artwork; only a textured backing or solid
  // factory stripe needs a full raster canvas.
  const canvas = config.backsideTexture
    ? textureCanvas(width, height) : textureCanvas(1, 1);
  const context = canvas.getContext("2d");
  context.fillStyle = surface.style.backgroundColor || config.layers.at(-1).color;
  context.fillRect(0, 0, width, height);
  if (config.backsideTexture && config.backingMap) {
    const fabric = await loadSource(new URL(config.backingMap, new URL("../", import.meta.url)).href).catch(error => {
      console.warn("Unable to load optional backing texture:", error);
      return null;
    });
    if (fabric) context.drawImage(fabric, 0, 0, width, height);
  }
  if (config.backsideStyle === "web-strip") {
    const ns = "http://www.w3.org/2000/svg";
    const artwork = document.createElementNS(ns, "svg");
    artwork.setAttribute("viewBox", `0 0 ${width} ${height}`);
    artwork.setAttribute("aria-label", config.backsidePrint);
    artwork.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
    artwork.classList.add("css-blanket-web-markings");
    const add = (tag, attributes) => {
      const node = document.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      artwork.append(node);
      return node;
    };
    const stripHeight = height * .032;
    const bandHeight = height * .033;
    const stripTop = height * .5 - (stripHeight + bandHeight) / 2;
    const bandTop = stripTop + stripHeight;
    const printCenter = bandTop + bandHeight / 2;
    add("rect", { x: 0, y: stripTop, width, height: stripHeight, fill: "#292d32" });
    add("rect", { x: 0, y: bandTop + bandHeight, width,
      height: height * (config.backsideLowerBoundaryFraction ?? .001), fill: "#292d32" });
    const fontSize = bandHeight * .57;
    context.font = `600 ${fontSize}px "Arial Narrow", Arial, sans-serif`;
    context.textBaseline = "middle";
    context.fillStyle = "#292d32";
    const logoWidth = logo ? fontSize * 4 : 0;
    const logoHeight = logo ? logoWidth * logo.naturalHeight / logo.naturalWidth : 0;
    const gap = fontSize * .6;
    const text = " | " + config.backsidePrint;
    const step = logoWidth + gap + context.measureText(text).width + gap * 2;
    for (let x = gap; x < width; x += step) {
      if (logo) add("image", {
        href: logoUrl, x, y: printCenter - logoHeight / 2,
        width: logoWidth, height: logoHeight
      });
      add("text", {
        x: x + logoWidth + gap, y: printCenter,
        fill: "#292d32", "font-family": '"Arial Narrow", Arial, sans-serif',
        "font-size": fontSize, "font-weight": 600, "dominant-baseline": "central",
        "xml:space": "preserve"
      }).textContent = text;
    }
    surface.style.backgroundImage = "none";
    surface.replaceChildren(artwork);
    sizeUndersideMarkings(model);
    if (missingArtwork) throw missingArtwork;
    return;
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
  const artwork = undersideMarkings(width, height,
    config.backsideStyle === "factory-red" ? "#6b2925" : "#1e5337",
    config.backsideDotDensity || 1);
  const ns = "http://www.w3.org/2000/svg";
  if (logo) {
    const mark = document.createElementNS(ns, "image");
    for (const [name, value] of Object.entries({
      href: logoUrl, x: start, y: (height - logoHeight) / 2,
      width: logoWidth, height: logoHeight
    })) mark.setAttribute(name, value);
    artwork.append(mark);
  }
  const lettering = document.createElementNS(ns, "text");
  for (const [name, value] of Object.entries({
    x: start + logoWidth + gap, y: height / 2,
    fill: "#505451", "font-family": logo ? '"Arial Narrow", Arial, sans-serif' : "Arial, sans-serif",
    "font-size": fontSize, "font-weight": 400,
    "letter-spacing": fontSize * .035, "dominant-baseline": "central"
  })) lettering.setAttribute(name, value);
  lettering.textContent = config.backsidePrint;
  artwork.append(lettering);
  surface.style.backgroundImage = config.backsideTexture
    ? await encodeTexture(canvas, urls) : "none";
  surface.replaceChildren(artwork);
  sizeUndersideMarkings(model);
  surface.classList.remove("css-blanket-face--printed-bottom");
  if (missingArtwork) throw missingArtwork;
}

async function encodeTexture(canvas, urls) {
  // These maps are never added to the DOM. Use the offscreen encoder so
  // on-screen animation does not compete with DOM canvas idle encoding.
  const blob = await withBlanketTimeout(canvas.convertToBlob
    ? canvas.convertToBlob()
    : new Promise(resolve => canvas.toBlob(resolve)), "Blanket texture encoding timed out.");
  if (!blob) throw new Error("Could not encode blanket texture.");
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await withBlanketTimeout(image.decode(), "Blanket texture decoding timed out.");
    urls.push(url);
    return `url("${url}")`;
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export function releaseCssBlanket(frame) {
  frame._layerGeometryObserver?.disconnect();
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

async function applyTextureAtlas(model, atlas, url, config, applyTexture) {
  const image = await loadSource(url);
  const { width, height, top, walls, bottomColor } = atlas;
  function paint(surface, [x, y, w, h]) {
    surface.style.backgroundImage = `url("${url}")`;
    surface.style.backgroundSize = `${100 * width / w}% ${100 * height / h}%`;
    surface.style.backgroundPosition = `${100 * x / (width - w)}% ${100 * y / (height - h)}%`;
    surface.style.backgroundRepeat = "no-repeat";
  }

  const topFace = model.querySelector(".css-blanket-face--top");
  if (config.surfaceColor) topFace.style.backgroundColor = config.surfaceColor;
  else paint(topFace, top);
  model.querySelector(".css-blanket-face--bottom").style.backgroundColor = config.backsideColor ?? bottomColor;
  for (const [index, slab] of Array.from(model.children).entries()) {
    const [front, side] = walls[index];
    if (atlas.continuousWalls) {
      paintContinuousWall(slab, image, front, config, index, applyTexture);
      continue;
    }
    for (const face of slab.querySelectorAll(".css-blanket-face--front, .css-blanket-face--back")) paint(face, front);
    for (const face of slab.querySelectorAll(".css-blanket-face--left, .css-blanket-face--right")) paint(makeEdgeStrip(face), side);
  }
}

function paintContinuousWall(slab, image, sample, config, index, applyTexture, preserveScale = false) {
  const long = preserveScale ? 4000 : 2000;
  const short = Math.round(long * config.depth / config.width);
  const height = Math.max(1, Math.round(long * config.layers[index].thickness / config.width));
  const perimeter = 2 * (long + short);
  // A mirrored sample repeats at a single scale across the entire perimeter.
  const repeats = preserveScale
    ? Math.max(1, Math.round(perimeter / (2 * height * sample[2] / sample[3])))
    : 8;
  const tile = textureCanvas(Math.round(perimeter / repeats), height);
  const brush = tile.getContext("2d");
  const half = tile.width / 2;
  brush.drawImage(image, ...sample, 0, 0, half, height);
  brush.translate(tile.width, 0);
  brush.scale(-1, 1);
  brush.drawImage(image, ...sample, 0, 0, half, height);
  const ring = textureCanvas(perimeter, height);
  const context = ring.getContext("2d");
  context.fillStyle = context.createPattern(tile, "repeat-x");
  context.scale(perimeter / (tile.width * repeats), 1);
  context.fillRect(0, 0, tile.width * repeats, height);
  // Walk clockwise. These transforms account for each wall's local axes
  // and keep row zero facing the blue top, including on the rear wall.
  const walls = [
    ["front", long, [1, 0, 0, 1, 0, 0]],
    ["right", short, [0, -1, 1, 0, 0, short]],
    ["back", long, [-1, 0, 0, -1, long, height]],
    ["left", short, [0, 1, -1, 0, height, 0]]
  ];
  let offset = 0;
  for (const [direction, length, orientation] of walls) {
    const vertical = direction === "left" || direction === "right";
    const surface = textureCanvas(vertical ? height : length, vertical ? length : height);
    const painter = surface.getContext("2d");
    painter.setTransform(...orientation);
    painter.drawImage(ring, offset, 0, length, height, 0, 0, length, height);
    applyTexture(slab.querySelector(`.css-blanket-face--${direction}`), surface);
    offset += length;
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

// Dedicated EZ Peel materials. The reference defines their appearance, not
// measured pore sizes; keep the detail fine and deterministic on every edge.
function ezPeelMaterial(layer) {
  const canvas = textureCanvas(2048, 64);
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.fillStyle = layer.color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let seed = 5197;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const material = layer.material;
  // Visible cross-section structure, rather than uniform colour/noise bands.
  // Seal the fabric with cream resin while retaining the bundled fibres.
  if (material === 'fabric' || material === 'sponge') {
    const fabric = material === 'fabric';
    for (let row=0; row<3; row++) for (let x=-12; x<1036; x+=14) {
      const cx=x+(row%2)*7+(random()-.5)*4;
      const cy=row*12+3+(random()-.5)*4;
      ctx.beginPath();
      ctx.ellipse(cx,cy,4+random()*3,2+random()*2,(random()-.5)*.7,0,Math.PI*2);
      ctx.fillStyle=fabric?'#b6a36b99':'#d1c6a775';
      ctx.fill();
      ctx.strokeStyle=fabric?'#f7f0d8bb':'#fffdf5cc';
      ctx.lineWidth=1.1;
      ctx.stroke();
      for(let strand=0;strand<5;strand++) {
        ctx.beginPath();ctx.moveTo(cx-4,cy-2+strand);
        ctx.quadraticCurveTo(cx,cy-3+strand,cx+4,cy-1+strand);
        ctx.strokeStyle=fabric?'#7d704638':'#aaa18a40';ctx.lineWidth=.4;ctx.stroke();
      }
    }
  }
  if (material === 'rubber') {
    for(let i=0;i<1600;i++) {
      const x=random()*1024,y=random()*32,r=.4+random()*1.4;
      ctx.beginPath();ctx.ellipse(x,y,r,r*.7,0,0,Math.PI*2);
      ctx.fillStyle='#07070988';ctx.fill();
      ctx.strokeStyle='#85818435';ctx.lineWidth=.4;ctx.stroke();
    }
  }
  const count = material === 'rubber' ? 5500 : material === 'sponge' ? 1800 : 2500;
  for (let i=0; i<count; i++) {
    const x=random()*1024, y=random()*32;
    ctx.fillStyle = material === 'sponge' ? (random()<.5?'#aca38b45':'#ffffff90')
      : material === 'fabric' ? (random()<.5?'#82734e55':'#fff8df88')
      : random()<.5?'#00000038':'#ffffff15';
    ctx.beginPath();
    ctx.ellipse(x,y,material==='sponge'?.5+random()*1.8:.3+random()*.6,
      material==='fabric'?.2:.3+random()*.7,0,0,Math.PI*2);
    ctx.fill();
  }
  if (material === 'fabric' || material === 'grey') {
    ctx.lineWidth=.45;
    ctx.strokeStyle=material==='fabric'?'#76674530':'#b6b6b650';
    for(let x=0;x<1024;x+=4){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+2,32);ctx.stroke();}
    for(let y=0;y<32;y+=4){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(1024,y);ctx.stroke();}
  }
  return canvas;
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
  if (config.layerMaterials === 'ez-peel-six' || config.layerMaterials === 'kleber') {
    for (const [index, slab] of Array.from(model.children).entries()) {
      const layer = config.layers[index];
      if (index === 0) {
        for (const wall of slab.querySelectorAll('.css-blanket-face:not(.css-blanket-face--top)')) wall.style.backgroundColor = layer.color;
      } else {
        const material = ezPeelMaterial(layer);
        paintContinuousWall(slab, material, [0,0,material.width,material.height], config,index,applyTexture,true);
      }
    }
    model.querySelector('.css-blanket-face--bottom').style.backgroundColor = config.backsideColor;
    return;
  }
  if (config.continuousSampleWalls) {
    for (const [index, slab] of Array.from(model.children).entries()) {
      const [start, end] = source.edges.slice(index, index + 2);
      // Sample inside one material only; repeat at the same physical scale
      // around the perimeter instead of stretching a whole cross-section.
      const inset = (end - start) * .15;
      const strip = sampleFace(image, offset(left, start + inset),
        offset(near, start + inset), offset(left, end - inset), 1024,
        Math.max(2, Math.ceil(end - start - inset * 2)));
      if (index === 0) {
        for (const wall of slab.querySelectorAll('.css-blanket-face:not(.css-blanket-face--top)')) {
          wall.style.backgroundColor = config.layers[0].color;
        }
      } else paintContinuousWall(slab, strip, [0, 0, strip.width, strip.height], config, index, applyTexture, true);
    }
    model.querySelector('.css-blanket-face--bottom').style.backgroundColor = config.backsideColor;
    return;
  }
  for (const [index, slab] of Array.from(model.children).entries()) {
    const [start, end] = source.edges.slice(index, index + 2);
    const textures = new Map();
    const isBacking = index === model.children.length - 1;
    const backingTint = isBacking ? backingColor(image, left, near, start, end) : null;
    for (const face of slab.querySelectorAll(".css-blanket-face:not(.css-blanket-face--top)")) {
      const fromRight = face.matches(".css-blanket-face--right, .css-blanket-face--left");
      const bottom = face.matches(".css-blanket-face--bottom");
      if (bottom) {
        face.style.backgroundColor = config.backsideColor ?? backingTint;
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

function alignSolidLayers(frame, config) {
  const model = frame.querySelector('.css-blanket-model');
  const unit = frame.clientWidth / config.width;
  if (!unit) return;
  const width = frame.clientWidth, depth = frame.clientHeight;
  const scale = blanketPaintScale(Number(model.dataset.zoom));
  const total = config.layers.reduce((sum, layer) => sum + layer.thickness, 0);
  let bottom = -total / 2;
  // Build from the bottom upward: adjacent intervals share the same boundary.
  for (let i = config.layers.length - 1; i >= 0; i--) {
    const slab = model.children[i];
    const thickness = config.layers[i].thickness;
    const height = thickness * unit;
    slab.style.transform = `translateZ(${(bottom + thickness / 2) * unit}px)`;
    slab.dataset.interval = JSON.stringify([bottom, bottom + thickness]);
    bottom += thickness;
    const walls = {
      front: [0, depth, 0, width], back: [width, 0, 180, width],
      left: [0, 0, 90, depth], right: [width, depth, -90, depth]
    };
    for (const [face, [x,y,rotation,length]] of Object.entries(walls)) {
      const wall = slab.querySelector(`.css-blanket-face--${face}`);
      Object.assign(wall.style, {left:'0',top:'0',width:`${length * scale}px`,height:`${height * scale}px`,transformOrigin:'0 0',
        transform:`translate3d(${x}px,${y}px,${height/2}px) rotateZ(${rotation}deg) rotateX(-90deg) scale(${1/scale})`});
    }
    for (const face of ['top','bottom']) {
      const surface = slab.querySelector(`.css-blanket-face--${face}`);
      if (surface) surface.style.transform = `translateZ(${(face==='top'?1:-1)*height/2}px)${face==='bottom'?' rotateX(180deg)':''}`;
    }
  }
}

export function createCssBlanket(config, productName, imageUrl, { logoUrl, backsideLogoUrl, backingUrl, coreUrl, atlasUrl } = {}) {
  if (config.presentation === 'polyester-plate') return createPolyesterPlate(config, productName, logoUrl);
  // Start required artwork together, before side-map processing begins.
  for (const url of [logoUrl, backsideLogoUrl].filter(Boolean)) {
    void loadSource(url).catch(() => {});
  }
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
  if (config.alignedWalls) model.classList.add("css-blanket-joined-walls");
  model.dataset.zoom = "1";
  model.style.setProperty("--blanket-paint-scale", String(blanketPaintScale(1)));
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
      const bottomColor = config.backsideColor ?? config.textureAtlas?.bottomColor;
      if (face === "bottom" && bottomColor) surface.style.backgroundColor = bottomColor;
      if (face === "bottom" && config.backsidePrint && !backsideLogoUrl) {
        const print = document.createElement("span");
        print.className = "css-blanket-backside-print";
        print.textContent = config.backsidePrint;
        surface.append(print);
      }
      if (face === "top" && productName && !config.hideTopLabel) {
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
  const urls = [];
  if (config.solidLayerGeometry) {
    frame._alignSolidLayers = () => alignSolidLayers(frame, config);
    frame._layerGeometryObserver = new ResizeObserver(frame._alignSolidLayers);
    frame._layerGeometryObserver.observe(frame);
  }
  textureUrls.set(frame, urls);
  async function loadTextures() {
    model.classList.add("css-blanket-textured");
    const encodings = new Map();
    const pending = [];
    let missingTexture = false;
    function applyTexture(surface, canvas) {
      if (!encodings.has(canvas)) encodings.set(canvas, encodeTexture(canvas, urls));
      pending.push(encodings.get(canvas).then(texture => {
        surface.style.backgroundImage = texture;
      }).catch(error => {
        missingTexture = true;
        console.warn("Unable to decode blanket texture:", imageUrl, error);
      }));
    }
    if (atlasUrl) {
      try {
        await applyTextureAtlas(model, config.textureAtlas, atlasUrl, config, applyTexture);
        await Promise.all(pending);
        if (!missingTexture) return true;
        missingTexture = false;
      } catch (error) {
        console.warn("Unable to load precomputed blanket textures:", atlasUrl, error);
      }
    }

    if (config.sideArtwork) {
      const side = await loadSource(imageUrl);
      for (const [index, layer] of layers.entries()) {
        const sample = config.sideArtwork.samples[index];
        const slab = model.children[index];
        if (!sample) {
          for (const wall of slab.querySelectorAll(".css-blanket-face:not(.css-blanket-face--top,.css-blanket-face--bottom)")) {
            wall.style.backgroundColor = layer.color;
          }
          continue;
        }
        paintContinuousWall(slab, side, sample, config, index, applyTexture, true);
      }
      await Promise.all(pending);
      return !missingTexture;
    }
    let textured = true;
    await textureBlanket(model, imageUrl, config.source, backingUrl, config, coreUrl, applyTexture).catch(error => {
      textured = false;
      console.warn("Unable to sample blanket artwork:", imageUrl, error);
    });
    await Promise.all(pending);
    return textured && !missingTexture;
  }

  const hasSurfaceArt = Boolean(config.source || config.sideArtwork || atlasUrl);
  const hasUndersideArt = Boolean(config.backsidePrint);
  const prepared = { frame, pending: hasSurfaceArt || hasUndersideArt, ready: null };
  if (prepared.pending) {
    const surfaces = hasSurfaceArt ? loadTextures() : Promise.resolve(true);
    const underside = hasUndersideArt ? printUnderside(model, config, backsideLogoUrl, urls) : null;
    prepared.ready = Promise.allSettled([surfaces, underside]).then(([surfaceResult, undersideResult]) => {
      if (surfaceResult.status === "rejected") throw surfaceResult.reason;
      if (undersideResult.status === "rejected") throw undersideResult.reason;
      const textured = surfaceResult.value;
      if (!textured) throw new Error("Product texture processing failed.");
      if (hasSurfaceArt && !config.fineSideMaterials) {
        for (const [slab, layer] of previewLayers) {
          if (!layer.color) slab.style.removeProperty("--layer-color");
          if (!layer.edgeColor && !layer.color) slab.style.removeProperty("--layer-edge");
        }
      }
      if (config.peelableMylar) attachMylar(frame, config);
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
  model.style.setProperty("--blanket-paint-scale", String(blanketPaintScale(zoom)));
  frame._alignSolidLayers?.();
  sizeUndersideMarkings(model);
}

function blanketPaintScale(zoom) {
  // Budget for the frame's 470 CSS px maximum and the compositor's DPR.
  const maxScale = Math.max(1, 4096 / (470 * Math.max(1, window.devicePixelRatio || 1)));
  return Math.min(maxScale, Math.max(2, Math.ceil(zoom * 2)));
}

function sizeUndersideMarkings(model) {
  const artwork = model.querySelector(".css-blanket-web-markings, .css-blanket-underside-markings");
  if (!artwork) return;
  // The browser flattens the artwork into its parent face before applying
  // the 3D camera. Enlarge that paint surface, then scale it back in 3D.
  const scale = blanketPaintScale(Number(model.dataset.zoom || 1));
  if (artwork.dataset.paintScale === String(scale)) return;
  artwork.dataset.paintScale = String(scale);
  const face = artwork.parentElement;
  face.style.width = `${scale * 100}%`;
  face.style.height = `${scale * 100}%`;
  face.style.transformOrigin = "0 0";
  // Move the rotated plane down by its original height, keeping all four
  // corners registered with the unchanged side faces.
  face.style.transform = `translateY(${100 / scale}%) translateZ(calc(var(--layer-depth) / -2)) rotateX(180deg) scale(${1 / scale})`;
}
