/* Mesin WebGL kecil untuk beranda 3D: lorong spiral poster Info Kampus + debu emas.
   Tanpa pustaka (tidak menambah dependensi): matriks 4x4, dua shader, dan uji sentuh poster. */

const m4 = {
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c += 1) {
      for (let r = 0; r < 4; r += 1) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  },
  persp(fovy, aspect, n, f) {
    const t = 1 / Math.tan(fovy / 2); const o = new Float32Array(16);
    o[0] = t / aspect; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = (2 * f * n) / (n - f);
    return o;
  },
  T(x, y, z) { const o = m4.id(); o[12] = x; o[13] = y; o[14] = z; return o; },
  S(x, y, z) { const o = m4.id(); o[0] = x; o[5] = y; o[10] = z; return o; },
  RX(a) { const o = m4.id(); const c = Math.cos(a); const s = Math.sin(a); o[5] = c; o[6] = s; o[9] = -s; o[10] = c; return o; },
  RY(a) { const o = m4.id(); const c = Math.cos(a); const s = Math.sin(a); o[0] = c; o[2] = -s; o[8] = s; o[10] = c; return o; },
  RZ(a) { const o = m4.id(); const c = Math.cos(a); const s = Math.sin(a); o[0] = c; o[1] = s; o[4] = -s; o[5] = c; return o; },
};
const chain = (...ms) => ms.reduce((a, b) => m4.mul(a, b));
const xf = (m, x, y, z) => [
  m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15],
];

const QUAD_VS = `
attribute vec2 aPos; uniform mat4 uMVP; uniform mat4 uMV; varying vec2 vUv; varying float vDepth;
void main(){ vUv = vec2(aPos.x + .5, .5 - aPos.y); vDepth = -(uMV * vec4(aPos, 0., 1.)).z; gl_Position = uMVP * vec4(aPos, 0., 1.); }`;
const QUAD_FS = `
precision mediump float;
uniform sampler2D uTex; uniform vec3 uFog; uniform vec2 uFogRange; uniform float uHover; uniform float uReady; uniform float uAspect; uniform vec2 uRes; uniform float uMob;
varying vec2 vUv; varying float vDepth;
void main(){
  vec3 c = mix(vec3(.09, .16, .26), texture2D(uTex, vUv).rgb, uReady);
  float bx = .014 * (1. + uHover * 1.4); float by = bx * uAspect;
  float edge = clamp(step(vUv.x, bx) + step(1. - bx, vUv.x) + step(vUv.y, by) + step(1. - by, vUv.y), 0., 1.);
  c *= .78 + .3 * uHover;
  /* Redupkan poster yang lewat di belakang teks tengah supaya judul tetap terbaca. */
  vec2 q = gl_FragCoord.xy / uRes - .5; q.x *= mix(uRes.x / uRes.y, 1.15, uMob);
  float k = mix(.22, 1., smoothstep(mix(.2, .3, uMob), mix(.5, .62, uMob), length(q * vec2(1., 1.2))));
  c *= max(k, uHover);
  c = mix(c, vec3(.79, .635, .30), edge * (.28 + .72 * uHover));
  float f = smoothstep(uFogRange.x, uFogRange.y, vDepth);
  float a = smoothstep(.35, 1.7, vDepth);
  gl_FragColor = vec4(mix(c, uFog, f), a);
}`;
const PT_VS = `
attribute vec3 aP; attribute float aS; uniform mat4 uV; uniform mat4 uP; uniform float uPx; uniform float uT; varying float vA;
void main(){ vec3 p = aP; p.y += sin(uT * .35 + aP.x * 1.7) * .18; p.x += cos(uT * .25 + aP.z) * .1;
  vec4 mv = uV * vec4(p, 1.); gl_Position = uP * mv; float d = -mv.z;
  gl_PointSize = aS * uPx / max(d, .2); vA = (1. - smoothstep(7., 26., d)) * smoothstep(.2, 1.4, d); }`;
const PT_FS = `
precision mediump float; varying float vA;
void main(){ float a = smoothstep(.5, 0., length(gl_PointCoord - .5)); gl_FragColor = vec4(.88, .74, .44, a * vA * .85); }`;

function program(gl, vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i += 1) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
  return { p, u, a: (name) => gl.getAttribLocation(p, name) };
}

export function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch { return false; }
}

const FOG = [0.043, 0.086, 0.149];
const DZ = 1.55;

/**
 * Pasang adegan di `canvas`. items: [{ src, id? }]. Kembalikan pengendali:
 * setProgress(0..1), setPointer(nx, ny), pick(px, py) -> index|-1, setHover(index), start(), stop(), destroy().
 */
export function createScene(canvas, items, { onLost } = {}) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl');
  const quad = program(gl, QUAD_VS, QUAD_FS);
  const pts = program(gl, PT_VS, PT_FS);

  const qbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qbuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);

  const N = items.length;
  const depth = N * DZ + 6;
  const PN = Math.round(Math.min(1400, 60 * depth));
  const pdata = new Float32Array(PN * 4);
  for (let i = 0; i < PN; i += 1) {
    const r = 0.6 + Math.random() * 5.5; const a = Math.random() * Math.PI * 2;
    pdata.set([Math.cos(a) * r * 1.3, Math.sin(a) * r, 6 - Math.random() * depth, 1.5 + Math.random() * 4], i * 4);
  }
  const pbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pbuf); gl.bufferData(gl.ARRAY_BUFFER, pdata, gl.STATIC_DRAW);

  const blank = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, blank);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([23, 41, 66, 255]));

  const mobile = () => canvas.clientWidth < 700;
  const posters = items.map((it, i) => {
    const ang = i * 2.39996 + 0.7;
    const p = { ...it, i, ang, tex: blank, ready: 0, aspect: 0.8, hover: 0, z: -1.2 - i * DZ, mvp: null, d: 0 };
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      if (destroyed) return;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      p.tex = tex; p.aspect = Math.min(1.6, Math.max(0.6, img.naturalWidth / img.naturalHeight)); p.loadedAt = performance.now();
    };
    img.src = it.src;
    return p;
  });

  let destroyed = false; let raf = 0; let running = false;
  let prog = 0; let progS = 0; let mx = 0; let my = 0; let mxS = 0; let myS = 0; let hoverIdx = -1;
  let proj = m4.id(); let view = m4.id();
  const t0 = performance.now();

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)); const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
  };

  const frame = () => {
    if (!running || destroyed) return;
    raf = requestAnimationFrame(frame);
    resize();
    const t = (performance.now() - t0) / 1000;
    progS += (prog - progS) * 0.075; mxS += (mx - mxS) * 0.05; myS += (my - myS) * 0.05;
    const mob = mobile();
    const aspect = canvas.width / canvas.height;
    proj = m4.persp((mob ? 66 : 56) * Math.PI / 180, aspect, 0.1, 80);
    const travel = Math.max(4, N * DZ - 2.5);
    const camZ = 4.2 - progS * travel + Math.sin(t * 0.4) * 0.12;
    const roll = t * 0.025 + progS * 1.1;
    view = chain(m4.RX(myS * 0.05), m4.RY(-mxS * 0.07), m4.RZ(-roll), m4.T(-mxS * 0.55, myS * 0.4, -camZ));

    gl.clearColor(FOG[0], FOG[1], FOG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);

    /* Poster: urut dari yang terjauh (painter). */
    const Rx = mob ? 2.2 : 3.3; const Ry = mob ? 3.1 : 2.1;
    posters.forEach(p => {
      const x = Math.cos(p.ang) * Rx; const y = Math.sin(p.ang) * Ry;
      p.hover += ((p.i === hoverIdx ? 1 : 0) - p.hover) * 0.15;
      const h = 1.95 * (1 + p.hover * 0.08); const w = Math.min(2.7, h * p.aspect);
      const bob = Math.sin(t * 0.6 + p.i) * 0.06;
      const model = chain(m4.T(x, y + bob, p.z), m4.RY(-x * 0.13), m4.RX(y * 0.07), m4.RZ(Math.sin(p.i * 1.3) * 0.07), m4.S(w, h, 1));
      p.mv = m4.mul(view, model); p.mvp = m4.mul(proj, p.mv); p.d = -p.mv[14];
      p.ar = w / h;
    });
    const order = posters.filter(p => p.d > 0.2).sort((a, b) => b.d - a.d);

    gl.useProgram(quad.p);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, qbuf);
    const ap = quad.a('aPos'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(quad.u.uFog, FOG); gl.uniform2f(quad.u.uFogRange, 7, 24); gl.uniform1i(quad.u.uTex, 0);
    gl.uniform2f(quad.u.uRes, canvas.width, canvas.height); gl.uniform1f(quad.u.uMob, mob ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    order.forEach(p => {
      const ready = p.loadedAt ? Math.min(1, (performance.now() - p.loadedAt) / 600) : 0;
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.uniformMatrix4fv(quad.u.uMVP, false, p.mvp); gl.uniformMatrix4fv(quad.u.uMV, false, p.mv);
      gl.uniform1f(quad.u.uHover, p.hover); gl.uniform1f(quad.u.uReady, ready); gl.uniform1f(quad.u.uAspect, p.ar);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    gl.disableVertexAttribArray(ap);

    /* Debu emas (aditif). */
    gl.useProgram(pts.p);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.bindBuffer(gl.ARRAY_BUFFER, pbuf);
    const aP = pts.a('aP'); const aS = pts.a('aS');
    gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(aS); gl.vertexAttribPointer(aS, 1, gl.FLOAT, false, 16, 12);
    gl.uniformMatrix4fv(pts.u.uV, false, view); gl.uniformMatrix4fv(pts.u.uP, false, proj);
    gl.uniform1f(pts.u.uPx, canvas.height / 900); gl.uniform1f(pts.u.uT, t);
    gl.drawArrays(gl.POINTS, 0, PN);
    gl.disableVertexAttribArray(aP); gl.disableVertexAttribArray(aS);
  };

  const lost = (e) => { e.preventDefault(); running = false; cancelAnimationFrame(raf); onLost?.(); };
  canvas.addEventListener('webglcontextlost', lost);

  /* Uji sentuh: proyeksikan 4 sudut poster ke layar, cek titik di dalam segiempat; ambil yang terdekat. */
  const pick = (px, py) => {
    const W = canvas.clientWidth; const H = canvas.clientHeight;
    let best = -1; let bestD = Infinity;
    posters.forEach(p => {
      if (!p.mvp || p.d < 1.4 || p.d > 20) return;
      const pts2 = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => {
        const v = xf(p.mvp, x, y, 0); return [((v[0] / v[3]) * 0.5 + 0.5) * W, (0.5 - (v[1] / v[3]) * 0.5) * H, v[3]];
      });
      if (pts2.some(q => q[2] <= 0)) return;
      let sign = 0; let inside = true;
      for (let k = 0; k < 4; k += 1) {
        const [ax, ay] = pts2[k]; const [bx, by] = pts2[(k + 1) % 4];
        const cr = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
        const s = Math.sign(cr);
        if (s !== 0) { if (sign === 0) sign = s; else if (s !== sign) { inside = false; break; } }
      }
      if (inside && p.d < bestD) { best = p.i; bestD = p.d; }
    });
    return best;
  };

  return {
    setProgress(v) { prog = Math.max(0, Math.min(1, v)); },
    setPointer(nx, ny) { mx = nx; my = ny; },
    setHover(i) { hoverIdx = i; },
    pick,
    start() { if (!running && !destroyed) { running = true; raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
    renderOnce() { running = true; frame(); running = false; cancelAnimationFrame(raf); },
    destroy() {
      destroyed = true; running = false; cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', lost);
      posters.forEach(p => { if (p.tex !== blank) gl.deleteTexture(p.tex); });
      gl.deleteTexture(blank); gl.deleteBuffer(qbuf); gl.deleteBuffer(pbuf);
      gl.deleteProgram(quad.p); gl.deleteProgram(pts.p);
    },
  };
}
