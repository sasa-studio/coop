// 沙沙頭像轉場（網頁版）。形狀與時間照 SasaHeadWipe.shader / SasaHeadTransition.cs：
// 頭從中央 Q 彈冒出 → 停一下 → 蓄力後往外擴散蓋滿 → 切畫面 → 頭型的洞往外擴散露出新畫面。
import { Ease, Spring } from './feel.js';

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uScale, uMode, uFace, uOutline;
uniform vec2 uSquash;
uniform vec3 uColor, uLine, uBg, uStripe;
float sdCircle(vec2 p, vec2 c, float r){ return length(p-c)-r; }
float sdEllipse(vec2 p, vec2 c, vec2 r){ float k=length((p-c)/r); return (k-1.0)*min(r.x,r.y); }
float sdEgg(vec2 p, vec2 c, vec2 r, float t){ vec2 q=p-c; float w=max(1.0-t*q.y,0.2); float k=length(vec2(q.x/(r.x*w),q.y/r.y)); return (k-1.0)*min(r.x,r.y); }
float smin(float a,float b,float k){ float h=clamp(0.5+0.5*(b-a)/k,0.0,1.0); return mix(b,a,h)-k*h*(1.0-h); }
float sdHead(vec2 p){
  float d=sdEgg(p,vec2(0.0,-0.207),vec2(1.152,1.072),0.232);
  d=smin(d,sdCircle(p,vec2(-0.748,0.765),0.476),0.092);
  d=smin(d,sdCircle(p,vec2( 0.748,0.765),0.476),0.092);
  return d;
}
float sdEyes(vec2 p){ return min(sdCircle(p,vec2(-0.505,-0.125),0.20), sdCircle(p,vec2(0.505,-0.125),0.20)); }
float sdNose(vec2 p){ return sdEllipse(p,vec2(0.0,-0.39),vec2(0.12,0.088)); }
float sdInnerEar(vec2 p){ return min(sdCircle(p,vec2(-0.80,0.80),0.30), sdCircle(p,vec2(0.80,0.80),0.30)); }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float s = max(uScale, 1e-5);
  p /= s * uSquash;
  float d = sdHead(p);
  float aa = max(fwidthApprox(p), 0.002);
  float inside = 1.0 - smoothstep(-aa, aa, d);
  if (uMode < 0.5) {
    float body = 1.0 - smoothstep(-aa, aa, d + uOutline);
    vec3 col = mix(uLine, uColor, body);
    // 耳內粉紅、額頭條紋、白色嘴鼻區（遠看就是沙沙）
    float ear = (1.0 - smoothstep(-aa, aa, sdInnerEar(p) + uOutline * 0.5)) * step(0.62, p.y + 0.0);
    col = mix(col, vec3(1.0, 0.80, 0.82), ear * body * uFace);
    float muzzle = (1.0 - smoothstep(-aa, aa, sdEllipse(p, vec2(0.0,-0.62), vec2(1.02,0.52)))) * body;
    col = mix(col, vec3(0.98, 0.97, 0.95), muzzle * step(p.y, -0.28) * uFace);
    float stripe = 0.0;
    for (int i = -1; i <= 1; i++) {
      float x = float(i) * 0.22;
      stripe = max(stripe, 1.0 - smoothstep(-aa, aa, sdEllipse(p, vec2(x, 0.55 - abs(float(i))*0.04), vec2(0.07, 0.24))));
    }
    col = mix(col, uStripe, stripe * body * uFace);
    float eyes = 1.0 - smoothstep(-aa, aa, sdEyes(p));
    float shine = 1.0 - smoothstep(-aa, aa, min(sdCircle(p,vec2(-0.56,-0.06),0.06), sdCircle(p,vec2(0.45,-0.06),0.06)));
    float nose = 1.0 - smoothstep(-aa, aa, sdNose(p));
    col = mix(col, uLine, eyes * uFace);
    col = mix(col, vec3(1.0), shine * uFace);
    col = mix(col, vec3(0.98, 0.70, 0.75), nose * uFace);
    // 鬍鬚：每邊三條細線，只畫在臉頰外側
    float wh = 1e3;
    for (int i = 0; i < 3; i++) {
      float fy = -0.40 - float(i) * 0.11;
      for (int sgn = 0; sgn < 2; sgn++) {
        float sx = sgn == 0 ? -1.0 : 1.0;
        vec2 a = vec2(sx * 0.62, fy + 0.02), b2 = vec2(sx * 1.38, fy + 0.10 - float(i) * 0.12);
        vec2 pa = p - a, ba = b2 - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        wh = min(wh, length(pa - ba * h) - 0.022);
      }
    }
    col = mix(col, uLine, (1.0 - smoothstep(-aa, aa, wh)) * uFace);
    float whAlpha = (1.0 - smoothstep(-aa, aa, wh)) * uFace;
    gl_FragColor = vec4(col, max(inside, whAlpha));
  } else {
    // 洞的邊緣帶一圈深色外框（固定約 6 像素粗，貼紙感）
    float ring = 6.0 / (uRes.y * max(uScale, 1e-5));
    float edge = smoothstep(-aa, aa, d - ring);
    gl_FragColor = vec4(mix(uLine, uBg, edge), 1.0 - inside);
  }
}`;

// WebGL1 沒有 fwidth（要擴充），用像素大小近似：一個螢幕像素換算到頭座標
const FRAG_FULL = FRAG.replace('float aa = max(fwidthApprox(p), 0.002);',
  'float aa = 1.5 / (uRes.y * max(uScale, 1e-5) * min(uSquash.x, uSquash.y));');

const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }';

function hex(c) { return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255); }

export class HeadTransition {
  constructor(canvas) {
    this.canvas = canvas;
    this.busy = false;
    this.wobble = new Spring(1, 300, 9);
    this.colors = { head: '#d3d5db', line: '#3a2a1e', stripe: '#a9abb3' };
    const gl = canvas.getContext('webgl', { premultipliedAlpha: false, alpha: true });
    this.gl = gl;
    if (!gl) { // 沒有 WebGL（少數瀏覽器或省電模式）：改用 2D 畫頭像圖片＋圓形揭開，至少不會沒轉場
      this.c2 = canvas.getContext('2d');
      this.img = new Image(); this.img.src = 'art/sasa_front.webp';
      return;
    }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG_FULL));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    for (const n of ['uRes', 'uScale', 'uMode', 'uFace', 'uOutline', 'uSquash', 'uColor', 'uLine', 'uBg', 'uStripe']) this.u[n] = gl.getUniformLocation(prog, n);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(this.canvas.clientWidth * dpr), h = Math.round(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  coverScale() {
    const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    const halfDiag = Math.sqrt(aspect * aspect + 1) * 0.5;
    return halfDiag / 0.7 * 1.08; // 0.7 ≤ 頭的內切半徑 0.861，保證蓋滿
  }

  draw2d(scale, mode) {
    const c = this.c2; if (!c) return;
    this.resize();
    const W = this.canvas.width, H = this.canvas.height, r = scale * H;
    c.clearRect(0, 0, W, H);
    if (mode < 0.5) {
      const y = Math.max(0.3, this.wobble.value), sz = r * 2.5;
      if (r > H * 0.45) { c.fillStyle = this.colors.head; c.globalAlpha = Math.min(1, (r - H * 0.45) / (H * 0.4)); c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
      // 圖片載入失敗時 complete 也是 true，要看 naturalWidth；沒圖就畫純色頭形，轉場不能卡住
      if (this.img.complete && this.img.naturalWidth > 0) c.drawImage(this.img, W / 2 - sz / 2 / Math.sqrt(y), H / 2 - sz / 2 * y, sz / Math.sqrt(y), sz * y);
      else {
        c.fillStyle = this.colors.line; c.beginPath(); c.ellipse(W / 2, H / 2, r * 1.15 / Math.sqrt(y) + 6, r * 1.05 * y + 6, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = this.colors.head; c.beginPath(); c.ellipse(W / 2, H / 2, r * 1.15 / Math.sqrt(y), r * 1.05 * y, 0, 0, Math.PI * 2); c.fill();
      }
    } else {
      c.fillStyle = this.colors.head; c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = 'destination-out';
      c.beginPath(); c.ellipse(W / 2, H / 2, r * 1.15, r * 1.05, 0, 0, Math.PI * 2); c.fill();
      c.globalCompositeOperation = 'source-over';
    }
  }

  draw(scale, mode, face) {
    const gl = this.gl; if (!gl) return this.draw2d(scale, mode);
    this.resize();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const y = Math.max(0.3, this.wobble.value);
    gl.uniform2f(this.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.uScale, Math.max(0, scale));
    gl.uniform1f(this.u.uMode, mode);
    gl.uniform1f(this.u.uFace, face);
    gl.uniform1f(this.u.uOutline, 0.07);
    gl.uniform2f(this.u.uSquash, 1 / Math.sqrt(y), y);
    gl.uniform3fv(this.u.uColor, hex(this.colors.head));
    gl.uniform3fv(this.u.uLine, hex(this.colors.line));
    gl.uniform3fv(this.u.uBg, hex(this.colors.head));
    gl.uniform3fv(this.u.uStripe, hex(this.colors.stripe));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  phase(duration, ease, apply) {
    return new Promise((resolve) => {
      const t0 = performance.now(); let last = t0;
      const loop = (now) => {
        this.wobble.step(Math.min(0.05, (now - last) / 1000)); last = now;
        const k = Math.min(1, (now - t0) / 1000 / duration);
        // 單一幀畫錯也要把動畫跑完，否則 go() 永遠卡在 busy
        try { apply(ease(k)); } catch (e) { console.error(e); }
        if (k < 1) requestAnimationFrame(loop); else resolve();
      };
      requestAnimationFrame(loop);
    });
  }

  // switchFn 可以是 async：等新畫面準備好才揭開
  async go(switchFn, sfx) {
    if (this.busy) return;
    this.busy = true;
    const c = this.canvas;
    try {
      c.style.display = 'block';
      const cover = this.coverScale(), pop = 0.2;
      sfx?.('pop');
      this.wobble.value = 1; this.wobble.velocity = 0; this.wobble.kick(-6);
      await this.phase(0.32, Ease.outBack, (k) => this.draw(pop * k, 0, 1));
      await this.phase(0.10, (x) => x, () => this.draw(pop, 0, 1));
      this.wobble.kick(4);
      sfx?.('whoosh');
      await this.phase(0.36, Ease.inBack, (k) => {
        const s = pop + (cover - pop) * k;
        const face = 1 - Math.min(1, Math.max(0, (s - pop * 1.5) / (pop * 4 - pop * 1.5)));
        this.draw(Math.max(0, s), 0, face);
      });
      this.draw(0, 1, 0); // 揭開模式 scale 0＝整片底色（與頭同色，切換時不會跳色）
      await switchFn();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      this.wobble.value = 1; this.wobble.velocity = 0; this.wobble.kick(-8);
      await this.phase(0.55, Ease.outCubic, (k) => this.draw(cover * k, 1, 0));
    } finally {
      // 出任何錯都要收起轉場層、放開操作
      c.style.display = 'none';
      this.busy = false;
    }
  }
}
