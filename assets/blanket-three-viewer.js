import * as THREE from "three";
import { GLTFLoader } from "./vendor/three/examples/jsm/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
const models = new Map();

function disposeModel(model) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  model.traverse(object => {
    if (!object.isMesh) return;
    geometries.add(object.geometry);
    for (const material of [].concat(object.material)) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value?.isTexture) textures.add(value);
    }
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
}

export function loadBlanket(url) {
  const cached = models.get(url);
  if (cached) {
    models.delete(url);
    models.set(url, cached);
    return cached.promise;
  }
  const entry = {};
  entry.promise = loader.loadAsync(url).then(({ scene }) => {
    const bounds = new THREE.Box3().setFromObject(scene);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    if (!(sphere.radius > 0)) {
      disposeModel(scene);
      throw new Error("The blanket model has no visible geometry.");
    }
    const model = new THREE.Group();
    model.scale.setScalar(1 / sphere.radius);
    scene.position.sub(sphere.center);
    model.add(scene);
    entry.model = model;
    for (const [key, candidate] of models) {
      if (models.size <= 3) break;
      if (key === url || !candidate.model || candidate.model.parent) continue;
      models.delete(key);
      disposeModel(candidate.model);
    }
    return model;
  }).catch(error => {
    models.delete(url);
    throw error;
  });
  models.set(url, entry);
  return entry.promise;
}

export function createBlanketViewer(stage, onAvailabilityChange) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.className = "blanket-model-canvas";
  canvas.setAttribute("aria-hidden", "true");
  canvas.hidden = true;
  stage.append(canvas);

  const scene = new THREE.Scene();
  const orbit = new THREE.Spherical();
  const target = new THREE.Spherical();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  // Neutral lighting keeps the source materials free of warm or cool casts.
  scene.add(new THREE.HemisphereLight(0xffffff, 0xaaaaaa, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-3, 6, 4);
  scene.add(key);

  let model;
  let zoom = 1;
  let frame = 0;
  let visible = false;
  let contextLost = false;
  const canDraw = () => model && visible && !document.hidden && !contextLost;
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function draw() {
    camera.position.setFromSphericalCoords(orbit.radius / zoom, orbit.phi, orbit.theta);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  }
  function resize() {
    if (!canDraw()) return;
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    camera.aspect = width / height;
    const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
    const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
    orbit.radius = 1.12 / Math.sin(Math.min(vertical, horizontal));
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  }
  function readRotation() {
    target.theta = THREE.MathUtils.degToRad(Number(stage.dataset.azimuth ?? -24));
    target.phi = THREE.MathUtils.degToRad(Number(stage.dataset.inclination ?? 52));
  }
  function animate() {
    frame = 0;
    if (!canDraw()) return;
    const remaining = Math.max(Math.abs(target.theta - orbit.theta), Math.abs(target.phi - orbit.phi));
    const step = remaining < 0.002 ? 1 : 0.32;
    orbit.theta = THREE.MathUtils.lerp(orbit.theta, target.theta, step);
    orbit.phi = THREE.MathUtils.lerp(orbit.phi, target.phi, step);
    draw();
    if (step < 1) frame = requestAnimationFrame(animate);
  }
  stage.addEventListener("blanketrotate", () => {
    if (!model) return;
    readRotation();
    if (canDraw() && !frame) frame = requestAnimationFrame(animate);
  });
  function sync() {
    stop();
    if (!canDraw()) return;
    readRotation();
    orbit.theta = target.theta;
    orbit.phi = target.phi;
    resize();
  }
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(stage);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", sync);
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    contextLost = true;
    stop();
    canvas.hidden = true;
    if (model) onAvailabilityChange(false);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    canvas.hidden = !model;
    if (model) onAvailabilityChange(true);
    sync();
  });

  return {
    show(nextModel) {
      model = nextModel;
      scene.add(model);
      canvas.hidden = contextLost;
      onAvailabilityChange(!contextLost);
      sync();
    },
    setZoom(nextZoom) {
      zoom = nextZoom;
      resize();
    },
    hide() {
      stop();
      if (model) scene.remove(model);
      model = null;
      canvas.hidden = true;
      if (!contextLost) renderer.clear();
    }
  };
}
