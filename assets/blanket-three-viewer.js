import * as THREE from "three";
import { GLTFLoader } from "./vendor/three/examples/jsm/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
const models = new Map();

export function loadBlanket(url) {
  if (!models.has(url)) {
    models.set(url, loader.loadAsync(url).then(({ scene }) => {
      const bounds = new THREE.Box3().setFromObject(scene);
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      if (!(sphere.radius > 0)) throw new Error("The blanket model has no visible geometry.");
      const model = new THREE.Group();
      model.scale.setScalar(1 / sphere.radius);
      scene.position.sub(sphere.center);
      model.add(scene);
      return model;
    }).catch(error => {
      models.delete(url);
      throw error;
    }));
  }
  return models.get(url);
}

export function createBlanketViewer(stage) {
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
  function draw() {
    camera.position.setFromSphericalCoords(orbit.radius / zoom, orbit.phi, orbit.theta);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  }
  function resize() {
    if (!model) return;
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
    if (!frame) frame = requestAnimationFrame(animate);
  });
  new ResizeObserver(resize).observe(stage);

  return {
    show(nextModel) {
      model = nextModel;
      scene.add(model);
      canvas.hidden = false;
      readRotation();
      orbit.theta = target.theta;
      orbit.phi = target.phi;
      resize();
    },
    setZoom(nextZoom) {
      zoom = nextZoom;
      resize();
    },
    hide() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (model) scene.remove(model);
      model = null;
      canvas.hidden = true;
      renderer.clear();
    }
  };
}
