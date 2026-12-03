// Isometric orthographic camera: pan by dragging, zoom in fixed steps, turn in 90 degree steps.
// The camera is snapped to the low-res pixel grid, so the city does not shimmer while panning.
import * as THREE from 'three';
import { CONFIG } from './config.js';


export function createCamera(canvas) {
  const C = CONFIG.camera;
  const DIST = C.distance;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, DIST * 2.2);
  const pitch = THREE.MathUtils.degToRad(C.pitch);
  const target = new THREE.Vector3();
  let yaw = C.yaw, yawShown = C.yaw, zoomIndex = 0, low = { w: 320, h: 240 };
  let bounds = null, onChange = () => {};

  const ppm = () => C.zooms[zoomIndex];
  function frame() {
    const k = 1 / ppm();
    camera.left = (-low.w / 2) * k; camera.right = (low.w / 2) * k;
    camera.top = (low.h / 2) * k; camera.bottom = (-low.h / 2) * k;
    camera.updateProjectionMatrix();
  }
  function place() {
    const y = THREE.MathUtils.degToRad(yawShown);
    const dir = new THREE.Vector3(Math.sin(y) * Math.cos(pitch), Math.sin(pitch), Math.cos(y) * Math.cos(pitch));
    camera.position.copy(target).addScaledVector(dir, DIST);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    // snap: move the camera along its own right and up axes to whole picture pixels
    const px = 1 / ppm();
    const R = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), U = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const r = camera.position.dot(R), u = camera.position.dot(U);
    camera.position.addScaledVector(R, Math.round(r / px) * px - r).addScaledVector(U, Math.round(u / px) * px - u);
    camera.updateMatrixWorld();
  }
  function clampTarget() {
    if (!bounds) return;
    target.x = Math.min(bounds.x1, Math.max(bounds.x0, target.x));
    target.z = Math.min(bounds.z1, Math.max(bounds.z0, target.z));
  }

  // ---- input ----
  const pointers = new Map();
  let pinchStart = 0;
  function panBy(dxCss, dyCss) {
    const rect = canvas.getBoundingClientRect();
    const k = (low.w / rect.width) / ppm();                   // metres per CSS pixel
    const y = THREE.MathUtils.degToRad(yawShown);
    const right = new THREE.Vector3(Math.cos(y), 0, -Math.sin(y)), up = new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y));
    target.addScaledVector(right, -dxCss * k).addScaledVector(up, (dyCss * k) / Math.sin(pitch));
    clampTarget();
  }
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchStart = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (pointers.size === 1) panBy(e.clientX - p.x, e.clientY - p.y);
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > pinchStart * C.pinchStep) { zoom(1); pinchStart = d; } else if (d < pinchStart / C.pinchStep) { zoom(-1); pinchStart = d; }
    }
  });
  const lift = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinchStart = 0; };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'q') turn(-1); else if (k === 'e') turn(1);
    else if (k === '+' || k === '=') zoom(1); else if (k === '-') zoom(-1);
  });

  function zoom(step) {
    const next = Math.max(0, Math.min(C.zooms.length - 1, zoomIndex + step));
    if (next !== zoomIndex) { zoomIndex = next; frame(); onChange(); }
  }
  function turn(dir) { yaw += 90 * dir; }

  return {
    camera,
    zoom, turn,
    setLowRes(w, h) { low = { w, h }; frame(); },
    // Look at the middle of the map, from the closest zoom that still shows all of it.
    setBounds(b) {
      bounds = b;
      target.set((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);
      const across = (b.w + b.d) * Math.SQRT1_2;               // the map's width on screen, seen corner-on
      const tall = across * Math.sin(pitch);
      zoomIndex = 0;
      for (let i = C.zooms.length - 1; i >= 0; i--) if (across * C.zooms[i] <= low.w && tall * C.zooms[i] <= low.h) { zoomIndex = i; break; }
      frame(); onChange();
    },
    onZoom(f) { onChange = f; },
    get pixelsPerMetre() { return ppm(); },
    // jump to a point of the map (metres) and a zoom step
    lookAt(x, z, y = 0) { target.set(x, y, z); clampTarget(); },   // y: the ground there, so the point is in the middle
    zoomTo(i) { zoomIndex = Math.max(0, Math.min(C.zooms.length - 1, i)); frame(); onChange(); },
    update(dt) {
      const k = Math.min(1, dt / CONFIG.camera.turnTime * 4);
      yawShown += (yaw - yawShown) * (Math.abs(yaw - yawShown) < 0.05 ? 1 : k);
      place();
    }
  };
}
