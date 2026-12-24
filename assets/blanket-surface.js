const decodedImages = new Map();

function loadImage(url) {
  if (!decodedImages.has(url)) {
    const image = new Image();
    image.src = url;
    decodedImages.set(url, image.decode().then(() => image).catch(error => {
      decodedImages.delete(url);
      throw error;
    }));
  }
  return decodedImages.get(url);
}

function solveHomography(source, destination) {
  const rows = source.flatMap(([x, y], index) => {
    const [u, v] = destination[index];
    return [
      [x, y, 1, 0, 0, 0, -u * x, -u * y, u],
      [0, 0, 0, x, y, 1, -v * x, -v * y, v]
    ];
  });
  for (let column = 0; column < 8; column++) {
    let pivot = column;
    for (let row = column + 1; row < 8; row++) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }
    if (Math.abs(rows[pivot][column]) < 1e-10) throw new Error("Invalid product image mapping.");
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    rows[column] = rows[column].map(value => value / divisor);
    for (let row = 0; row < 8; row++) {
      if (row === column) continue;
      const factor = rows[row][column];
      rows[row] = rows[row].map((value, index) => value - factor * rows[column][index]);
    }
  }
  return rows.map(row => row[8]);
}

function project([a, b, c, d, e, f, g, h], x, y) {
  const divisor = g * x + h * y + 1;
  return [(a * x + c * y + e) / divisor, (b * x + d * y + f) / divisor];
}

function affineTriangle(context, image, source, destination) {
  const [s0, s1, s2] = source;
  const [d0, d1, d2] = destination;
  const denominator = s0[0] * (s1[1] - s2[1]) + s1[0] * (s2[1] - s0[1]) + s2[0] * (s0[1] - s1[1]);
  if (Math.abs(denominator) < 1e-8) return;
  const a = (d0[0] * (s1[1] - s2[1]) + d1[0] * (s2[1] - s0[1]) + d2[0] * (s0[1] - s1[1])) / denominator;
  const c = (d0[0] * (s2[0] - s1[0]) + d1[0] * (s0[0] - s2[0]) + d2[0] * (s1[0] - s0[0])) / denominator;
  const e = (d0[0] * (s1[0] * s2[1] - s2[0] * s1[1]) + d1[0] * (s2[0] * s0[1] - s0[0] * s2[1]) + d2[0] * (s0[0] * s1[1] - s1[0] * s0[1])) / denominator;
  const b = (d0[1] * (s1[1] - s2[1]) + d1[1] * (s2[1] - s0[1]) + d2[1] * (s0[1] - s1[1])) / denominator;
  const d = (d0[1] * (s2[0] - s1[0]) + d1[1] * (s0[0] - s2[0]) + d2[1] * (s1[0] - s0[0])) / denominator;
  const f = (d0[1] * (s1[0] * s2[1] - s2[0] * s1[1]) + d1[1] * (s2[0] * s0[1] - s0[0] * s2[1]) + d2[1] * (s0[0] * s1[1] - s1[0] * s0[1])) / denominator;

  context.save();
  context.beginPath();
  context.moveTo(...d0);
  context.lineTo(...d1);
  context.lineTo(...d2);
  context.closePath();
  context.clip();
  context.setTransform(a, b, c, d, e, f);
  context.drawImage(image, 0, 0);
  context.restore();
}

function warpProductPhoto(image, product, width, height) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas texture rendering is unavailable.");
  context.fillStyle = "#1266a9";
  context.fillRect(0, 0, canvas.width, canvas.height);

  const mapping = product.imageMapping;
  const hasMapping = mapping?.source === product.image && mapping.corners?.length === 4;
  const source = hasMapping
    ? mapping.corners.map(([x, y]) => [x * image.naturalWidth, y * image.naturalHeight])
    : [[0, 0], [image.naturalWidth, 0], [image.naturalWidth, image.naturalHeight], [0, image.naturalHeight]];
  const target = [[0, 0], [canvas.width, 0], [canvas.width, canvas.height], [0, canvas.height]];

  if (!hasMapping) {
    const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const imageWidth = image.naturalWidth * scale;
    const imageHeight = image.naturalHeight * scale;
    context.drawImage(image, (canvas.width - imageWidth) / 2, (canvas.height - imageHeight) / 2, imageWidth, imageHeight);
  } else {
    // Invert the source-photo-to-face homography, then paint a fine triangle mesh
    // into the face-sized canvas. The result becomes the face's real CSS texture.
    const inverse = solveHomography(target, source);
    const divisions = 18;
    const grid = Array.from({ length: divisions + 1 }, (_, row) =>
      Array.from({ length: divisions + 1 }, (_, column) =>
        project(inverse, canvas.width * column / divisions, canvas.height * row / divisions)));
    for (let row = 0; row < divisions; row++) {
      for (let column = 0; column < divisions; column++) {
        const x0 = canvas.width * column / divisions;
        const x1 = canvas.width * (column + 1) / divisions;
        const y0 = canvas.height * row / divisions;
        const y1 = canvas.height * (row + 1) / divisions;
        const s00 = grid[row][column], s10 = grid[row][column + 1];
        const s11 = grid[row + 1][column + 1], s01 = grid[row + 1][column];
        affineTriangle(context, image, [s00, s10, s11], [[x0, y0], [x1, y0], [x1, y1]]);
        affineTriangle(context, image, [s00, s11, s01], [[x0, y0], [x1, y1], [x0, y1]]);
      }
    }
  }

  // Print the identity into the same image texture so products that share the
  // temporary photograph still produce a visibly distinct selected blanket.
  context.save();
  context.fillStyle = "rgba(8, 35, 57, 0.2)";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "rgba(255,255,255,0.95)";
  context.shadowColor = "rgba(0,0,0,0.32)";
  context.shadowBlur = 3 * ratio;
  context.font = `700 ${Math.round(10 * ratio)}px Arial, sans-serif`;
  context.textAlign = "left";
  context.textBaseline = "top";
  context.fillText("M-TECH", canvas.width * 0.075, canvas.height * 0.09);
  context.textAlign = "right";
  context.fillText((product.thickness || "").toUpperCase(), canvas.width * 0.925, canvas.height * 0.09);
  context.textAlign = "left";
  const name = (product.name || "PRINTING BLANKET").toUpperCase();
  let fontSize = Math.round(canvas.width * 0.042);
  context.font = `800 ${fontSize}px Arial, sans-serif`;
  while (context.measureText(name).width > canvas.width * 0.82 && fontSize > 8 * ratio) {
    fontSize -= 1;
    context.font = `800 ${fontSize}px Arial, sans-serif`;
  }
  context.textBaseline = "alphabetic";
  context.fillText(name, canvas.width * 0.075, canvas.height * 0.89);
  context.restore();
  return canvas;
}

export function createBlanketSurface(rig, getSelectedProduct, root) {
  const face = rig.querySelector(".sheet-top");
  let requestId = 0;
  let paintRevision = 0;
  let objectUrl = null;
  let resizeObserver = null;

  function clear() {
    requestId++;
    paintRevision++;
    face.style.backgroundImage = "";
    face.dataset.productId = "";
    face.dataset.imagePath = "";
    delete rig.dataset.surfaceImage;
    delete rig.dataset.surfaceTexture;
    delete rig.dataset.surfaceStatus;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    resizeObserver?.disconnect();
    resizeObserver = null;
  }

  return {
    clear,
    async render() {
      clear();
      const request = requestId;
      const product = getSelectedProduct();
      if (!product?.image) return;
      rig.dataset.surfaceStatus = "loading";
      const imageUrl = new URL(product.image, root).href;
      try {
        const image = await loadImage(imageUrl);
        if (request !== requestId || getSelectedProduct() !== product) return;
        const paint = () => {
          if (request !== requestId || getSelectedProduct() !== product) return;
          const revision = ++paintRevision;
          const canvas = warpProductPhoto(image, product, face.clientWidth, face.clientHeight);
          canvas.toBlob(blob => {
            if (!blob || request !== requestId || revision !== paintRevision || getSelectedProduct() !== product) return;
            const nextUrl = URL.createObjectURL(blob);
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            objectUrl = nextUrl;
            face.style.backgroundImage = `url("${nextUrl}")`;
            face.dataset.productId = product.id;
            face.dataset.imagePath = product.image;
            rig.dataset.surfaceImage = imageUrl;
            rig.dataset.surfaceTexture = nextUrl;
            rig.dataset.surfaceStatus = "ready";
          }, "image/webp", 0.92);
        };
        paint();
        resizeObserver = new ResizeObserver(paint);
        resizeObserver.observe(face);
      } catch (error) {
        if (request !== requestId || getSelectedProduct() !== product) return;
        clear();
        rig.dataset.surfaceStatus = "error";
        console.error("Unable to paint selected product texture on the blanket face.", imageUrl, error);
      }
    }
  };
}
