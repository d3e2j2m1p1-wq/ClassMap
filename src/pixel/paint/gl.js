// ═══════════════════════════════════════════════
//  ClassMap Pixel · Paint mode — drawing on the graphics chip (WebGL2).
//
//  Tiles live in "pages": big textures (2048 × 2048) cut into 64 × 64 slots, so a whole layer
//  draws in one call per page. The CPU copy of every tile (doc.js) stays the truth: it is what is
//  saved and undone, and a slot can always be filled again from it (after a lost context, say).
//
//  The picture as a whole lives in the "projection": one texture the size of the picture, with
//  mipmaps, holding every layer already combined. Only the parts that changed are combined again
//  (in chunks of up to 1024 × 1024), so panning, zooming and rotating cost one textured quad.
//  Normal layers blend with the chip's own blending; other blend modes and groups are combined
//  in a shader with the W3C formulas Pixel uses (core/compose.js), so the screen and exports agree.
//
//  A stroke paints into its own tiles first (the "stroke buffer", coverage only, keeping the
//  highest coverage so a stroke never darkens where it crosses itself), and is shown on top of
//  its layer until the pen lifts; then it is merged into the layer once.
//
//  Rows: every texture keeps the picture's top row as row 0. Only the screen pass flips.
// ═══════════════════════════════════════════════
import { TILE, keyXY, isGroup } from './doc.js';

const PAGE = 2048, SLOTS = (PAGE / TILE) ** 2, PER_ROW = PAGE / TILE, CHUNK = 1024;
// brush tip pictures: 128 × 128 each, in one 1024 × 1024 texture (64 tips)
export const TIP = 128, TIP_ATLAS = 1024, TIPS_PER_ROW = TIP_ATLAS / TIP;

export const BLEND_IDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light',
  'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity', 'addition', 'subtract', 'divide'];

// Tiles of a layer, placed at their spot in the picture
const VS_TILE = `#version 300 es
in vec2 aCorner;
in vec4 aInst;                 // picture x, y of the tile; page x, y of its slot
uniform mat3 uView;            // picture px → clip
out vec2 vAtlas; out vec2 vSlot;
void main() {
  vec3 c = uView * vec3(aInst.xy + aCorner * ${TILE}.0, 1.0);
  gl_Position = vec4(c.xy, 0.0, 1.0);
  vAtlas = aInst.zw + aCorner * ${TILE}.0;
  vSlot = aInst.zw;
}`;
const FS_TILE = `#version 300 es
precision highp float;
in vec2 vAtlas; in vec2 vSlot;
uniform sampler2D uPage; uniform float uOpacity; uniform vec4 uTint;
out vec4 o;
void main() {
  vec2 p = clamp(vAtlas, vSlot + 0.5, vSlot + ${TILE}.0 - 0.5);
  vec4 c = texture(uPage, p / ${PAGE}.0);
  if (uTint.a > 0.0) { float k = min(c.r, c.a); c = vec4(uTint.rgb * k, k); }   // a stroke buffer: coverage → colour
  o = c * uOpacity;
}`;

const VS_FULL = `#version 300 es
in vec2 aCorner; out vec2 vUV;
void main() { vUV = aCorner; gl_Position = vec4(aCorner * 2.0 - 1.0, 0.0, 1.0); }`;

// W3C compositing (premultiplied in, premultiplied out), shared by layers and brushes
const BLEND_LIB = `
uniform int uMode;
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 clipColor(vec3 c) {
  float l = lum(c), n = min(min(c.r, c.g), c.b), x = max(max(c.r, c.g), c.b);
  if (n < 0.0) c = l + (c - l) * l / max(l - n, 1e-6);
  if (x > 1.0) c = l + (c - l) * (1.0 - l) / max(x - l, 1e-6);
  return c;
}
vec3 setLum(vec3 c, float l) { return clipColor(c + (l - lum(c))); }
float sat(vec3 c) { return max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b); }
vec3 setSat(vec3 c, float s) {
  float mx = max(max(c.r, c.g), c.b), mn = min(min(c.r, c.g), c.b);
  return mx > mn ? (c - mn) * s / (mx - mn) : vec3(0.0);
}
float softLight(float b, float s) {
  if (s <= 0.5) return b - (1.0 - 2.0 * s) * b * (1.0 - b);
  float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b);
  return b + (2.0 * s - 1.0) * (d - b);
}
float hardLight(float b, float s) { return s <= 0.5 ? b * 2.0 * s : b + (2.0 * s - 1.0) - b * (2.0 * s - 1.0); }
float dodge(float b, float s) { return b == 0.0 ? 0.0 : (s >= 1.0 ? 1.0 : min(1.0, b / (1.0 - s))); }
float burn(float b, float s) { return b >= 1.0 ? 1.0 : (s <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - b) / s)); }
float divide(float b, float s) { return s <= 0.0 ? (b > 0.0 ? 1.0 : 0.0) : min(1.0, b / s); }
vec3 blendFn(vec3 b, vec3 s) {
  if (uMode == 1) return b * s;
  if (uMode == 2) return b + s - b * s;
  if (uMode == 3) return vec3(hardLight(s.r, b.r), hardLight(s.g, b.g), hardLight(s.b, b.b));
  if (uMode == 4) return min(b, s);
  if (uMode == 5) return max(b, s);
  if (uMode == 6) return vec3(dodge(b.r, s.r), dodge(b.g, s.g), dodge(b.b, s.b));
  if (uMode == 7) return vec3(burn(b.r, s.r), burn(b.g, s.g), burn(b.b, s.b));
  if (uMode == 8) return vec3(hardLight(b.r, s.r), hardLight(b.g, s.g), hardLight(b.b, s.b));
  if (uMode == 9) return vec3(softLight(b.r, s.r), softLight(b.g, s.g), softLight(b.b, s.b));
  if (uMode == 10) return abs(b - s);
  if (uMode == 11) return b + s - 2.0 * b * s;
  if (uMode == 12) return setLum(setSat(s, sat(b)), lum(b));
  if (uMode == 13) return setLum(setSat(b, sat(s)), lum(b));
  if (uMode == 14) return setLum(s, lum(b));
  if (uMode == 15) return setLum(b, lum(s));
  if (uMode == 16) return min(vec3(1.0), b + s);
  if (uMode == 17) return max(vec3(0.0), b - s);
  if (uMode == 18) return vec3(divide(b.r, s.r), divide(b.g, s.g), divide(b.b, s.b));
  return s;
}
vec4 mixW3C(vec4 B, vec4 S) {
  float ab = B.a, as = S.a;
  vec3 cb = ab > 0.0 ? B.rgb / ab : vec3(0.0), cs = as > 0.0 ? S.rgb / as : vec3(0.0);
  vec3 c = (1.0 - ab) * as * cs + as * ab * blendFn(cb, cs) + (1.0 - as) * ab * cb;
  return vec4(c, as + ab * (1.0 - as));
}`;
const FS_BLEND = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uBack; uniform sampler2D uSrc; uniform float uOpacity;
out vec4 o;
${BLEND_LIB}
void main() { o = mixW3C(texture(uBack, vUV), texture(uSrc, vUV) * uOpacity); }`;

// A brush dab. Into a stroke buffer (wash): r = highest opacity × mask, a = flow built up; the
// coverage is the smaller of the two, so flow builds towards the opacity and never past it.
// Straight onto a layer (build-up): opacity × flow × mask in the brush colour, or erasing.
const VS_DAB = `#version 300 es
in vec2 aCorner;
in vec4 aDab;                  // centre x, y in tile pixels; radius; opacity
in vec4 aDab2;                 // angle (rad); ratio; flow; hardness
in float aTip;                 // -1 round, -2 square, 0… a tip picture
uniform vec2 uSlot;
out vec2 vP; flat out vec4 vDab; flat out vec4 vDab2; flat out float vTip;
void main() {
  float r = aDab.z * (aTip < -1.5 ? 1.42 : 1.0) + 1.5;
  vec2 p = aDab.xy + (aCorner * 2.0 - 1.0) * r;
  vP = p; vDab = aDab; vDab2 = aDab2; vTip = aTip;
  gl_Position = vec4((uSlot + p) / ${PAGE}.0 * 2.0 - 1.0, 0.0, 1.0);
}`;
const FS_DAB = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vDab; flat in vec4 vDab2; flat in float vTip;
uniform int uWhere; uniform vec3 uColor; uniform sampler2D uTips;
out vec4 o;
float mask() {
  float R = max(vDab.z, 0.5);
  vec2 d = vP - vDab.xy;
  float c = cos(vDab2.x), s = sin(vDab2.x);
  vec2 l = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
  l.y /= max(vDab2.y, 0.02);
  float a;
  if (vTip >= 0.0) {
    vec2 uv = l / (2.0 * R) + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
    vec2 slot = vec2(mod(vTip, ${TIPS_PER_ROW}.0), floor(vTip / ${TIPS_PER_ROW}.0)) * ${TIP}.0;
    a = texture(uTips, (slot + 0.5 + uv * (${TIP}.0 - 1.0)) / ${TIP_ATLAS}.0).r;
  } else {
    float dist = vTip < -1.5 ? max(abs(l.x), abs(l.y)) : length(l);
    float edge = max(R * (1.0 - vDab2.w), 1.0);
    a = clamp((R - dist) / edge, 0.0, 1.0);
    a = a * a * (3.0 - 2.0 * a);
  }
  if (R < 1.0) a *= R;
  return a;
}
void main() {
  float m = mask(), cap = vDab.w, flow = vDab2.z;
  if (uWhere == 0) o = vec4(vec3(cap * m), flow * m);
  else { float a = cap * flow * m; o = uWhere == 1 ? vec4(uColor * a, a) : vec4(a); }
}`;

// A stroke tile merged into its layer tile (slot to slot)
const VS_MERGE = `#version 300 es
in vec2 aCorner; in vec4 aInst;   // layer slot x, y; stroke slot x, y
out vec2 vSrc;
void main() {
  vSrc = aInst.zw + aCorner * ${TILE}.0;
  gl_Position = vec4((aInst.xy + aCorner * ${TILE}.0) / ${PAGE}.0 * 2.0 - 1.0, 0.0, 1.0);
}`;
const FS_MERGE = `#version 300 es
precision highp float;
in vec2 vSrc; uniform sampler2D uStroke; uniform vec3 uColor; uniform float uOpacity;
out vec4 o;
void main() { vec4 t = texture(uStroke, vSrc / ${PAGE}.0); float a = min(t.r, t.a) * uOpacity; o = vec4(uColor * a, a); }`;
// …or with the brush's own blend mode, into a 64 × 64 scratch tile
const VS_MERGEB = `#version 300 es
in vec2 aCorner; out vec2 vL; out vec2 vS;
uniform vec2 uLayer; uniform vec2 uStrokeAt;
void main() { vL = (uLayer + aCorner * ${TILE}.0) / ${PAGE}.0; vS = (uStrokeAt + aCorner * ${TILE}.0) / ${PAGE}.0; gl_Position = vec4(aCorner * 2.0 - 1.0, 0.0, 1.0); }`;
const FS_MERGEB = `#version 300 es
precision highp float;
in vec2 vL; in vec2 vS;
uniform sampler2D uLayerTex; uniform sampler2D uStroke; uniform vec3 uColor; uniform float uOpacity;
out vec4 o;
${BLEND_LIB}
void main() { vec4 t = texture(uStroke, vS); float a = min(t.r, t.a) * uOpacity; o = mixW3C(texture(uLayerTex, vL), vec4(uColor * a, a)); }`;

// The screen: outside the picture, the checkerboard under a transparent picture, the picture
const FS_SHOW = `#version 300 es
precision highp float;
uniform sampler2D uProj; uniform vec2 uSize; uniform mat3 uInv; uniform vec2 uDoc;
uniform vec4 uBg; uniform vec4 uChkA; uniform vec4 uChkB; uniform bool uChecker;
out vec4 o;
void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec2 d = (uInv * vec3(px, 1.0)).xy;
  vec4 p = texture(uProj, d / uDoc);
  vec4 col = uBg;
  if (d.x >= 0.0 && d.y >= 0.0 && d.x < uDoc.x && d.y < uDoc.y) {
    col = vec4(1.0);
    if (uChecker) { vec2 c = floor(px / 12.0); col = mod(c.x + c.y, 2.0) < 1.0 ? uChkA : uChkB; }
    col = vec4(p.rgb + col.rgb * (1.0 - p.a), 1.0);
  }
  o = col;
}`;
const VS_SHOW = `#version 300 es
in vec2 aCorner; void main() { gl_Position = vec4(aCorner * 2.0 - 1.0, 0.0, 1.0); }`;

const FS_COPY = `#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uImg; out vec4 o;
void main() { o = texture(uImg, vUV); }`;

const FS_FILL = `#version 300 es
precision highp float;
uniform vec4 uColor; out vec4 o;
void main() { o = uColor; }`;
const VS_RECT = `#version 300 es
in vec2 aCorner; uniform mat3 uView; uniform vec4 uRect;
void main() { vec3 c = uView * vec3(uRect.xy + aCorner * uRect.zw, 1.0); gl_Position = vec4(c.xy, 0.0, 1.0); }`;

function compile(gl, vs, fs) {
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aCorner'); gl.bindAttribLocation(p, 1, 'aInst'); gl.bindAttribLocation(p, 1, 'aDab');
  gl.bindAttribLocation(p, 2, 'aDab2'); gl.bindAttribLocation(p, 3, 'aTip');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}

let probed = null;
// What this device's graphics chip can do (false = no WebGL2, so Paint can't run here)
export function gpuInfo() {
  if (probed !== null) return probed;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    probed = gl ? { maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) } : false;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { probed = false; }
  return probed;
}

// Picture px → clip, for drawing into a w × h target that starts at picture (x, y)
const offView = (x, y, w, h) => new Float32Array([2 / w, 0, 0, 0, 2 / h, 0, -2 * x / w - 1, -2 * y / h - 1, 1]);

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.lost = false;
    this.reset();
    this.init();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false; this.reset(); this.init();
      if (this.doc) this.setDoc(this.doc);
      this.onRestore?.();
    });
  }
  reset() {
    this.tipData ||= new Map();   // kept through a lost context, uploaded again by init()
    this.pages = [];             // { tex, fbo, used: Set<slot>, pool }
    this.slots = new Map();      // tile array → { page, slot }
    this.cache = new WeakMap();  // tiles Map → { gen, epoch, list: [[page, Float32Array]] }
    this.epoch = 0;              // bumps whenever slots are dropped, so cached lists are rebuilt
    this.targets = new Map();
    this.dirtyBox = null;
    this.proj = null;
  }

  init() {
    const gl = this.gl;
    this.prog = {
      tile: compile(gl, VS_TILE, FS_TILE), blend: compile(gl, VS_FULL, FS_BLEND), dab: compile(gl, VS_DAB, FS_DAB),
      merge: compile(gl, VS_MERGE, FS_MERGE), show: compile(gl, VS_SHOW, FS_SHOW), copy: compile(gl, VS_FULL, FS_COPY),
      mergeb: compile(gl, VS_MERGEB, FS_MERGEB),
      rect: compile(gl, VS_RECT, FS_FILL),
    };
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.inst = gl.createBuffer();
    // one vertex array for instanced quads, one for plain quads
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    // dabs: 9 numbers each (see VS_DAB)
    this.dabBuf = gl.createBuffer();
    this.vaoDab = gl.createVertexArray();
    gl.bindVertexArray(this.vaoDab);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dabBuf);
    for (const [loc, n, off] of [[1, 4, 0], [2, 4, 16], [3, 1, 32]]) {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 36, off); gl.vertexAttribDivisor(loc, 1);
    }
    this.vaoQuad = gl.createVertexArray();
    gl.bindVertexArray(this.vaoQuad);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    const sampler = (min, mag) => {
      const s = gl.createSampler();
      gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, min); gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, mag);
      gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return s;
    };
    this.nearest = sampler(gl.NEAREST, gl.NEAREST);
    this.linear = sampler(gl.LINEAR, gl.LINEAR);
    this.mip = sampler(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    this.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.tipsTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tipsTex);
    gl.texStorage2D(gl.TEXTURE_2D, Math.log2(TIP) + 1, gl.RGBA8, TIP_ATLAS, TIP_ATLAS);
    for (const [i, px] of this.tipData) this.uploadTip(i, px);
    this.genTipMips();
  }
  // A tip picture (TIP × TIP RGBA, the mask in red) into its place in the atlas
  setTip(i, px) { this.tipData.set(i, px); this.uploadTip(i, px); this.genTipMips(); }
  uploadTip(i, px) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tipsTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (i % TIPS_PER_ROW) * TIP, Math.floor(i / TIPS_PER_ROW) * TIP, TIP, TIP, gl.RGBA, gl.UNSIGNED_BYTE, px);
  }
  genTipMips() { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tipsTex); gl.generateMipmap(gl.TEXTURE_2D); }
  quadDraw() { const gl = this.gl; gl.bindVertexArray(this.vaoQuad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null); }

  // ── the picture ──
  setDoc(doc) {
    const gl = this.gl;
    this.doc = doc;
    if (this.proj) { gl.deleteTexture(this.proj.tex); gl.deleteFramebuffer(this.proj.fbo); }
    if (Math.max(doc.width, doc.height) > this.maxTexture) throw new Error(`This device's graphics can't show pictures wider or taller than ${this.maxTexture} pixels.`);
    const levels = Math.floor(Math.log2(Math.max(doc.width, doc.height))) + 1;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, doc.width, doc.height);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.proj = { tex, fbo, mipsDirty: true };
    this.dirtyAll();
  }
  dirty(x, y, w, h) {
    const d = this.doc; if (!d) return;
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(d.width, Math.ceil(x + w)), y1 = Math.min(d.height, Math.ceil(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    const b = this.dirtyBox;
    this.dirtyBox = b ? [Math.min(b[0], x0), Math.min(b[1], y0), Math.max(b[2], x1), Math.max(b[3], y1)] : [x0, y0, x1, y1];
  }
  dirtyAll() { if (this.doc) this.dirtyBox = [0, 0, this.doc.width, this.doc.height]; }
  // Combine the changed part of the picture again
  flush() {
    const b = this.dirtyBox; if (!b || this.lost || !this.proj) return;
    this.dirtyBox = null;
    const gl = this.gl;
    for (let y = b[1]; y < b[3]; y += CHUNK) for (let x = b[0]; x < b[2]; x += CHUNK) {
      const w = Math.min(CHUNK, b[2] - x), h = Math.min(CHUNK, b[3] - y);
      const t = this.compose(x, y, w, h);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.proj.tex);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x, y, 0, 0, w, h);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      this.release(t);
    }
    this.proj.mipsDirty = true;
  }

  // ── tile slots ──
  newPage(pool) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, PAGE, PAGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const page = { tex, fbo, used: new Set(), pool, next: 0 };
    this.pages.push(page);
    return page;
  }
  slotXY(slot) { return [(slot % PER_ROW) * TILE, Math.floor(slot / PER_ROW) * TILE]; }
  // Put a tile on the chip (uploading its pixels); stroke tiles get pages of their own
  place(tile, pool = 'layer') {
    let at = this.slots.get(tile);
    if (at) return at;
    const page = this.pages.find(p => p.pool === pool && p.used.size < SLOTS) || this.newPage(pool);
    let slot = page.next; while (page.used.has(slot)) slot = (slot + 1) % SLOTS;
    page.used.add(slot); page.next = (slot + 1) % SLOTS;
    at = { page, slot };
    this.slots.set(tile, at);
    this.upload(tile);
    return at;
  }
  upload(tile) {
    const at = this.slots.get(tile); if (!at) return this.place(tile);
    const gl = this.gl, [x, y] = this.slotXY(at.slot);
    gl.bindTexture(gl.TEXTURE_2D, at.page.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, TILE, TILE, gl.RGBA, gl.UNSIGNED_BYTE, tile);
    return at;
  }
  forget(tile) {
    const at = this.slots.get(tile); if (!at) return;
    at.page.used.delete(at.slot);
    this.slots.delete(tile);
    this.epoch++;
  }
  // Drop the slots of tiles the picture no longer has (they come back by themselves if needed)
  gc(keep) {
    for (const [tile, at] of this.slots) if (at.page.pool === 'layer' && !keep.has(tile)) { at.page.used.delete(at.slot); this.slots.delete(tile); }
    this.epoch++;
  }
  // A tile's CPU copy was replaced by another array (undo): keep its slot, refresh the pixels
  swap(oldTile, newTile) {
    const at = this.slots.get(oldTile);
    if (!at) { this.place(newTile); return; }
    this.slots.delete(oldTile); this.slots.set(newTile, at);
    this.upload(newTile);
  }
  gpuBytes() { return this.pages.length * PAGE * PAGE * 4 + (this.doc ? Math.round(this.doc.width * this.doc.height * 16 / 3) : 0); }

  // ── strokes ──
  // dabs: Float32Array, 9 numbers each (see VS_DAB), in the tile's own pixels.
  // where: 'wash' into a stroke tile; 'paint' or 'erase' straight onto a layer tile (build-up).
  dabs(tile, dabs, n, { where = 'wash', color = [0, 0, 0] } = {}) {
    const gl = this.gl, at = this.place(tile, where === 'wash' ? 'stroke' : 'layer'), [sx, sy] = this.slotXY(at.slot), P = this.prog.dab;
    gl.bindFramebuffer(gl.FRAMEBUFFER, at.page.fbo);
    gl.viewport(0, 0, PAGE, PAGE);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(sx, sy, TILE, TILE);
    gl.enable(gl.BLEND);
    if (where === 'wash') { gl.blendEquationSeparate(gl.MAX, gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    else if (where === 'erase') gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P.p);
    gl.uniform2f(P.u.uSlot, sx, sy);
    gl.uniform1i(P.u.uWhere, where === 'wash' ? 0 : where === 'paint' ? 1 : 2);
    gl.uniform3f(P.u.uColor, color[0], color[1], color[2]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tipsTex); gl.bindSampler(0, this.mip);
    gl.uniform1i(P.u.uTips, 0);
    gl.bindVertexArray(this.vaoDab);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dabBuf);
    gl.bufferData(gl.ARRAY_BUFFER, dabs.subarray(0, n * 9), gl.STREAM_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null); gl.bindSampler(0, null);
    gl.blendEquation(gl.FUNC_ADD);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // A layer tile's pixels as painted on the chip → into its CPU copy
  readBack(tile) {
    const at = this.slots.get(tile); if (!at) return tile;
    const gl = this.gl, [x, y] = this.slotXY(at.slot);
    gl.bindFramebuffer(gl.FRAMEBUFFER, at.page.fbo);
    gl.readPixels(x, y, TILE, TILE, gl.RGBA, gl.UNSIGNED_BYTE, tile);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return tile;
  }
  // Merge a stroke tile into a layer tile, then copy the result back into the layer tile's array
  merge(layerTile, strokeTile, { color, opacity, erase, blend = 'normal' }) {
    const gl = this.gl, at = this.place(layerTile), st = this.slots.get(strokeTile);
    if (!st) return layerTile;
    if (!erase && blend !== 'normal') return this.mergeBlend(layerTile, at, st, color, opacity, blend);
    const [lx, ly] = this.slotXY(at.slot), [sx, sy] = this.slotXY(st.slot), P = this.prog.merge;
    gl.bindFramebuffer(gl.FRAMEBUFFER, at.page.fbo);
    gl.viewport(0, 0, PAGE, PAGE);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(lx, ly, TILE, TILE);
    gl.enable(gl.BLEND);
    if (erase) gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.page.tex); gl.bindSampler(0, this.nearest);
    gl.uniform1i(P.u.uStroke, 0);
    gl.uniform3f(P.u.uColor, color[0], color[1], color[2]);
    gl.uniform1f(P.u.uOpacity, opacity);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([lx, ly, sx, sy]), gl.STREAM_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.bindSampler(0, null);
    gl.readPixels(lx, ly, TILE, TILE, gl.RGBA, gl.UNSIGNED_BYTE, layerTile);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return layerTile;
  }

  mergeBlend(layerTile, at, st, color, opacity, blend) {
    const gl = this.gl, t = this.target(TILE, TILE), P = this.prog.mergeb;
    const [lx, ly] = this.slotXY(at.slot), [sx, sy] = this.slotXY(st.slot);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, TILE, TILE);
    gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, at.page.tex); gl.bindSampler(0, this.nearest);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, st.page.tex); gl.bindSampler(1, this.nearest);
    gl.uniform1i(P.u.uLayerTex, 0); gl.uniform1i(P.u.uStroke, 1);
    gl.uniform2f(P.u.uLayer, lx, ly); gl.uniform2f(P.u.uStrokeAt, sx, sy);
    gl.uniform3f(P.u.uColor, color[0], color[1], color[2]);
    gl.uniform1f(P.u.uOpacity, opacity);
    gl.uniform1i(P.u.uMode, Math.max(0, BLEND_IDS.indexOf(blend)));
    this.quadDraw();
    gl.bindSampler(1, null); gl.activeTexture(gl.TEXTURE0); gl.bindSampler(0, null);
    gl.readPixels(0, 0, TILE, TILE, gl.RGBA, gl.UNSIGNED_BYTE, layerTile);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.release(t);
    this.upload(layerTile);
    return layerTile;
  }

  // ── render targets ──
  target(w, h) {
    const key = w + 'x' + h, free = this.targets.get(key) || [];
    this.targets.set(key, free);
    if (free.length) return free.pop();
    const gl = this.gl, tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h, key };
  }
  release(t) { this.targets.get(t.key).push(t); }
  pairOf(a, b) { return { a, b, flip() { [this.a, this.b] = [this.b, this.a]; } }; }
  pair(w, h) { return { a: this.target(w, h), b: this.target(w, h), flip() { [this.a, this.b] = [this.b, this.a]; } }; }
  clear(t) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  }

  // Every layer, combined, for the picture's (x, y, w, h) → a w × h target (top row first)
  compose(x, y, w, h) {
    const gl = this.gl, doc = this.doc, view = offView(x, y, w, h), root = this.pair(w, h);
    this.clear(root.a);
    if (doc.background) {
      const c = hex(doc.background), P = this.prog.rect;
      gl.useProgram(P.p);
      gl.uniformMatrix3fv(P.u.uView, false, view); gl.uniform4f(P.u.uRect, 0, 0, doc.width, doc.height);
      gl.uniform4f(P.u.uColor, c[0], c[1], c[2], 1);
      this.quadDraw();
    }
    this.drawNodes(doc.layers, root, view, w, h);
    this.release(root.b);
    return root.a;
  }
  drawNodes(nodes, into, view, w, h) {
    const s = this.stroke;
    for (const n of nodes) {
      if (!n.visible || n.opacity <= 0) continue;
      if (isGroup(n)) {
        const g = this.pair(w, h); this.clear(g.a);
        this.drawNodes(n.children, g, view, w, h);
        this.blendInto(into, g.a, n.opacity, n.blend);
        this.release(g.a); this.release(g.b);
      } else if (n.blend === 'normal' && s?.layer !== n) {
        this.drawTiles(n.tiles, into.a, view, n.opacity);
      } else {
        let t = this.target(w, h); this.clear(t);
        this.drawTiles(n.tiles, t, view, 1);
        if (s?.layer === n && s.blend && s.blend !== 'normal' && !s.erase) {
          const st = this.target(w, h); this.clear(st);
          this.drawTiles(s.tiles, st, view, s.opacity, { tint: s.color });
          const pr = this.pairOf(t, this.target(w, h));
          this.blendInto(pr, st, 1, s.blend);
          this.release(st); this.release(pr.b); t = pr.a;
        } else if (s?.layer === n) this.drawTiles(s.tiles, t, view, s.opacity, { tint: s.color, erase: s.erase });
        this.blendInto(into, t, n.opacity, n.blend);
        this.release(t);
      }
    }
  }
  // One instanced draw per page; the per-page lists are kept until the tiles change (tiles.gen)
  tileLists(tiles) {
    const gen = tiles.gen, c = this.cache.get(tiles);
    if (c && gen !== undefined && c.gen === gen && c.epoch === this.epoch) return c.list;
    const perPage = new Map();
    for (const [k, tile] of tiles) {
      if (!(tile instanceof Uint8Array)) continue;
      const [tx, ty] = keyXY(k), at = this.place(tile, tiles.pool || 'layer'), [ax, ay] = this.slotXY(at.slot);
      let l = perPage.get(at.page); if (!l) perPage.set(at.page, l = []);
      l.push(tx * TILE, ty * TILE, ax, ay);
    }
    const list = [...perPage].map(([page, l]) => [page, new Float32Array(l)]);
    if (gen !== undefined) this.cache.set(tiles, { gen, epoch: this.epoch, list });
    return list;
  }
  drawTiles(tiles, t, view, opacity, { tint, erase } = {}) {
    const gl = this.gl, P = this.prog.tile, list = this.tileLists(tiles);
    if (!list.length) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h);
    gl.useProgram(P.p);
    gl.uniformMatrix3fv(P.u.uView, false, view);
    gl.uniform1f(P.u.uOpacity, opacity);
    gl.uniform4f(P.u.uTint, tint ? tint[0] : 0, tint ? tint[1] : 0, tint ? tint[2] : 0, tint ? 1 : 0);
    gl.uniform1i(P.u.uPage, 0);
    gl.enable(gl.BLEND);
    if (erase) gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0); gl.bindSampler(0, this.nearest);
    for (const [page, arr] of list) {
      gl.bindTexture(gl.TEXTURE_2D, page.tex);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STREAM_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, arr.length / 4);
    }
    gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.bindSampler(0, null);
  }
  blendInto(into, src, opacity, mode) {
    const gl = this.gl, P = this.prog.blend, out = into.b;
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo); gl.viewport(0, 0, out.w, out.h);
    gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, into.a.tex); gl.bindSampler(0, this.nearest);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src.tex); gl.bindSampler(1, this.nearest);
    gl.uniform1i(P.u.uBack, 0); gl.uniform1i(P.u.uSrc, 1);
    gl.uniform1i(P.u.uMode, Math.max(0, BLEND_IDS.indexOf(mode)));
    gl.uniform1f(P.u.uOpacity, opacity);
    this.quadDraw();
    gl.bindSampler(1, null); gl.activeTexture(gl.TEXTURE0); gl.bindSampler(0, null);
    into.flip();
  }

  // ── the screen ──
  // cam.inverse(): screen px (top-down) → picture px, as a column-major mat3
  show(cam, { bg, checkA, checkB }) {
    if (this.lost || !this.proj) return;
    this.flush();
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height;
    const minify = cam.zoom < 1;
    if (minify && this.proj.mipsDirty) { gl.bindTexture(gl.TEXTURE_2D, this.proj.tex); gl.generateMipmap(gl.TEXTURE_2D); this.proj.mipsDirty = false; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    const P = this.prog.show; gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.proj.tex);
    gl.bindSampler(0, minify ? this.mip : cam.zoom >= 2 ? this.nearest : this.linear);
    gl.uniform1i(P.u.uProj, 0);
    gl.uniform2f(P.u.uSize, W, H);
    gl.uniformMatrix3fv(P.u.uInv, false, cam.inverse());
    gl.uniform2f(P.u.uDoc, this.doc.width, this.doc.height);
    gl.uniform4f(P.u.uBg, bg[0], bg[1], bg[2], 1);
    gl.uniform4f(P.u.uChkA, checkA[0], checkA[1], checkA[2], 1);
    gl.uniform4f(P.u.uChkB, checkB[0], checkB[1], checkB[2], 1);
    gl.uniform1i(P.u.uChecker, this.doc.background ? 0 : 1);
    this.quadDraw();
    gl.bindSampler(0, null);
  }

  // Part of the combined picture at full size, straight alpha, top row first (exports, tests).
  // With onChunk(x, y, w, h, rgba) the pieces are handed over one by one instead of joined.
  read(x, y, w, h, onChunk) {
    this.flush();
    const gl = this.gl, whole = onChunk ? null : new Uint8ClampedArray(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.proj.fbo);
    for (let cy = 0; cy < h; cy += CHUNK) for (let cx = 0; cx < w; cx += CHUNK) {
      const cw = Math.min(CHUNK, w - cx), ch = Math.min(CHUNK, h - cy), buf = new Uint8ClampedArray(cw * ch * 4);
      gl.readPixels(x + cx, y + cy, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      unpremultiply(buf);
      if (onChunk) onChunk(cx, cy, cw, ch, buf);
      else for (let r = 0; r < ch; r++) whole.set(buf.subarray(r * cw * 4, (r + 1) * cw * 4), ((cy + r) * w + cx) * 4);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return whole;
  }
  // The whole picture shrunk to w × h (thumbnails, the overview), smoothed with the mipmaps
  small(w, h) {
    this.flush();
    const gl = this.gl;
    if (this.proj.mipsDirty) { gl.bindTexture(gl.TEXTURE_2D, this.proj.tex); gl.generateMipmap(gl.TEXTURE_2D); this.proj.mipsDirty = false; }
    const t = this.target(w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, w, h);
    const P = this.prog.copy; gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.proj.tex); gl.bindSampler(0, this.mip);
    gl.uniform1i(P.u.uImg, 0);
    this.quadDraw();
    gl.bindSampler(0, null);
    const buf = new Uint8ClampedArray(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.release(t);
    return new ImageData(unpremultiply(buf), w, h);
  }
  destroy() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}

function unpremultiply(b) {
  for (let i = 0; i < b.length; i += 4) {
    const a = b[i + 3];
    if (a && a < 255) { const k = 255 / a; b[i] = b[i] * k; b[i + 1] = b[i + 1] * k; b[i + 2] = b[i + 2] * k; }
  }
  return b;
}

export function hex(h) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(h || '');
  return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [1, 1, 1];
}
