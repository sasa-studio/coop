// （颱風假：外框加了 InstancedMesh 支援）沙沙 3D 風格的共用材質：卡通三階光影＋螢幕空間固定粗細的深色外框
// 目標：看起來像貼紙插畫「立起來」——粗深色外框、平塗色塊、只有兩三階明暗，不要寫實反光。
import * as THREE from 'three';

// 外框顏色＝角色圖的線條色（深咖啡灰，不是純黑）
export const INK = new THREE.Color('#3b2f2f');

// 背光面帶一點冷紫色，不要只是變暗的灰：把內建「色帶」的灰階換成有顏色的（全部卡通材質一起生效）
// 目標圖（2026-12-18 定稿三張）的暗面都是紫灰，受光面是暖橘，冷暖對比是「有光」的感覺來源
export const SHADE_TINT = [0.80, 0.86, 1.16];
THREE.ShaderChunk.gradientmap_pars_fragment = THREE.ShaderChunk.gradientmap_pars_fragment.replace(
  'return vec3( texture2D( gradientMap, coord ).r );',
  `float band = texture2D( gradientMap, coord ).r; return band * mix( vec3( ${SHADE_TINT.map((v) => v.toFixed(2)).join(', ')} ), vec3( 1.0 ), smoothstep( 0.6, 1.0, band ) );`);

// 三階明暗：亮面、半調、暗面。暗面不壓太黑，保持貼紙的明亮感。
let gradient = null;
function gradientMap() {
  if (gradient) return gradient;
  const data = new Uint8Array([150, 150, 150, 255, 214, 214, 214, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

// 輪廓光（質感關鍵）：邊緣一圈柔和的暖白光，像任天堂公仔被環境光包住，物體從背景浮出來
export const RIM = { color: new THREE.Color('#fff4e0'), strength: { value: 0.32 } };
function addRim(m, k) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRimColor = { value: RIM.color };
    sh.uniforms.uRimK = { value: k };
    sh.uniforms.uRimStrength = RIM.strength;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uRimColor; uniform float uRimK; uniform float uRimStrength;\nvoid main() {')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float rimF = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
        float rimA = smoothstep(0.58, 0.82, rimF) * uRimK * uRimStrength;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uRimColor, rimA);`);
  };
  m.customProgramCacheKey = () => 'rim' + k;
}

const toonCache = new Map();
export function toon(color, extra = {}, rim = 0.6) {
  // 同色同設定的材質共用（只有顏色、貼圖兩種設定時）
  const keys = Object.keys(extra);
  const cacheable = keys.every((k) => k === 'map');
  const ck = cacheable ? `${color}|${rim}|${extra.map ? extra.map.uuid : ''}` : null;
  if (ck && toonCache.has(ck)) return toonCache.get(ck);
  const m = new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: gradientMap(), ...extra });
  if (rim > 0) addRim(m, rim);
  if (ck) toonCache.set(ck, m);
  return m;
}

// 外框：把背面往法線方向推出去，推的距離用「螢幕像素」算（跟 2D 線稿一致）。
// 近處粗細固定；超過 uFade.x 公尺以後跟著距離變細（最細到 uFade.y 倍），不然遠處的路人、機車只有十幾個像素高，
// 還描一樣粗的線，整個人會糊成一團黑。
const outlineUniforms = {
  uRes: { value: new THREE.Vector2(1280, 720) },
  uWidth: { value: 3.2 },
  uFade: { value: new THREE.Vector2(20, 0.2) },
  // 描邊也要吃霧：以前沒有，遠處的樓已經淡了，黑框卻還很清楚（GPT 2026-12-28 抓到）
  uFogC: { value: new THREE.Color('#ffffff') }, uFogD: { value: new THREE.Vector2(1e5, 2e5) },
};
export function setOutlineFog(fog) { outlineUniforms.uFogC.value.copy(fog.color); outlineUniforms.uFogD.value.set(fog.near, fog.far); }
export function setOutlineResolution(w, h, dpr) {
  outlineUniforms.uRes.value.set(w * dpr, h * dpr);
  outlineUniforms.uWidth.value = 3.4 * dpr;
}

const outlineCache = new Map();
export function outlineMaterial(scale = 1, color = INK) {
  const key = scale + ':' + color.getHexString();
  if (outlineCache.has(key)) return outlineCache.get(key);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...outlineUniforms, uScale: { value: scale }, uColor: { value: color } },
    side: THREE.BackSide,
    vertexShader: /* glsl */`
      uniform vec2 uRes; uniform float uWidth; uniform float uScale; uniform vec2 uFade; varying float vD;
      void main() {
        vec4 p0 = vec4(position, 1.0); vec3 n0 = normal;
        #ifdef USE_INSTANCING
          p0 = instanceMatrix * p0; n0 = mat3(instanceMatrix) * n0;
        #endif
        vec4 mv = modelViewMatrix * p0;
        vec3 n = normalize(normalMatrix * n0);
        vec4 clip = projectionMatrix * mv;
        vec2 dir = (projectionMatrix * vec4(n, 0.0)).xy;
        float len = length(dir);
        if (len > 1e-5) dir /= len;
        float far = clamp(uFade.x / max(clip.w, 0.001), uFade.y, 1.0);
        clip.xy += dir * uWidth * uScale * far * clip.w * 2.0 / uRes;
        gl_Position = clip; vD = -mv.z;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor, uFogC; uniform vec2 uFogD; varying float vD;
      void main() { gl_FragColor = vec4(mix(uColor, uFogC, smoothstep(uFogD.x, uFogD.y, vD)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  outlineCache.set(key, m);
  return m;
}

// 幫一個 mesh 加外框（同幾何、背面、推出去）
export function addOutline(mesh, scale = 1) {
  const o = new THREE.Mesh(mesh.geometry, outlineMaterial(scale));
  o.name = 'outline';
  o.castShadow = false; o.receiveShadow = false;
  o.raycast = () => {};
  mesh.add(o);
  return mesh;
}

// 方便：建一個卡通 mesh，預設有外框與陰影
export function part(geometry, color, { outline = 1, cast = true, receive = true, mat = null } = {}) {
  const m = new THREE.Mesh(geometry, mat || toon(color));
  m.castShadow = cast; m.receiveShadow = receive;
  if (outline) addOutline(m, outline);
  return m;
}

// 卡通化後的 AI 角色 GLB（tools/blender/export_game_glb.py 匯出）：本體貼圖＋眼睛
// 外框不用 Blender 的外框殼（AI 網格的細毛會從殼裡戳出黑點），改用本體（已 voxel remesh 成乾淨單層）在螢幕空間推背面
export function toonifyGLB(root, outline = 1) {
  const bodies = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const name = (o.material && o.material.name) || '';
    if (name.startsWith('ink')) { o.visible = false; return; }
    if (name.startsWith('eye')) {
      const c = o.material.color ? o.material.color.clone() : new THREE.Color('#221818');
      o.material = new THREE.MeshBasicMaterial({ color: c });
      o.castShadow = false;
    } else {
      const map = o.material.map || null;
      if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
      o.material = toon('#ffffff', { map }, 0.7);
      o.castShadow = true;
      bodies.push(o);
    }
    o.receiveShadow = false; // 角色不接收陰影（貼紙感）
  });
  if (outline) for (const b of bodies) addOutline(b, outline);
  return root;
}

// InstancedMesh 每一個的顏色只染「純白的頂點」（衣服、車殼、安全帽）；皮膚、褲子、輪胎、玻璃保持原色
// （three 內建是整個乘上去，穿紅衣服的路人連臉都變紅）
export function tintWhiteOnly(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', /* glsl */`
      #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
        vColor = vec3( 1.0 );
      #endif
      #ifdef USE_COLOR
        vColor *= color;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vColor.xyz = mix( vColor.xyz, vColor.xyz * instanceColor.xyz, step( 0.98, min( color.r, min( color.g, color.b ) ) ) );
      #endif`);
  };
  mat.customProgramCacheKey = () => 'tintWhiteOnly';
  return mat;
}

// InstancedMesh 的外框：共用同一份 instanceMatrix
export function addInstancedOutline(inst, scale = 1) {
  const o = new THREE.InstancedMesh(inst.geometry, outlineMaterial(scale), inst.count);
  o.instanceMatrix = inst.instanceMatrix; o.count = inst.count;
  o.frustumCulled = false; o.raycast = () => {}; o.castShadow = false;
  inst.add(o); inst.userData.outline = o;
  return inst;
}
