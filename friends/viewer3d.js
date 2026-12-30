// 3D 檢視：借用麵包坊的模型和卡通材質（bakery/models、bakery/js/friends3d.js），那邊換新模型這裡就跟著新。
import * as THREE from 'three';
import { GLTFLoader } from '../bakery/vendor/GLTFLoader.js';
import { Friend3D, setSkinnedOutlineResolution, MODEL_VER } from '../bakery/js/friends3d.js?v=20261230';

export async function createViewer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, .1, 50);
  scene.add(new THREE.HemisphereLight('#ffffff', '#d8c8ae', 1.6));
  const sun = new THREE.DirectionalLight('#fff3df', 2.0); sun.position.set(-4, 9, 7); scene.add(sun);
  // 腳下一圈淡影子，才不會像浮在空中
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(44,31,25,.42)'); grad.addColorStop(1, 'rgba(44,31,25,0)'); g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2; shade.position.y = .005; scene.add(shade);

  const cache = new Map();
  let friend = null, raf = 0, last = 0, yaw = -.45, spin = 0, drag = null, w = 0, h = 0;

  function fit() {
    if (canvas.clientWidth === w && canvas.clientHeight === h) return;
    w = canvas.clientWidth; h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    setSkinnedOutlineResolution(w, h, dpr);
    camera.aspect = w / h;
    // 身高 1.6：佔畫面高度約六成；很窄的螢幕改用寬度算
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const d = Math.max(2.7 / 2 / t, 2.1 / 2 / (t * camera.aspect));
    camera.position.set(0, 1.25, d); camera.lookAt(0, .66, 0); camera.updateProjectionMatrix();
  }
  function tick(ms) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(.05, (ms - last) / 1000 || 0); last = ms;
    fit();
    if (!drag) { yaw += spin * dt; spin *= Math.exp(-3 * dt); }
    friend.root.rotation.y = yaw;
    friend.update(dt);
    renderer.render(scene, camera);
  }
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, at: e.timeStamp, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    yaw += dx * .011; drag.moved += Math.abs(dx);
    spin = dx * .011 / Math.max(.008, (e.timeStamp - drag.at) / 1000);
    drag.x = e.clientX; drag.at = e.timeStamp;
  });
  const end = (e) => {
    if (drag && e.type === 'pointerup' && drag.moved < 6 && friend && !friend.busy) friend.play('Jump', .08, true);
    drag = null;
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

  return {
    async load(url) {
      if (!cache.has(url)) {
        const p = new GLTFLoader().loadAsync(url + '?v=' + MODEL_VER).then((gltf) => new Friend3D(gltf, { height: 1.6 }));
        cache.set(url, p); p.catch(() => cache.delete(url)); // 失敗的不留，下次按可以重試
      }
      const next = await cache.get(url);
      if (friend) scene.remove(friend.root);
      friend = next; scene.add(friend.root); yaw = -.45; spin = 0;
    },
    start() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(tick); friend.play('Wave', .1, true); },
    stop() { cancelAnimationFrame(raf); raf = 0; },
  };
}
