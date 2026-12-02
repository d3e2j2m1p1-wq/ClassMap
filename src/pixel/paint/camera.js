// ═══════════════════════════════════════════════
//  ClassMap Pixel · Paint mode — the view: zoom, pan, rotation and mirroring.
//  (cx, cy) is the picture point shown at the middle of the screen. Screen units are device
//  pixels; zoom is device pixels per picture pixel. Mirroring flips the view left ↔ right,
//  never the picture.
//
//    screen = middle + zoom · R(rot) · M · (picture − c)        M = diag(±1, 1)
// ═══════════════════════════════════════════════
export const MIN_ZOOM = 0.01, MAX_ZOOM = 32;        // per CSS pixel: 1 % … 3200 %

export class Camera {
  constructor() { this.cx = 0; this.cy = 0; this.zoom = 1; this.rot = 0; this.mirror = false; this.W = 1; this.H = 1; this.dpr = 1; }

  // the 2 × 2 part, and its inverse
  lin() {
    const m = this.mirror ? -1 : 1, c = Math.cos(this.rot) * this.zoom, s = Math.sin(this.rot) * this.zoom;
    return [c * m, s * m, -s, c];                    // column-major: [a, b, c, d] → x' = a x + c y, y' = b x + d y
  }
  ilin() {
    const m = this.mirror ? -1 : 1, c = Math.cos(this.rot) / this.zoom, s = Math.sin(this.rot) / this.zoom;
    return [m * c, -s, m * s, c];
  }
  toScreen(x, y) {
    const [a, b, c, d] = this.lin(), dx = x - this.cx, dy = y - this.cy;
    return [this.W / 2 + a * dx + c * dy, this.H / 2 + b * dx + d * dy];
  }
  toDoc(sx, sy) {
    const [a, b, c, d] = this.ilin(), dx = sx - this.W / 2, dy = sy - this.H / 2;
    return [this.cx + a * dx + c * dy, this.cy + b * dx + d * dy];
  }
  // screen px → picture px, for the screen shader
  inverse() {
    const [a, b, c, d] = this.ilin(), mx = this.W / 2, my = this.H / 2;
    return new Float32Array([a, b, 0, c, d, 0, this.cx - a * mx - c * my, this.cy - b * mx - d * my, 1]);
  }

  // zoom shown to people: 100 % = one picture pixel per CSS pixel
  get percent() { return this.zoom / this.dpr * 100; }
  setZoom(z, sx = this.W / 2, sy = this.H / 2) {
    z = Math.max(MIN_ZOOM * this.dpr, Math.min(MAX_ZOOM * this.dpr, z));
    const [px, py] = this.toDoc(sx, sy);
    this.zoom = z;
    const [qx, qy] = this.toDoc(sx, sy);           // keep the point under (sx, sy) still
    this.cx += px - qx; this.cy += py - qy;
  }
  pan(dx, dy) {                                     // by screen px
    const [a, b, c, d] = this.ilin();
    this.cx -= a * dx + c * dy; this.cy -= b * dx + d * dy;
  }
  setRotation(rad, sx = this.W / 2, sy = this.H / 2) {
    const [px, py] = this.toDoc(sx, sy);
    this.rot = ((rad % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    const [qx, qy] = this.toDoc(sx, sy);
    this.cx += px - qx; this.cy += py - qy;
  }
  get degrees() { return Math.round(this.rot * 180 / Math.PI); }
  setMirror(on) { this.mirror = on; }
  // the whole picture on screen, keeping the rotation
  // inset: screen px kept clear on each side (where the panels float) { l, t, r, b }
  fit(w, h, margin = 24, inset = { l: 0, t: 0, r: 0, b: 0 }) {
    const c = Math.abs(Math.cos(this.rot)), s = Math.abs(Math.sin(this.rot));
    const bw = c * w + s * h, bh = s * w + c * h, m = margin * this.dpr;
    const aw = Math.max(this.W * 0.3, this.W - inset.l - inset.r), ah = Math.max(this.H * 0.3, this.H - inset.t - inset.b);
    const k = aw === this.W - inset.l - inset.r && ah === this.H - inset.t - inset.b;
    this.zoom = Math.max(MIN_ZOOM * this.dpr, Math.min(MAX_ZOOM * this.dpr, Math.min((aw - 2 * m) / bw, (ah - 2 * m) / bh)));
    this.cx = w / 2; this.cy = h / 2;
    if (k) this.pan((inset.l - inset.r) / 2, (inset.t - inset.b) / 2);   // centre it in the clear area
  }
  // the four corners of the screen, in picture px (for the overview's frame)
  corners() { return [[0, 0], [this.W, 0], [this.W, this.H], [0, this.H]].map(([x, y]) => this.toDoc(x, y)); }
}
