// A three-masted ship, built entirely from code. +x is the bow, +y up, +z starboard, metres.
import * as T from './three.vendor.min.js';
import { U, mulberry } from './sky.js';

const v = x => ({ value: x });
export const SU = { uBuild: v(1), uArt: v(0), uBreath: v(1), uNight: v(0), uArtMap: v(null), uCutCol: v(new T.Color(2.2, 1.0, .35)) };
export const layer = () => v(new T.Vector2(-1e4, 1e4));      // the stretch of the x axis where a generation of the ship is visible

/* ---------- hull form ---------- */
const L = 25;
const sheer = s => 4.4 + 1.7 * Math.pow(Math.max(0, s), 2.2) + 2.5 * Math.pow(Math.max(0, -s), 2.3);
const maxHalf = s => 5.9 * (s > .05 ? Math.pow(Math.max(0, 1 - Math.pow((s - .05) / .95, 2.5)), .66) : 1 - .33 * Math.pow((.05 - s) / 1.05, 2.5));
const keel = s => -4.3 + (s < -.62 ? 4.6 * Math.pow((-s - .62) / .38, 1.8) : 0) + (s > .8 ? 1.6 * Math.pow((s - .8) / .2, 2) : 0);
export const sst = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export function hullPoint(s, t) {
  const y = keel(s) + (sheer(s) - keel(s)) * t;
  const n = .34 + .75 * sst(.35, 1, s) + .45 * sst(-.55, -1, s);
  const w = maxHalf(s) * Math.pow(Math.sin(Math.min(t / .6, 1) * Math.PI / 2), n) * (1 - .085 * sst(.6, 1, t));
  let x = L * s;
  if (s > 0) x += -6.5 * Math.pow(1 - t, 2.4) * Math.pow(s, 4) + 2.4 * Math.pow(t, 1.5) * Math.pow(s, 6);
  else x += -2.2 * Math.max(0, t - .25) * Math.pow(-s, 7);
  return [x, y, Math.max(w, .06)];
}
const tAt = (s, below) => 1 - below / (sheer(s) - keel(s));
const sOf = [];                       // stations, denser toward the ends
for (let i = 0; i <= 96; i++) { const u = i / 96 * 2 - 1; sOf.push(Math.sin(u * Math.PI / 2) * .55 + u * .45); }

/* ---------- small geometry kit ---------- */
// Triangles that collapse to a point (sail tips) have no normal of their own; give them a safe one.
const fixNormals = g => { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > .5)) n.setXYZ(i, 0, 0, 1); };
export class Kit {
  constructor() { this.parts = {}; this.pre = ''; }
  add(name, g, m) { if (m) g.applyMatrix4(m); if (g.index === null) g = T.mergeVertices(g, 1e-5); if (!g.attributes.uv) g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); (this.parts[this.pre + name] ||= []).push(g); return g; }
  box(name, x, y, z, w, h, d, ry = 0, rz = 0) { this.add(name, new T.BoxGeometry(w, h, d), new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, rz)), new T.Vector3(1, 1, 1))); }
  rod(name, a, b, r0, r1 = r0, seg = 8) {
    const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const g = new T.CylinderGeometry(r1, r0, len, seg, 1), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .5, uv.getY(i) * len / 6);
    this.add(name, g, new T.Matrix4().compose(A.add(B).multiplyScalar(.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), new T.Vector3(1, 1, 1)));
  }
  grid(name, nu, nv, f, flip) {
    const p = [], uv = [], ix = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); p.push(q[0], q[1], q[2]); uv.push(q[3] ?? i / nu, q[4] ?? j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; flip ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); fixNormals(g);
    (this.parts[this.pre + name] ||= []).push(g); return g;
  }
  merged(name) { return T.mergeGeometries(this.parts[name], false); }
  meshes(group, make) { const out = {}; for (const n of Object.keys(this.parts)) { const key = n.split(':').pop(), m = make(key, n), mesh = new T.Mesh(this.merged(n), m); mesh.castShadow = !['lamp', 'glass', 'deck', 'deckw', 'win', 'seam'].includes(key); mesh.receiveShadow = key !== 'lamp'; mesh.name = n; group.add(mesh); out[n] = mesh; } return out; }
}
// follow the hull outline with a rectangular moulding
function moulding(kit, name, below, out, w, h, s0 = -1, s1 = 1) {
  for (const side of [1, -1]) {
    const S = sOf.filter(s => s >= s0 && s <= s1), prof = [[0, -h / 2], [out, -h / 2], [out, h / 2], [0, h / 2]].map(([a, b]) => [a - (w - out), b]);
    kit.grid(name, S.length - 1, 3, (u, vv) => { const s = S[Math.round(u * (S.length - 1))], p = hullPoint(s, tAt(s, below)), q = prof[Math.round(vv * 3)]; return [p[0], p[1] + q[1], side * (p[2] + q[0]), u * 12, vv * .2]; }, side > 0);
  }
}

/* ---------- painted textures ---------- */
export function canvas(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.flipY = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; return t; }
const shade = (hex, k) => '#' + new T.Color(hex).convertLinearToSRGB().multiplyScalar(k).convertSRGBToLinear().getHexString();
export function planks(g, w, h, base, rows, r, amt = .16, seam = 'rgba(12,7,4,.55)') {
  const ph = h / rows;
  for (let j = 0; j < rows; j++) {
    let x = -r() * w * .2;
    while (x < w) { const len = w * (.10 + r() * .12); g.fillStyle = shade(base, 1 - amt + r() * amt * 1.7); g.fillRect(x, j * ph, len, ph + 1); g.fillStyle = seam; g.fillRect(x, j * ph, 1.5, ph); x += len; }
    g.fillStyle = seam; g.fillRect(0, j * ph, w, Math.max(1, ph * .07));
  }
  g.globalAlpha = .06; for (let i = 0; i < 2600; i++) { g.fillStyle = r() > .5 ? '#fff' : '#000'; g.fillRect(r() * w, r() * h, 12 + r() * 90, 1); } g.globalAlpha = 1;
}
const WIN = []; for (let i = 0; i < 13; i++) WIN.push(.135 + i * .057);
function hullTexture() {
  const r = mulberry(3), D = 9.2;                     // v covers 9.2 m below the rail
  return canvas(4096, 1024, (g, w, h) => {
    const y = m => m / D * h;
    planks(g, w, h, '#1d2b3f', 46, r, .22);                                         // navy topsides
    g.save(); g.beginPath(); g.rect(0, y(1.55), w, y(1.5)); g.clip(); planks(g, w, h, '#c08a4a', 46, r, .18); g.restore();   // ochre band
    g.save(); g.beginPath(); g.rect(0, y(5.0), w, h); g.clip(); planks(g, w, h, '#7a4a36', 40, r, .25, 'rgba(30,16,10,.5)'); g.restore(); // copper
    g.fillStyle = '#e8dfcb'; g.fillRect(0, y(4.86), w, y(.14));
    for (const u of WIN) {                                                            // square ports with lids
      const x = u * w, ww = .0135 * w, a = y(1.86), b = y(.92);
      g.fillStyle = '#10151d'; g.fillRect(x - ww / 2 - 7, a - 8, ww + 14, b + 16); g.fillStyle = '#2a1c10'; g.fillRect(x - ww / 2, a, ww, b);
      g.fillStyle = '#57422a'; g.fillRect(x - 2, a, 4, b); g.fillRect(x - ww / 2, a + b / 2 - 3, ww, 6);
    }
    g.globalAlpha = .10; for (let i = 0; i < 260; i++) { const x = r() * w, a = y(1 + r() * 4); g.fillStyle = r() > .4 ? '#05070a' : '#d8cdb4'; g.fillRect(x, a, 1 + r() * 4, y(.4 + r() * 1.8)); } g.globalAlpha = 1;
  });
}
const hullGlow = () => canvas(2048, 512, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const y = m => m / 9.2 * h;
  for (const u of WIN) { const x = u * w, ww = .0135 * w, a = y(1.86), b = y(.92), q = g.createLinearGradient(0, a, 0, a + b); q.addColorStop(0, '#ffb45e'); q.addColorStop(1, '#c0641e'); g.fillStyle = q; g.fillRect(x - ww / 2, a, ww, b); g.fillStyle = '#000'; g.fillRect(x - 1.2, a, 2.4, b); g.fillRect(x - ww / 2, a + b / 2 - 1.5, ww, 3); }
});
function sternPaint(glow) {
  return canvas(1024, 1024, (g, w, h) => {             // u across, v from rail (0) down (1)
    if (glow) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); } else { planks(g, w, h, '#1d2b3f', 30, mulberry(8), .2); }
    const gold = '#c9974f';
    const row = (y0, hh, n, span) => {
      for (let i = 0; i < n; i++) {
        const cw = w * span / n, x = w * (1 - span) / 2 + i * cw + cw * .14, ww = cw * .72;
        if (!glow) { g.fillStyle = gold; g.fillRect(x - 9, y0 - 9, ww + 18, hh + 18); }
        const q = g.createLinearGradient(0, y0, 0, y0 + hh); q.addColorStop(0, glow ? '#ffbf6e' : '#4a5d70'); q.addColorStop(1, glow ? '#c96a22' : '#1a2430'); g.fillStyle = q; g.fillRect(x, y0, ww, hh);
        g.fillStyle = glow ? '#000' : gold; for (let k = 1; k < 3; k++) g.fillRect(x + ww * k / 3 - 2, y0, 4, hh); for (let k = 1; k < 4; k++) g.fillRect(x, y0 + hh * k / 4 - 2, ww, 4);
      }
    };
    if (!glow) { g.fillStyle = '#b07c3e'; g.fillRect(0, h * .05, w, h * .035); g.fillRect(0, h * .30, w, h * .03); g.fillRect(0, h * .555, w, h * .03); g.fillStyle = '#e9c88c'; g.font = '600 54px Georgia'; g.textAlign = 'center'; g.save(); g.translate(w / 2, h * .655); g.fillText('J. OUYANG', 0, 0); g.restore(); }
    row(h * .115, h * .155, 7, .86); row(h * .36, h * .165, 6, .78);
  });
}
const deckTexture = () => canvas(1024, 1024, (g, w, h) => planks(g, w, h, '#a98a63', 34, mulberry(11), .14, 'rgba(28,18,10,.7)'));
const woodTexture = () => canvas(512, 512, (g, w, h) => { planks(g, w, h, '#ffffff', 3, mulberry(17), .10, 'rgba(60,40,20,.25)'); });
function clothTexture() {
  const r = mulberry(29);
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = '#efe6d0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(${r() > .5 ? '255,250,235' : '150,125,85'},${.05 + r() * .10})`; g.fillRect(i * w / 12, 0, w / 12, h); g.fillStyle = 'rgba(95,72,42,.38)'; g.fillRect(i * w / 12, 0, 2.5, h); g.fillStyle = 'rgba(255,255,245,.35)'; g.fillRect(i * w / 12 + 3, 0, 1.5, h); }
    for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h, s = 40 + r() * 190, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(120,92,52,${.03 + r() * .06})`); q.addColorStop(1, 'rgba(120,92,52,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
    for (const b of [.16, .34]) { g.fillStyle = 'rgba(110,84,48,.32)'; g.fillRect(0, b * h, w, 7); g.fillStyle = 'rgba(80,60,34,.85)'; for (let i = 0; i < 24; i++) g.fillRect((i + .5) * w / 24, b * h, 3, 34); }
    g.strokeStyle = 'rgba(95,70,40,.6)'; g.lineWidth = 12; g.strokeRect(4, 4, w - 8, h - 8);
    g.globalAlpha = .05; for (let i = 0; i < 9000; i++) { g.fillStyle = r() > .5 ? '#fff' : '#6b5330'; g.fillRect(r() * w, r() * h, 2, 2); }
  });
}
/* The sails as one drawing: pencil first, colour after.
   R = when a pencil line appears, G = line strength, B = pattern index; the pattern itself is procedural. */
function artTexture() {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = 'rgb(0,0,0)'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round';
    const all = []; const cx = w / 2, X = u => cx + u * w / 2, Y = q => q * h;      // q 0 top, 1 bottom
    const bez = (pts, lw = 4) => all.push({ pts, lw });
    for (const m of [1, -1]) {                                                          // a gown: the stack of sails is its silhouette
      bez([[.02 * m, .05], [.10 * m, .06], [.16 * m, .10], [.20 * m, .15]], 5);
      bez([[.20 * m, .15], [.17 * m, .22], [.12 * m, .28], [.115 * m, .33]], 6);
      bez([[.115 * m, .33], [.22 * m, .45], [.46 * m, .68], [.80 * m, .97]], 7);
      bez([[.06 * m, .34], [.12 * m, .5], [.22 * m, .72], [.34 * m, .97]], 4); bez([[.09 * m, .34], [.2 * m, .5], [.38 * m, .75], [.58 * m, .97]], 4);
      bez([[.20 * m, .15], [.30 * m, .22], [.36 * m, .34], [.34 * m, .44]], 5); bez([[.13 * m, .24], [.22 * m, .30], [.27 * m, .38], [.27 * m, .46]], 4);
    }
    bez([[0, .06], [.02, .14], [-.02, .2], [0, .33]], 3); bez([[-.12, .33], [-.04, .35], [.04, .35], [.12, .33]], 7); bez([[-.12, .35], [-.04, .37], [.04, .37], [.12, .35]], 4);
    bez([[0, .36], [.02, .55], [-.02, .78], [.01, .98]], 4); bez([[-.8, .965], [-.3, .99], [.3, .99], [.8, .965]], 6);
    const r = mulberry(41);
    for (let i = 0; i < 26; i++) { const q = .42 + r() * .5, s = (r() - .5) * 2 * (q - .22) * .95; for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + i, R = .028 + r() * .012; bez([[s, q], [s + Math.cos(a - .5) * R * 1.5, q + Math.sin(a - .5) * R], [s + Math.cos(a + .5) * R * 1.5, q + Math.sin(a + .5) * R], [s, q]], 2.6); } }
    const stroke = () => all.forEach((b, i) => {
      const t0 = i / all.length; let pr = null;
      for (let k = 0; k <= 40; k++) { const t = k / 40, n = 1 - t, p = b.pts, u = n * n * n * p[0][0] + 3 * n * n * t * p[1][0] + 3 * n * t * t * p[2][0] + t * t * t * p[3][0], q = n * n * n * p[0][1] + 3 * n * n * t * p[1][1] + 3 * n * t * t * p[2][1] + t * t * t * p[3][1];
        if (pr) { g.strokeStyle = `rgb(${20 + 235 * (t0 + t / all.length) | 0},255,0)`; g.lineWidth = b.lw * 1.7; g.beginPath(); g.moveTo(X(pr[0]), Y(pr[1])); g.lineTo(X(u), Y(q)); g.stroke(); } pr = [u, q]; }
    });
    stroke();
  }, false);
}

/* ---------- materials ---------- */
// Every ship material can be revealed from the keel upward, like a hull taking shape on the slip.
export function reveal(mat, key, extra, cut = layer()) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, SU, { uCut: cut, uKey: U.uKey, uKeyCol: U.uKeyCol, uAmb: U.uAmb, uT: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; uniform float uT,uBreath;' + (extra?.vh || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP=position;' + (extra?.vb || ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSP; uniform float uBuild,uT,uArt,uNight; uniform vec2 uCut; uniform vec3 uKey,uKeyCol,uAmb,uCutCol; uniform sampler2D uArtMap;
float rh(vec3 p){return fract(sin(dot(floor(p*5.),vec3(12.98,78.23,37.71)))*43758.54);}` + (extra?.fh || ''))
      .replace('#include <map_fragment>', `float rv=(vSP.y+5.)/47.*.82+(vSP.x+32.)/70.*.13+rh(vSP)*.045; if(uBuild<.999&&rv>uBuild) discard;
float cx=vSP.x+rh(vSP*.55)*2.2+sin(vSP.y*.8+vSP.z*.6)*.8; if(cx<uCut.x||cx>uCut.y) discard;
#include <map_fragment>\n` + (extra?.fm || ''))
      .replace('#include <opaque_fragment>', (extra?.fo || '') + `if(uBuild<.999) outgoingLight+=vec3(.10,.30,.75)*smoothstep(.07,.0,uBuild-rv);
{ float cd=min(abs(cx-uCut.x)*1.7,abs(cx-uCut.y)), tr=smoothstep(11.,0.,uCut.y-cx); if(cd<12.){ vec3 gl=abs(fract(vSP/1.6)-.5); float ln=smoothstep(.44,.5,max(gl.x,gl.y)); outgoingLight=mix(outgoingLight,uCutCol*.10,tr*.55)+uCutCol*(exp(-cd*cd*.9)*1.5+ln*tr*.55); } }
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'ship-' + key;
  return mat;
}
export const std = (key, o, extra, cut) => reveal(new T.MeshStandardMaterial({ roughness: .75, metalness: 0, ...o }), key, extra, cut);

export function makeShip(low) {
  const cutHull = layer(), cutRig = layer(), cutLamp = layer();
  const k = new Kit(), group = new T.Group(), rope = [], thin = [], blue = [];
  const line = (a, b) => thin.push(...a, ...b);
  const seg = (a, b) => blue.push(...a, ...b);

  /* hull shell */
  for (const side of [1, -1]) {
    k.grid('hull', sOf.length - 1, 30, (u, t) => { const s = sOf[Math.round(u * (sOf.length - 1))], p = hullPoint(s, t); return [p[0], p[1], side * p[2], (s + 1) / 2, (sheer(s) - p[1]) / 9.2]; }, side < 0);
    // inside of the bulwark
    k.grid('inner', sOf.length - 1, 3, (u, t) => { const s = sOf[Math.round(u * (sOf.length - 1))], p = hullPoint(s, tAt(s, t * 1.75)); return [p[0] * (s > .9 ? .985 : 1), p[1], side * Math.max(.02, p[2] - .32), u * 10, t * .4]; }, side > 0);
  }
  k.grid('stern', 14, 18, (u, t) => { const p = hullPoint(-1, t); return [p[0] - .45 * Math.sin(Math.PI * u) * t, p[1] + .35 * Math.sin(Math.PI * u) * Math.pow(t, 6), (u * 2 - 1) * p[2], u, (sheer(-1) - p[1]) / 5.6]; }, false);
  moulding(k, 'trim', 0, .16, .52, .18); moulding(k, 'gold', 1.5, .10, .14, .14); moulding(k, 'gold', 3.08, .12, .16, .16); moulding(k, 'trim', 3.9, .13, .17, .26); moulding(k, 'trim', .62, .08, .12, .10);
  // keel, stem and rudder
  for (let i = 0; i < 20; i++) { const a = i / 20, b = (i + 1) / 20, p = hullPoint(1, a), q = hullPoint(1, b); k.rod('trim', [p[0] + .1, p[1], 0], [q[0] + .1, q[1], 0], .24, .24, 6); }
  k.box('trim', -2, -4.45, 0, 40, .5, .4);
  k.box('dark', -25.0, -1.4, 0, 1.5, 6.6, .32, 0, -.10);
  // beakhead: curved knee, rails and a carved figure
  const knee = t => [25.2 + t * 5.6, 1.4 + 5.0 * Math.pow(t, 1.35), 0];
  for (let i = 0; i < 10; i++) { k.rod('trim', knee(i / 10), knee((i + 1) / 10), .42 - i * .022, .40 - i * .022, 8); }
  for (const z of [1, -1]) for (const [y0, y1] of [[4.2, 5.6], [5.2, 6.2]]) { let pr; for (let i = 0; i <= 8; i++) { const t = i / 8, p = [23.6 + 7.0 * t, y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * .55, z * 2.2 * Math.pow(1 - t, 1.2) + z * .15]; if (pr) k.rod('gold', pr, p, .10, .10, 6); pr = p; } }
  // fiddlehead: a carved scroll at the top of the knee
  const curl = []; for (let i = 0; i <= 64; i++) { const a = -.9 + i / 64 * 10.2, r = .88 * Math.exp(-.17 * (a + .9)); curl.push([30.25 + Math.cos(a) * r, 7.09 + Math.sin(a) * r, 0, .23 * Math.exp(-.07 * (a + .9))]); }
  for (let i = 1; i < curl.length; i++) k.rod('gold', curl[i - 1], curl[i], curl[i - 1][3], curl[i][3], 10); k.add('gold', new T.SphereGeometry(.22, 14, 10), new T.Matrix4().makeTranslation(30.25, 7.09, 0));

  /* decks */
  const dk = (s0, s1, drop, n = 40, y) => k.grid('deck', n, 8, (u, q) => { const s = s0 + (s1 - s0) * u, yy = y ? y(s) : sheer(s) - drop, p = hullPoint(s, tAt(s, sheer(s) - yy)); const z = (q * 2 - 1) * Math.max(.05, p[2] - .2); return [p[0], yy + .12 * (1 - Math.pow(q * 2 - 1, 2)), z, p[0] / 9, z / 9]; }, true);
  dk(-.98, .97, 1.62, 80); dk(-.99, -.48, .42, 30); dk(.60, .955, .38, 20);
  const bulk = (s, d0, d1, dir) => k.grid('cabin', 10, 2, (u, t) => { const y = sheer(s) - d0 - (d1 - d0) * t, p = hullPoint(s, tAt(s, d0 + (d1 - d0) * t)); return [p[0], y + .08, (u * 2 - 1) * (p[2] - .2), u * 2, t * .4]; }, dir < 0);
  bulk(-.48, .42, 1.7, 1); bulk(.60, .38, 1.7, -1);
  // rails with stanchions around quarterdeck and forecastle
  const rail = (s0, s1, n, h) => { for (const z of [1, -1]) { let pr; for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, p = hullPoint(s, 1), a = [p[0], p[1], z * (p[2] - .12)], b = [p[0], p[1] + h, z * (p[2] - .12)]; k.rod('gold', a, b, .055, .055, 5); if (pr) k.rod('trim', pr, b, .085, .085, 6); pr = b; } } };
  rail(-.995, -.48, 18, .95); rail(.60, .94, 11, .8);
  const athwart = (s, n, h) => { const p = hullPoint(s, 1), y = sheer(s) - .35; let pr; for (let i = 0; i <= n; i++) { const z = (i / n * 2 - 1) * (p[2] - .2); if (Math.abs(Math.abs(z) - 3.2) < .7) { pr = null; continue; } const b = [p[0], y + h + .3, z]; k.rod('gold', [p[0], y, z], b, .055, .055, 5); if (pr) k.rod('trim', pr, b, .08, .08, 6); pr = b; } };
  athwart(-.48, 16, .95); athwart(.60, 14, .8); athwart(-.995, 14, .95);
  // ladders
  for (const z of [3.2, -3.2]) { for (let i = 0; i < 5; i++) k.box('deckw', -11.7 + i * .34, sheer(-.46) - .55 - i * .26, z, .34, .07, 1.15); for (let i = 0; i < 5; i++) k.box('deckw', 14.5 - i * .34, sheer(.58) - .5 - i * .26, z, .34, .07, 1.1); }

  /* deck furniture */
  const dy = x => sheer(x / L) - 1.5;
  const grating = (x, w, d) => { k.box('trim', x, dy(x) + .14, 0, w + .3, .34, d + .3); for (let i = 0; i < w / .22; i++) k.box('deckw', x - w / 2 + .11 + i * .22, dy(x) + .34, 0, .07, .06, d); for (let i = 0; i < d / .22; i++) k.box('deckw', x, dy(x) + .345, -d / 2 + .11 + i * .22, w, .05, .07); };
  k.pre = 'rig:'; grating(4.5, 3.4, 2.8); k.pre = ''; grating(9.2, 2.2, 2.2); k.pre = 'rig:'; grating(-6.5, 2.4, 2.4); k.pre = '';
  // capstan
  k.add('trim', new T.LatheGeometry([[0, 0], [.62, 0], [.5, .25], [.34, .7], [.46, .95], [.62, 1], [.62, 1.2], [0, 1.28]].map(p => new T.Vector2(...p)), 16), new T.Matrix4().makeTranslation(-9.6, dy(-9.6) + .05, 0));
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; k.rod('deckw', [-9.6, dy(-9.6) + 1.12, 0], [-9.6 + Math.cos(a) * 1.5, dy(-9.6) + 1.12, Math.sin(a) * 1.5], .05, .04, 5); }
  // ship's boat on its skids
  const boat = (name, cx, cy, cz, S, ry = 0) => { for (const side of [1, -1]) { const g = new Kit().grid('b', 20, 8, (u, t) => { const s = u * 2 - 1, w = Math.pow(1 - Math.pow(Math.abs(s), 2.6), .6) * Math.pow(Math.sin(t * Math.PI / 2), .6); return [s * 3 + Math.sign(s) * t * .25 * s * s, -.1 + (t + .28 * s * s) * .95, side * (w * .95 + .02), u * 2, t]; }, side < 0); g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(cx, cy, cz), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(S, S, S))); (k.parts['rig:' + name] ||= []).push(g); } };
  k.pre = 'rig:'; boat('boat', 4.4, dy(4.4) + .75, 0, .95); for (const x of [2.8, 6]) k.box('trim', x, dy(x) + .62, 0, .22, .35, 3.4); k.pre = '';
  // companionway, skylight, binnacle and wheel
  const qd = x => sheer(x / L) - .34;
  k.box('cabin', -16.6, qd(-16.6) + .5, 0, 2.4, 1.0, 2.2); k.box('trim', -16.6, qd(-16.6) + 1.04, 0, 2.7, .12, 2.5); k.box('glass', -16.6, qd(-16.6) + .55, 0, 2.44, .42, 1.7); k.box('glass', -16.6, qd(-16.6) + .55, 0, 1.8, .42, 2.24);
  k.box('trim', -13.9, qd(-13.9) + .55, 0, .55, 1.1, .7); k.add('gold', new T.SphereGeometry(.26, 14, 10), new T.Matrix4().makeTranslation(-13.9, qd(-13.9) + 1.2, 0));
  const wx = -19.2, wy = qd(-19.2) + 1.2;
  k.add('trim', new T.TorusGeometry(.78, .065, 8, 28), new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(wx, wy, 0)); k.add('gold', new T.TorusGeometry(.5, .03, 6, 24), new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(wx, wy, 0));
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; k.rod('trim', [wx, wy, 0], [wx, wy + Math.sin(a) * 1.06, Math.cos(a) * 1.06], .04, .035, 5); } k.box('trim', wx + .3, wy - .62, 0, .3, 1.2, .35);
  // barrels and coils
  const rr = mulberry(77);
  for (const [x, z] of [[-8.2, 4.1], [-7.2, 4.3], [-7.7, 3.4], [10.8, -3.6], [11.7, -3.2]]) k.add('barrel', new T.LatheGeometry([[0, 0], [.34, 0], [.43, .5], [.34, 1], [0, 1]].map(p => new T.Vector2(...p)), 14), new T.Matrix4().makeTranslation(x, dy(x) + .06, z));
  for (let i = 0; i < 16; i++) { const z = (i % 2 ? 1 : -1), s = -.4 + i * .06, p = hullPoint(s, 1); k.add('rope', new T.TorusGeometry(.26 + rr() * .1, .08, 6, 14), new T.Matrix4().makeRotationX(Math.PI / 2).setPosition(p[0], sheer(s) - 1.42, z * (p[2] - .95))); }
  // the person at the helm: someone is always in the loop
  const px = wx - 1.0, py = qd(px) + .06;
  k.add('coat', new T.LatheGeometry([[0, 0], [.17, 0], [.2, .75], [.33, .78], [.27, 1.2], [.29, 1.48], [.1, 1.56], [0, 1.57]].map(p => new T.Vector2(...p)), 14), new T.Matrix4().makeTranslation(px, py, 0));
  for (const z of [1, -1]) { k.rod('coat', [px, py + 1.42, z * .27], [px + .42, py + 1.16, z * .42], .085, .07, 7); k.rod('coat', [px + .42, py + 1.16, z * .42], [wx - .02, py + 1.36, z * .5], .07, .055, 7); }
  k.add('skin', new T.SphereGeometry(.155, 14, 12), new T.Matrix4().makeTranslation(px + .02, py + 1.73, 0)); k.add('coat', new T.SphereGeometry(.17, 14, 8, 0, 6.283, 0, 1.5), new T.Matrix4().makeTranslation(px, py + 1.76, 0)); k.add('scarf', new T.TorusGeometry(.13, .055, 8, 16), new T.Matrix4().makeRotationX(Math.PI / 2).setPosition(px, py + 1.57, 0));

  /* masts, yards, sails */
  k.pre = 'rig:';
  const masts = [
    { x: 13.5, top: 38.5, r: .48, brace: -.16, y: [14.0, 23.2, 30.3, 35.6], w: [10.2, 8.2, 6.0, 4.1], foot: 7.2 },
    { x: -.8, top: 42.5, r: .54, brace: -.19, y: [15.2, 25.6, 33.4, 39.2], w: [11.4, 9.2, 6.7, 4.6], foot: 7.2 },
    { x: -13.8, top: 34.5, r: .42, brace: -.23, y: [14.6, 22.4, 28.2, 32.2], w: [8.2, 6.5, 4.7, 3.3], foot: 0 },
  ];
  const sails = [];
  const rake = -.035, mx = (m, y) => m.x + (y - 5) * rake;
  const rot = (m, p, y0 = p[1]) => { const c = Math.cos(m.brace), s = Math.sin(m.brace), X = mx(m, y0), dx = p[0] - X; return [X + dx * c - p[2] * s, p[1], dx * s + p[2] * c]; };
  const sail = (nu, nv, f, info) => { // f(u,v) with u across, v down
    const g = k.grid('sail', nu, nv, f, false), n = g.attributes.position.count, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const p = [g.attributes.position.getX(i), g.attributes.position.getY(i)], u = (i % (nu + 1)) / nu, w = Math.floor(i / (nu + 1)) / nv; a.set([info.art ? (u * 2 - 1) * info.halfAt(w) / 12 * .5 + .5 : -1, info.art ? (info.top - p[1]) / (info.top - info.bot) : -1, Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, w * .55 + .12)), info.id], i * 4); }
    g.setAttribute('aSail', new T.BufferAttribute(a, 4)); sails.push(g);
  };
  masts.forEach((m, mi) => {
    const [y0, y1, y2] = m.y, secs = [[-3, y0 + 2.6, m.r, m.r * .88], [y0 + 1, y1 + 2.4, m.r * .66, m.r * .5], [y1 + 1.2, m.top, m.r * .4, m.r * .14]];
    secs.forEach(([a, b, r0, r1], i) => k.rod(i ? 'spar' : 'mast', [mx(m, a) + (i ? .42 : 0), a, 0], [mx(m, b) + (i ? .42 : 0), b, 0], r0, r1, 14));
    for (let y = 8; y < y0; y += 1.7) k.add('rope', new T.TorusGeometry(m.r * .97, .05, 5, 16), new T.Matrix4().makeRotationX(Math.PI / 2).setPosition(mx(m, y), y, 0));
    k.add('trim', new T.CylinderGeometry(1.75, 1.6, .16, 20), new T.Matrix4().makeScale(.85, 1, 1.15).setPosition(mx(m, y0) + .1, y0 + 1.5, 0)); k.box('trim', mx(m, y0) + .2, y0 + 2.7, 0, 1.4, .5, .9);
    k.box('trim', mx(m, y1) + .3, y1 + 1.6, 0, 1.3, .12, 2.4); k.box('trim', mx(m, y1) + .3, y1 + 2.4, 0, 1.1, .35, .7); k.add('gold', new T.SphereGeometry(.17, 10, 8), new T.Matrix4().makeTranslation(mx(m, m.top) + .42, m.top + .1, 0));
    const off = [.75, .72, .55, .42];
    m.y.forEach((y, i) => {
      const w = m.w[i], X = mx(m, y) + off[i], r = .24 * Math.pow(w / 10, .7) + .03;
      for (const z of [1, -1]) { k.rod('spar', rot(m, [X, y, 0]), rot(m, [X, y, z * w * .55]), r, r * .86, 10); k.rod('spar', rot(m, [X, y, z * w * .55]), rot(m, [X, y, z * w * 1.05]), r * .86, r * .42, 10); // footropes and lifts
        let pr; for (let q = 0; q <= 8; q++) { const t = q / 8, p = rot(m, [X - .18, y - .12 - .85 * Math.sin(Math.PI * Math.min(1, t * 1.02)) * .9, z * w * t]); if (pr) line(pr, p); pr = p; }
        rope.push([rot(m, [X, y + .1, z * w]), [mx(m, y + 3) + .4, y + (i ? 3.6 : 4.4), 0], .028, 0]); }
      if (i === 0 && !m.foot) return;
      const yb = i === 0 ? m.foot : m.y[i - 1] + .35, wb = i === 0 ? w * 1.0 : m.w[i - 1] * .95, wt = w * .93, H = y - yb, B = H * .25 + .6;
      const half = q => (wt + (wb - wt) * q) * (1 - .045 * Math.sin(Math.PI * q));
      const pt = (u, q) => { const U1 = u * 2 - 1, z = U1 * half(q), arch = Math.pow(q, 3) * (1 - U1 * U1) * (i === 0 ? .9 : 1.35), yy = y - .28 - (H - .28) * q + arch, belly = (1 - Math.pow(Math.abs(U1), 2.3)) * Math.sin(Math.PI * Math.min(1, q * .68 + .10)); return rot(m, [X + .12 + B * belly * .95 + q * (off[i - 1] ?? .8) * .2, yy, z], y); };
      sail(low ? 14 : 22, low ? 10 : 16, (u, q) => { const p = pt(u, q); return [p[0], p[1], p[2], (u * 2 - 1) * half(q) / 12 * .95 + .5, q * Math.min(1, H / 9)]; }, { art: true, halfAt: half, top: m.top - 2, bot: 7, id: mi + i * .1 });
      for (const z of [0, 1]) { const c = pt(z, 1), b = i === 0 ? null : rot(m, [mx(m, m.y[i - 1]) + off[i - 1], m.y[i - 1], (z * 2 - 1) * m.w[i - 1] * .97]); if (b) rope.push([c, b, .03, 0]); else { const p = hullPoint((m.x - 4) / L, 1); rope.push([c, [m.x - 5, p[1], (z * 2 - 1) * p[2]], .035, 0]); rope.push([c, [m.x + 6.5, sheer((m.x + 6) / L), (z * 2 - 1) * Math.max(.6, hullPoint(Math.min(.97, (m.x + 6.5) / L), 1)[2])], .035, 0]); } }
      if (!low) for (let q = 1; q < 9; q++) line(pt(q / 9, .0), pt(q / 9, .02));
      for (let q = 0; q < 12; q++) for (const e of [0, 1]) { seg(pt(q / 12, e), pt((q + 1) / 12, e)); seg(pt(e, q / 12), pt(e, (q + 1) / 12)); }
    });
    // shrouds, ratlines, backstays
    const ty = y0 + 1.45;
    for (const z of [1, -1]) {
      const n = 6, foot = i => { const x = m.x + .6 - i * .95, p = hullPoint(x / L, 1); return [x, p[1] - .1, z * (p[2] + .32)]; }, head = i => [mx(m, ty) + .3 - i * .22, ty, z * (1.55 + .0 * i)];
      for (let i = 0; i < n; i++) { rope.push([foot(i), head(i), .05, 0]); const f = foot(i); k.box('trim', f[0], f[1] + .25, f[2], .18, .34, .14); k.rod('trim', f, [f[0], f[1] - 1.6, f[2] - z * .22], .045, .045, 4); }
      k.box('trim', m.x - 1.8, sheer((m.x - 1.8) / L) - .28, z * (hullPoint((m.x - 1.8) / L, 1)[2] + .18), 6.2, .13, .62);
      for (let r = 1; r < 24; r++) { const t = r / 24, mixp = (a, b) => a.map((q, i) => q + (b[i] - q) * t); let pr; for (let i = 0; i < n; i++) { const p = mixp(foot(i), head(i)); if (pr) line(pr, p); pr = p; } }
      const t2 = y1 + 1.5; for (let i = 0; i < 4; i++) rope.push([[mx(m, ty) + .5 - i * .45, ty + .1, z * 1.75], [mx(m, t2) + .2, t2, z * .7], .035, 0]);
      for (let r = 1; r < 16; r++) { const t = r / 16; let pr; for (let i = 0; i < 4; i++) { const a = [mx(m, ty) + .5 - i * .45, ty, z * 1.75], b = [mx(m, t2) + .2, t2, z * .7], p = a.map((q, j) => q + (b[j] - q) * t); if (pr) line(pr, p); pr = p; } }
      for (const [h, dx] of [[t2, 6.4], [m.y[2] + 1, 7.4], [m.top - 1, 8.4]]) { const x = Math.max(-24.5, m.x - dx), p = hullPoint(x / L, 1); rope.push([[mx(m, h) + .2, h, z * .25], [x, p[1], z * p[2]], .032, 0]); }
      // braces lead aft
      m.y.forEach((y, i) => { const a = rot(m, [mx(m, y) + off[i], y, z * m.w[i] * 1.02]), next = masts[mi + 1], b = next ? [mx(next, y - 2), Math.min(y - 2.4, next.top - 3), z * .4] : [masts[1].x - .5, y - 1, z * .4]; rope.push([a, b, .026, .9]); });
    }
    for (let h = 5; h < m.top - 1; h += 1.5) for (const z of [-m.r * .7, m.r * .7]) seg([mx(m, h), h, z], [mx(m, h + 1.5), h + 1.5, z]);
    m.y.forEach((y, i) => { seg(rot(m, [mx(m, y) + off[i], y, -m.w[i]]), rot(m, [mx(m, y) + off[i], y, m.w[i]])); });
  });
  const [fm, mm, zm] = masts;
  // bowsprit and stays
  const bs = t => [23 + t * 18.5, 5.9 + t * 6.6, 0];
  k.rod('mast', bs(0), bs(.52), .46, .38, 14); k.rod('spar', bs(.42), [bs(1)[0], bs(1)[1] + .1, 0], .27, .12, 12); seg(bs(0), bs(1));
  rope.push([bs(.52), [27, 1.6, 0], .06, 0], [bs(1), [bs(.5)[0] + .4, bs(.5)[1] - 3, 0], .04, 0], [[bs(.5)[0] + .4, bs(.5)[1] - 3, 0], [26.6, 2.8, 0], .04, 0]); k.rod('spar', bs(.5), [bs(.5)[0] + .4, bs(.5)[1] - 3, 0], .1, .07, 8);
  const stay = (a, b, r = .05) => rope.push([a, b, r, .35]);
  const F = y => [mx(fm, y) + .3, y, 0], M = y => [mx(mm, y) + .3, y, 0], Z = y => [mx(zm, y) + .3, y, 0];
  stay(F(15.6), bs(.34), .08); stay(F(24.8), bs(.52), .05); stay(F(31), bs(.78), .04); stay(F(37.5), bs(1), .035);
  stay(M(16.8), [fm.x + .6, 6.2, 0], .08); stay(M(27), F(15.6), .05); stay(M(35), F(24.8), .04); stay(M(41.5), F(31), .035);
  stay(Z(16), [mm.x - 1, 6.2, 0], .07); stay(Z(24), M(16.8), .05); stay(Z(29.5), M(25), .04); stay(Z(33.8), M(29), .03);
  // jibs: triangular sails set on the head stays
  const jib = (a, b, c, B, id) => { const pt = (u, q) => { const w = 1 - q * .998, A = a.map((e, i) => e + (b[i] - e) * (1 - w)), C1 = a.map((e, i) => e + (c[i] - e) * (1 - w)); const o = A.map((e, i) => e + (C1[i] - e) * u), bel = Math.sin(Math.PI * Math.min(1, u * .8 + .1)) * Math.sin(Math.PI * Math.pow(1 - w, .7)) * B; o[2] -= bel; o[0] += bel * .15; o[1] += (1 - w) * Math.sin(Math.PI * u) * -.1 + Math.pow(1 - w, 3) * Math.sin(Math.PI * u) * .7; return o; };
    sail(10, 18, (u, q) => { const p = pt(u, q); return [p[0], p[1], p[2], u * .45 + .02, q]; }, { art: false, halfAt: () => 0, top: 1, bot: 0, id }); for (let q = 0; q < 10; q++) { seg(pt(0, q / 10), pt(0, (q + 1) / 10)); seg(pt(1, q / 10), pt(1, (q + 1) / 10)); seg(pt(q / 10, 1), pt((q + 1) / 10, 1)); } rope.push([pt(1, .995), [c[0] - 5, sheer(.75) + .1, -2.2], .03, .3]); };
  const on = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
  jib(on(F(24.8), bs(.52), .12), on(F(24.8), bs(.52), .93), [17.2, 9.6, -1.2], 1.5, 5.1); jib(on(F(31), bs(.78), .13), on(F(31), bs(.78), .95), [21.4, 11.2, -1.5], 1.6, 5.3); jib(on(F(37.5), bs(1), .2), on(F(37.5), bs(1), .96), [27.2, 13.0, -1.4], 1.5, 5.6);
  jib(on(M(27), F(15.6), .12), on(M(27), F(15.6), .82), [2.2, 14.8, -2.2], 1.1, 5.8); jib(on(Z(24), M(16.8), .1), on(Z(24), M(16.8), .8), [-11.8, 13.6, -2.0], .9, 5.9);
  // spanker with gaff and boom
  const gf = [zm.x - .6, 15.2, 0], gp = [zm.x - 9.2, 19.2, -1.3], bf = [zm.x - .6, 8.9, 0], be = [zm.x - 13.5, 9.8, -2.2];
  k.rod('spar', gf, gp, .17, .1, 9); k.rod('spar', bf, be, .21, .13, 9); rope.push([gp, Z(23.4), .035, 0], [be, Z(15.8), .035, 0], [be, [-25.5, 7.4, 0], .04, .2]);
  const sp = (u, q) => { const a = on(gf, gp, u * .97), b = on(bf, be, u * .93), o = on(a, [b[0], b[1] + .5, b[2]], q); o[2] -= Math.sin(Math.PI * Math.min(1, u * .85 + .05)) * Math.sin(Math.PI * (q * .8 + .1)) * 1.5; return o; };
  sail(18, 14, (u, q) => { const p = sp(u, q); return [p[0], p[1], p[2], u * .9, q * .9]; }, { art: false, halfAt: () => 0, top: 1, bot: 0, id: 6.4 }); for (let q = 0; q < 10; q++) for (const e of [0, 1]) { seg(sp(q / 10, e), sp((q + 1) / 10, e)); seg(sp(e, q / 10), sp(e, (q + 1) / 10)); }

  k.pre = '';
  /* hull lines for the blueprint */
  for (let i = 0; i < sOf.length; i += 5) for (const z of [1, -1]) for (let j = 0; j < 16; j++) { const a = hullPoint(sOf[i], j / 16), b = hullPoint(sOf[i], (j + 1) / 16); seg([a[0], a[1], z * a[2]], [b[0], b[1], z * b[2]]); }
  for (const t of [0, .15, .3, .45, .6, .75, .9, 1]) for (const z of [1, -1]) for (let i = 0; i < sOf.length - 1; i++) { const a = hullPoint(sOf[i], t), b = hullPoint(sOf[i + 1], t); seg([a[0], a[1], z * a[2]], [b[0], b[1], z * b[2]]); }

  /* ropes as slender tubes, with a little sag */
  k.pre = 'rig:';
  for (const [a, b, r, sag] of rope) {
    if (!sag) { k.rod('rope', a, b, r, r, 5); continue; }
    let pr = a; for (let i = 1; i <= 6; i++) { const t = i / 6, p = on(a, b, t); p[1] -= Math.sin(Math.PI * t) * sag; k.rod('rope', pr, p, r, r, 4); pr = p; }
  }

  /* stern lanterns: the middle one stays through every change of ship */
  const lampAt = new T.Vector3(-27.4, sheer(-1) + 2.5, 0);
  for (const z of [-2.6, 0, 2.6]) {
    const y = lampAt.y + (z ? -.5 : 0), x = lampAt.x + (z ? .3 : 0), s = z ? .8 : 1.15; k.pre = z ? '' : 'lamp:';
    if (!z) k.rod('gold', [-24.4, 4.6, 0], [-26.6, sheer(-1) + .5, 0], .09, .07, 6);
    k.rod('gold', [-26.6, sheer(-1) + .5, z], [x, y - .55 * s, z], .06, .06, 6); k.add('lamp', new T.CylinderGeometry(.34 * s, .24 * s, .85 * s, 8), new T.Matrix4().makeTranslation(x, y, z));
    k.add('gold', new T.ConeGeometry(.44 * s, .42 * s, 8), new T.Matrix4().makeTranslation(x, y + .62 * s, z)); k.add('gold', new T.CylinderGeometry(.3 * s, .18 * s, .12, 8), new T.Matrix4().makeTranslation(x, y - .46 * s, z));
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; k.rod('gold', [x + Math.cos(a) * .25 * s, y - .42 * s, z + Math.sin(a) * .25 * s], [x + Math.cos(a) * .35 * s, y + .43 * s, z + Math.sin(a) * .35 * s], .022, .022, 4); }
  }

  /* assemble */
  const wood = woodTexture(), tex = { hull: hullTexture(), glow: hullGlow(), deck: deckTexture(), cloth: clothTexture(), stern: sternPaint(false), sternGlow: sternPaint(true) };
  SU.uArtMap.value = artTexture();
  const recipe = {
    hull: c => std('hull', { map: tex.hull, emissiveMap: tex.glow, emissive: '#ffffff', roughness: .62, bumpMap: tex.hull, bumpScale: 1.2 }, undefined, c),
    stern: c => std('stern', { map: tex.stern, emissiveMap: tex.sternGlow, emissive: '#ffffff', roughness: .55 }, undefined, c),
    inner: c => std('inner', { map: wood, color: '#8a6a44', side: T.DoubleSide }, undefined, c),
    deck: c => std('deck', { map: tex.deck, roughness: .85 }, undefined, c),
    deckw: c => std('deckw', { color: '#8d6f4a' }, undefined, c),
    trim: c => std('trim', { map: wood, color: '#33251a', roughness: .6 }, undefined, c),
    dark: c => std('dark', { color: '#1b1512' }, undefined, c),
    gold: c => std('gold', { color: '#b98743', roughness: .42, metalness: .35 }, undefined, c),
    cabin: c => std('cabin', { map: wood, color: '#b08556' }, undefined, c),
    mast: c => std('mast', { map: wood, color: '#a97b48', roughness: .6 }, undefined, c),
    spar: c => std('spar', { map: wood, color: '#5a3f27', roughness: .6 }, undefined, c),
    boat: c => std('boat', { map: wood, color: '#d9d2c2', side: T.DoubleSide }, undefined, c),
    barrel: c => std('barrel', { map: wood, color: '#7d5632' }, undefined, c),
    rope: c => std('rope', { color: '#4a3b2a', roughness: 1 }, undefined, c),
    coat: c => std('coat', { color: '#1c2f4c', roughness: .9 }, undefined, c),
    skin: c => std('skin', { color: '#d9a47c' }, undefined, c),
    scarf: c => std('scarf', { color: '#d9692c' }, undefined, c),
    glass: c => std('glass', { color: '#222a33', emissive: '#ff9a44', roughness: .2 }, undefined, c),
    lamp: c => std('lamp', { color: '#ffcf8a', emissive: '#ff9d3c', emissiveIntensity: 3 }, undefined, c),
  };
  const cuts = { '': cutHull, rig: cutRig, lamp: cutLamp }, sailsG = k.parts['rig:sail']; delete k.parts['rig:sail'];
  const parts = k.meshes(group, (key, n) => recipe[key](cuts[n.includes(':') ? n.split(':')[0] : '']));
  const M_ = { hull: parts.hull.material, stern: parts.stern.material, glass: parts.glass.material, lamp: parts.lamp.material, lampC: parts['lamp:lamp'].material };

  const sailGeo = T.mergeGeometries(sailsG, false);
  const sailMat = std('sail', { map: tex.cloth, side: T.DoubleSide, roughness: .95, bumpMap: tex.cloth, bumpScale: .22 }, {
    vh: 'attribute vec4 aSail; varying vec4 vS;', vb: `vS=aSail; float br=sin(uT*.9+aSail.w*2.3)*.5+sin(uT*2.1+position.y*.35+aSail.w)*.22+sin(uT*4.6+position.z*.9+position.y*.5)*.07;
      transformed+=normal*0.+vec3(1.,0.,aSail.x<0.?-.6:0.)*aSail.z*br*.36*uBreath;`,
    fh: `varying vec4 vS;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
vec3 garment(vec2 q,float m){ // generated cloth: indigo waves, blossom, woven stripes
  vec2 p=q*vec2(12.,17.);
  if(m<.5){float w=sin(p.y*3.2+sin(p.x*1.4+ns(p)*2.)*1.6);return mix(mix(vec3(.03,.10,.26),vec3(.10,.33,.55),smoothstep(-.2,.5,w)),vec3(.93,.88,.76),smoothstep(.82,.95,w));}
  if(m<1.5){vec2 g=p*.95;g.x+=.5*mod(floor(g.y),2.);vec2 c=fract(g)-.5;float a=atan(c.y,c.x)+hs(floor(g))*6.,r=length(c);float pet=smoothstep(.03,-.03,r-.30-.11*cos(a*5.));float ctr=smoothstep(.02,-.02,r-.09);
    vec3 b=mix(vec3(.50,.12,.05),vec3(.66,.22,.09),ns(p*.7));b=mix(b,vec3(.93,.76,.55),pet);return mix(b,vec3(.55,.10,.06),ctr);}
  float s=abs(fract(p.x*.8+p.y*.22)-.5),t=abs(fract(p.x*.8-p.y*.22)-.5);return mix(mix(vec3(.05,.22,.24),vec3(.16,.44,.42),step(.25,s)),vec3(.92,.62,.26),step(.42,t));
}`,
    fm: `float ink=0.;
if(uArt>.001&&vS.x>=0.){
  vec2 q=vS.xy; vec3 a=texture2D(uArtMap,vec2((q.x-.5)*1.0+.5,q.y)).rgb; float m=floor(vS.w+.05);
  float st=uArt/.55; ink=a.g*smoothstep(0.,.04,st-a.r);
  float gr=(uArt-.45)/.55*1.35; float n=ns(q*vec2(7.,9.)+m*5.)*.45+ns(q*26.)*.1+length(q-vec2(.5,.55))*.75;
  float fl=smoothstep(0.,.07,gr-n); float tone=dot(diffuseColor.rgb,vec3(.33));
  diffuseColor.rgb=mix(diffuseColor.rgb,garment(q,m)*(.45+.75*tone),fl*.93);
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.05,.08,.16),vec3(.96,.90,.78),fl*.9),ink*.9);
}`,
    fo: `{
  vec3 kv=normalize((viewMatrix*vec4(uKey,0.)).xyz); float th=max(-dot(normal,kv),0.);
  outgoingLight+=diffuseColor.rgb*diffuseColor.rgb*vec3(1.05,.95,.78)*uKeyCol*(th*.26+.02);
  // lantern light climbs the lower sails at night
  float lift=exp(-max(vSP.y-6.,0.)/15.); outgoingLight+=diffuseColor.rgb*vec3(1.,.55,.22)*uNight*lift*(.055+.03*sin(uT*3.1+vSP.x));
}`,
  }, cutRig);
  const sailMesh = new T.Mesh(sailGeo, sailMat); sailMesh.castShadow = sailMesh.receiveShadow = true; sailMesh.name = 'rig:sail'; group.add(sailMesh); parts['rig:sail'] = sailMesh;

  const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(thin, 3));
  const tl = new T.LineSegments(tg, reveal(new T.LineBasicMaterial({ color: '#2c231a', transparent: true, opacity: .75 }), 'thin')); tl.name = 'rig:thin'; tl.material.onBeforeCompile = lineReveal(false, cutRig); tl.material.customProgramCacheKey = () => 'ship-thin'; group.add(tl);
  const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(blue, 3));
  const bl = new T.LineSegments(bg, new T.LineBasicMaterial({ color: new T.Color(.55, 1.05, 1.9), transparent: true, opacity: .55, depthWrite: false, blending: T.AdditiveBlending })); bl.material.onBeforeCompile = lineReveal(true); bl.material.customProgramCacheKey = () => 'ship-blue'; bl.name = 'blueprint'; group.add(bl);

  /* pennant and ensign */
  const flag = (w, h, at, paint, long) => { const g = new T.PlaneGeometry(w, h, 24, 4).translate(-w / 2, 0, 0); const m = new T.Mesh(g, std('flag' + long, { map: paint, side: T.DoubleSide }, { vb: `float fx=-position.x/${w.toFixed(1)}; transformed.z+=sin(fx*9.-uT*6.)*fx*${(h * .45).toFixed(2)}; transformed.y+=sin(fx*5.-uT*4.)*fx*${(h * .22).toFixed(2)}${long ? `; transformed.y*=mix(1.,.15,fx)` : ''}; vSP=vec3(0.,36.,0.);` }, cutRig)); m.name = 'rig:flag'; m.position.set(...at); m.castShadow = true; group.add(m); };
  // the wind is astern, so flags stream forward
  const stripe = canvas(256, 64, (g, w, h) => { g.fillStyle = '#d9692c'; g.fillRect(0, 0, w, h); g.fillStyle = '#16294a'; g.fillRect(0, h * .5, w, h); });
  const ens = canvas(256, 160, (g, w, h) => { g.fillStyle = '#16294a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f1a16a'; g.font = '130px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(0, h); g.scale(1, -1); g.fillText('J.', w / 2 - 6, h / 2 + 6); g.restore(); });
  flag(7.5, .8, [mx(mm, 42) + .4, 42.2, 0], stripe, true); group.children.at(-1).rotation.y = Math.PI * .96;
  flag(3.6, 2.2, [gp[0] - .1, gp[1] - 1.6, gp[2]], ens, false); group.children.at(-1).rotation.y = Math.PI * .1;

  const inRig = group.children.filter(c => c.name.startsWith('rig:')), inHull = group.children.filter(c => c !== bl && !/^(rig|lamp):/.test(c.name));
  return { group, mats: M_, lampAt, sailGeo, hullGeo: parts.hull.geometry, sparGeo: parts['rig:spar'].geometry, mastGeo: parts['rig:mast'].geometry, blueprint: bl, recipe, tex, wood, cutHull, cutRig, inRig, inHull };
}
const lineReveal = (inverse, cut = layer()) => s => {
  s.uniforms.uBuild = SU.uBuild; s.uniforms.uCut = cut;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP=position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; uniform float uBuild; uniform vec2 uCut;').replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor=vec4(diffuse,opacity); float rv=(vSP.y+5.)/47.*.82+(vSP.x+32.)/70.*.13+.025; if(${inverse ? 'rv<uBuild' : 'uBuild<.999&&rv>uBuild'}) discard; if(vSP.x<uCut.x||vSP.x>uCut.y) discard;`);
};
