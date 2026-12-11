// What the sailing ship grows into: steam, steel, then a ship that sails with its crew's agents.
// Same axes and size as ship.js, so one generation can sweep over the next from stern to bow.
import * as T from './three.vendor.min.js';
import { U, mulberry } from './sky.js';
import { Kit, std, reveal, layer, canvas, planks, hullPoint, sst } from './ship.js';

const v = x => ({ value: x }), V2 = (x, y) => new T.Vector2(x, y), TAU = Math.PI * 2;
const move = (x, y, z, ry = 0, rz = 0, rx = 0, s = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(s, s, s));

/* ---------- shared pieces ---------- */
// outline of a rounded deckhouse seen from above, as [x, z], counter-clockwise
function plan(x0, x1, hw, rf, ra, n = 6) {
  const out = [], corner = (cx, cz, r, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + i / n * Math.PI / 2; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
  corner(x1 - rf, hw - rf, rf, 0); corner(x0 + ra, hw - ra, ra, Math.PI / 2); corner(x0 + ra, -hw + ra, ra, Math.PI); corner(x1 - rf, -hw + rf, rf, Math.PI * 1.5); return out;
}
function block(k, name, pts, y0, y1, cz = 0, bev = .12) {
  const g = new T.ExtrudeGeometry(new T.Shape(pts.map(([x, z]) => V2(x, -z))), { depth: y1 - y0 - bev * 2, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 2, curveSegments: 1 });
  k.add(name, g, new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, y0 + bev, cz));
}
// a wall that follows an outline; the two edges may differ, so windows can lean
const wall = (k, name, a, b, y0, y1, cz = 0) => k.grid(name, a.length, 1, (u, t) => { const i = Math.round(u * a.length) % a.length, p = t < .5 ? a[i] : b[i]; return [p[0], t < .5 ? y0 : y1, p[1] + cz, u * 20, t]; }, true);
const railing = (k, name, pts, h = 1.0, rows = 3, r = .035) => pts.forEach((p, i) => { k.rod(name, p, [p[0], p[1] + h, p[2]], r, r, 4); if (i) for (let j = 1; j <= rows; j++) { const q = pts[i - 1]; k.rod(name, [q[0], q[1] + h * j / rows, q[2]], [p[0], p[1] + h * j / rows, p[2]], r * .8, r * .8, 4); } });
function person(k, px, py, pz, face = 1, S = 1) {
  const m = move(px, py, pz, face > 0 ? 0 : Math.PI, 0, 0, S), b = new Kit();
  b.add('coat', new T.LatheGeometry([[0, 0], [.17, 0], [.2, .75], [.33, .78], [.27, 1.2], [.29, 1.48], [.1, 1.56], [0, 1.57]].map(p => V2(...p)), 14));
  for (const z of [1, -1]) { b.rod('coat', [0, 1.42, z * .27], [.42, 1.16, z * .42], .085, .07, 7); b.rod('coat', [.42, 1.16, z * .42], [.86, 1.3, z * .5], .07, .055, 7); }
  b.add('skin', new T.SphereGeometry(.155, 14, 12), move(.02, 1.73, 0)); b.add('coat', new T.SphereGeometry(.17, 14, 8, 0, TAU, 0, 1.5), move(0, 1.76, 0)); b.add('scarf', new T.TorusGeometry(.13, .055, 8, 16), move(0, 1.57, 0, 0, 0, Math.PI / 2));
  for (const n of Object.keys(b.parts)) for (const g of b.parts[n]) { g.applyMatrix4(m); (k.parts[n] ||= []).push(g); }
}
// the same wooden wheel on every ship
function wheel(k, wx, wy) {
  k.add('wood', new T.TorusGeometry(.78, .065, 8, 28), move(wx, wy, 0, Math.PI / 2)); k.add('gold', new T.TorusGeometry(.5, .03, 6, 24), move(wx, wy, 0, Math.PI / 2));
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.rod('wood', [wx, wy, 0], [wx, wy + Math.sin(a) * 1.06, Math.cos(a) * 1.06], .04, .035, 5); }
}
const people = c => ({ coat: () => std('coat', { color: '#1c2f4c', roughness: .9 }, undefined, c), skin: () => std('skin', { color: '#d9a47c' }, undefined, c), scarf: () => std('scarf', { color: '#d9692c' }, undefined, c) });

/* ---------- smoke and steam ---------- */
function makeSmoke(vents, low) {
  const per = low ? 34 : 60, n = per * vents.length, pos = new Float32Array(n * 3), rnd = new Float32Array(n * 4), r = mulberry(5);
  vents.forEach((p, j) => { for (let i = 0; i < per; i++) { const o = j * per + i; pos.set(p, o * 3); rnd.set([i / per + r() / per, r(), r(), r()], o * 4); } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aR', new T.BufferAttribute(rnd, 4));
  const u = { uTime: U.uTime, uA: v(0), uH: v(800), uAmb: U.uAmb, uKeyCol: U.uKeyCol, uNight: v(0) };
  const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: /* glsl */`
attribute vec4 aR; uniform float uTime,uA,uH; varying vec4 vI; varying float vR;
void main(){ float l=fract(aR.x+uTime/9.); vec3 p=position; float w=l*l;
  p+=vec3(-34.*l-12.*w,11.*sqrt(l)+3.5*l,0.)+(aR.yzw-.5)*vec3(7.,5.,7.)*l+vec3(0.,sin(uTime*.8+aR.y*6.+l*5.)*1.2*l,sin(uTime*.6+l*6.)*2.2*l);
  vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=min((1.9+13.*pow(l,.8))*uH*projectionMatrix[1][1]*.5/max(-m.z,.1),700.);
  vI=vec4(l,smoothstep(0.,.05,l)*pow(1.-l,1.6)*uA,aR.zw); vR=aR.y; }`, fragmentShader: /* glsl */`
uniform vec3 uAmb,uKeyCol; uniform float uNight; varying vec4 vI; varying float vR;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){ vec2 q=gl_PointCoord-.5; float a=vR*6.28+vI.x; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; float r=length(q)*2.; float f=n(q*4.+vI.zw*20.)*.6+n(q*9.+vI.wz*30.)*.4;
  float d=smoothstep(1.,.15,r+(f-.5)*.9); if(d<.004) discard; vec3 c=(uAmb*.9+uKeyCol*.20)*mix(.42,.95,smoothstep(0.,.35,vI.x))*(.75+.5*f)+vec3(1.,.42,.12)*uNight*.5*pow(1.-vI.x,14.);
  gl_FragColor=vec4(c,d*vI.y*.34); }` });
  const m = new T.Points(g, mat); m.frustumCulled = false; m.renderOrder = 5; m.layers.enable(1); m.name = 'smoke'; return { mesh: m, u };
}

/* ---------- 1. the paddle steamer: the old hull with an engine in it ---------- */
export function makeSteamer(ship, low) {
  const cut = layer(), k = new Kit(), group = new T.Group(), thin = [], rope = [];
  const deck = x => hullPoint(x / 25, 1)[1] - 1.5, rail = x => hullPoint(x / 25, 1)[1];
  // two funnels with stays
  const funnel = (x, h, r) => {
    const y = deck(x), top = y + h, at = t => x - t * .9;                              // slight rake
    k.add('iron', new T.CylinderGeometry(r * 1.45, r * 1.6, 1.3, 28), move(x, y + .6, 0)); const tilt = Math.atan2(.9, h);
    const tube = (n, t0, t1, r0, r1) => k.add(n, new T.CylinderGeometry(r1, r0, h * (t1 - t0), 32, 1, n !== 'iron'), move(at((t0 + t1) / 2), y + h * (t0 + t1) / 2, 0, 0, tilt));
    tube('buff', 0, .66, r, r); tube('navy', .66, .97, r * 1.004, r * 1.004); for (const t of [.22, .44, .66]) tube('gold', t, t + .012, r * 1.04, r * 1.04);
    k.add('iron', new T.TorusGeometry(r * 1.02, .12, 8, 32), move(at(.97), y + h * .97, 0, 0, 0, Math.PI / 2)); k.add('iron', new T.CircleGeometry(r * .98, 28), move(at(.94), y + h * .94, 0, 0, 0, -Math.PI / 2));
    k.rod('brass', [x + r * .95, y + 2, .45], [at(.8) + r * 1.1, y + h * .8, .45], .13, .13, 8); k.add('brass', new T.CylinderGeometry(.26, .17, .6, 10), move(at(.8) + r * 1.1, y + h * .82, .45));
    for (const z of [1, -1]) for (const dx of [-4.2, 3.8]) rope.push([[at(.78), y + h * .78, z * r * .7], [x + dx, rail(x + dx), z * (hullPoint((x + dx) / 25, 1)[2] - .2)], .03]);
    return [at(1), top + .1, 0];
  };
  const vents = [funnel(4.6, 15.5, 1.18), funnel(-4.4, 15.5, 1.18)];
  // engine house, skylights and cowl vents
  block(k, 'cabin', plan(-8.2, 7.6, 2.5, .5, .5), deck(0) - .05, deck(0) + 2.25); block(k, 'trim', plan(-8.5, 7.9, 2.8, .6, .6), deck(0) + 2.2, deck(0) + 2.42, 0, .05);
  for (let i = 0; i < 9; i++) for (const z of [1, -1]) if (i !== 2 && i !== 7) { k.box('trim', -7.3 + i * 1.7, deck(0) + 1.28, z * 2.5, 1.0, 1.0, .12); k.box('win', -7.3 + i * 1.7, deck(0) + 1.28, z * 2.55, .78, .78, .1); }
  for (const [x, z] of [[-1.6, 1.7], [-1.6, -1.7], [8.9, 2.2], [8.9, -2.2]]) { const y = deck(x) + (x < 5 ? 2.3 : 0); k.rod('buff', [x, y, z], [x, y + 1.9, z], .26, .26, 12); k.add('buff', new T.SphereGeometry(.5, 16, 12, 0, TAU, 0, 1.75), move(x + .12, y + 2.05, z, 0, -1.15)); k.add('scarlet', new T.CircleGeometry(.42, 18), move(x + .36, y + 2.16, z, Math.PI / 2 - .0, 0)); }
  // paddle boxes: half-drums outside the hull, with fan-shaped vents
  const R = 5.3, cy = 3.1, zi = 5.75, zo = 8.75, N = 40, a0 = -.22, a1 = Math.PI + .22, arc = t => a0 + (a1 - a0) * t;
  for (const z of [1, -1]) {
    k.grid('drum', N, 1, (u, t) => { const a = arc(u); return [Math.cos(a) * R, cy + Math.sin(a) * R, z * (zi + (zo - zi) * t), u * 8, t]; }, z > 0);
    k.grid('drum', N, 1, (u, t) => { const a = arc(u); return [Math.cos(a) * (R - .12), cy + Math.sin(a) * (R - .12), z * (zi + (zo - zi) * t), u * 8, t]; }, z < 0);
    k.grid('drum', N, 5, (u, t) => { const a = arc(u), r = 2.0 + (R - 2.0) * t; return [Math.cos(a) * r, cy + Math.sin(a) * r, z * zo, u * 6, t]; }, z > 0);
    for (const r of [R, 2.0]) for (let i = 0; i < N; i++) { const a = arc(i / N), b = arc((i + 1) / N); k.rod('gold', [Math.cos(a) * r, cy + Math.sin(a) * r, z * (zo + .03)], [Math.cos(b) * r, cy + Math.sin(b) * r, z * (zo + .03)], .11, .11, 6); }
    for (let i = 1; i < 14; i++) { const a = arc(i / 14); k.rod('gold', [Math.cos(a) * 2.25, cy + Math.sin(a) * 2.25, z * (zo + .05)], [Math.cos(a) * 4.75, cy + Math.sin(a) * 4.75, z * (zo + .05)], .05, .11, 5); }
    k.add('gold', new T.CylinderGeometry(1.25, 1.25, .14, 32), move(0, cy + .2, z * (zo + .06), 0, 0, Math.PI / 2)); k.add('navy', new T.CylinderGeometry(1.05, 1.05, .2, 32), move(0, cy + .2, z * (zo + .06), 0, 0, Math.PI / 2)); k.add('gold', new T.SphereGeometry(.36, 16, 12), move(0, cy + .2, z * (zo + .14)));
    // sponson decks that carry the boxes
    for (const d of [1, -1]) k.grid('trim', 10, 1, (u, t) => { const x = d * (R - .4 + u * 6.2), w = (zo - zi) * Math.pow(1 - u, .7); const h = hullPoint(x / 25, .86); return [x, 3.35, z * (h[2] + w * t * .98), u, t]; }, (z > 0) !== (d > 0));
  }
  // bridge between the paddle boxes
  const by = cy + R + .05; k.box('deckw', -.2, by, 0, 2.6, .16, zo * 2 - .6); for (const x of [-1.5, 1.1]) railing(k, 'gold', Array.from({ length: 13 }, (_, i) => [x, by + .08, (i / 12 * 2 - 1) * (zo - .35)]), 1.0, 2, .04);
  k.box('cabin', -.2, by + 1.15, 0, 2.2, 2.2, 3.4); k.box('win', -.2, by + 1.5, 0, 2.26, .9, 2.9); k.box('trim', -.2, by + 2.32, 0, 2.8, .14, 4.0);
  // pole masts with the sails furled
  for (const m of [{ x: 13.5, top: 31, r: .44, y: [16.5, 23.5], w: [8.2, 6.2] }, { x: -13.8, top: 28, r: .40, y: [15.5, 21.8], w: [6.8, 5.2] }]) {
    k.rod('mast', [m.x, -2, 0], [m.x - .5, 17.5, 0], m.r, m.r * .8, 14); k.rod('spar', [m.x - .1, 16, 0], [m.x - .9, m.top, 0], m.r * .62, m.r * .2, 12); k.add('gold', new T.SphereGeometry(.17, 10, 8), move(m.x - .9, m.top + .1, 0));
    m.y.forEach((y, i) => { const X = m.x - .25, w = m.w[i]; for (const z of [1, -1]) k.rod('spar', [X + .5, y, 0], [X + .5, y, z * w], .22, .10, 10);
      for (let j = 0; j < 26; j++) { const a = j / 13 - 1, b = (j + 1) / 13 - 1, q = t => .34 * Math.pow(1 - Math.abs(t), .35) * (j % 2 ? .82 : 1.06) + .05; k.rod('furl', [X + .62, y + .2, a * w * .93], [X + .62, y + .2, b * w * .93], q(a), q(b), 9); }
      for (const z of [1, -1]) rope.push([[X, y + 3.4, 0], [X + .5, y + .1, z * w * .95], .028], [[X + .5, y, z * w], [m.x - (m.x > 0 ? 12 : 8), rail(m.x - 10), z * 4.6], .026]); });
    for (const z of [1, -1]) for (let i = 0; i < 5; i++) { const x = m.x + .6 - i * 1.0, p = hullPoint(x / 25, 1), foot = [x, p[1] - .1, z * (p[2] + .2)], head = [m.x - .4, 17, z * .35]; rope.push([foot, head, .045]);
      if (i) for (let q = 1; q < 14; q++) { const t = q / 14, p2 = hullPoint((x + 1) / 25, 1), f2 = [x + 1, p2[1] - .1, z * (p2[2] + .2)]; thin.push(...foot.map((c, j) => c + (head[j] - c) * t), ...f2.map((c, j) => c + (head[j] - c) * t)); } }
  }
  k.rod('mast', [23, 5.9, 0], [35.5, 10.2, 0], .42, .2, 12); for (const [a, b, r] of [[[13, 17.2, 0], [29.5, 8.2, 0], .05], [[12.7, 24, 0], [35.2, 10.1, 0], .045], [[35.2, 10.1, 0], [26.4, 2.4, 0], .04], [[12.6, 30.5, 0], [-14.6, 27.6, 0], .03], [[-14.5, 27.4, 0], [-25.4, 7.2, 0], .04]]) rope.push([a, b, r]);
  // signal flags dressed along the triatic stay
  for (let i = 0; i < 15; i++) { const t = (i + .7) / 15.5, x = 12.6 - 27.2 * t, y = 30.5 - 2.9 * t - Math.sin(Math.PI * t) * .4; k.add(['furl', 'scarlet', 'navy'][i % 3], new T.PlaneGeometry(1.05, .8), move(x, y - .48, 0, 0, 0)); }
  for (const [a, b, r] of rope) k.rod('rope', a, b, r, r, 5);

  const { recipe } = ship, c = cut, simple = (key, o) => () => std(key, o, undefined, c);
  const mats = { ...Object.fromEntries(['cabin', 'trim', 'mast', 'spar', 'rope', 'gold', 'deckw'].map(n => [n, () => recipe[n](c)])),
    iron: simple('iron', { color: '#15191f', roughness: .5, metalness: .4 }), buff: simple('buff', { color: '#c65f26', roughness: .5, metalness: .05, side: T.DoubleSide }), navy: simple('navy', { color: '#132238', roughness: .45, metalness: .1, side: T.DoubleSide }),
    brass: simple('brass', { color: '#d0a050', roughness: .28, metalness: .75 }), scarlet: simple('scarlet', { color: '#a8431d', roughness: .7, side: T.DoubleSide }), drum: simple('drum', { map: ship.wood, color: '#22344d', roughness: .6, side: T.DoubleSide }),
    furl: simple('furl', { color: '#d8ccb0', roughness: .95, side: T.DoubleSide }), win: simple('win', { color: '#1c242c', emissive: '#ff9a44', roughness: .25 }) };
  const parts = k.meshes(group, key => mats[key]());
  const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(thin, 3)); const tl = new T.LineSegments(tg, new T.LineBasicMaterial({ color: '#2c231a', transparent: true, opacity: .7 })); group.add(tl);
  // the wheels themselves turn
  const w = new Kit(); for (const z of [1, -1]) { const z0 = z * 6.15, z1 = z * 8.45; for (const q of [z0, (z0 + z1) / 2, z1]) { w.add('a', new T.TorusGeometry(4.5, .10, 6, 40), move(0, 0, q)); w.add('a', new T.TorusGeometry(2.6, .08, 6, 32), move(0, 0, q)); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; w.rod('a', [0, 0, q], [Math.cos(a) * 4.6, Math.sin(a) * 4.6, q], .07, .07, 5); } }
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; w.add('b', new T.BoxGeometry(.95, .10, 2.5), new T.Matrix4().makeRotationZ(a).multiply(move(4.25, 0, (z0 + z1) / 2))); } w.rod('a', [0, 0, z * 5], [0, 0, z * 8.6], .28, .28, 10); }
  const spin = new T.Group(); spin.position.set(0, cy, 0); spin.add(new T.Mesh(w.merged('a'), std('wheelA', { color: '#7c2c1a', roughness: .6 }, { vb: 'vSP=vec3(0.,3.,0.);' }, c)), new T.Mesh(w.merged('b'), std('wheelB', { color: '#a8542c', roughness: .7 }, { vb: 'vSP=vec3(0.,3.,0.);' }, c))); spin.children.forEach(m => { m.castShadow = m.receiveShadow = true; }); group.add(spin);
  const smoke = makeSmoke(vents, low); group.add(smoke.mesh);
  return { group, cut, smoke, glows: [[parts.win.material, 2.1]], update(dt, sp, a, night) { spin.rotation.z -= dt * sp * .22; smoke.u.uA.value = a; smoke.u.uNight.value = night; smoke.mesh.visible = a > .01; } };
}

/* ---------- 2. the research vessel ---------- */
const deckM = s => 5.3 + 3.1 * sst(.10, .34, s) + .9 * Math.pow(Math.max(0, s), 3);
function hullM(s, t) {
  const top = deckM(s), kl = -3.9 + (s < -.6 ? 2.9 * Math.pow((-s - .6) / .4, 1.6) : 0), y = kl + (top - kl) * t;
  const half = 6.1 * (s > .12 ? Math.pow(Math.max(0, 1 - Math.pow((s - .12) / .88, 2.15)), .72) : 1 - .06 * Math.pow((.12 - s) / 1.12, 2));
  const n = .16 + 1.15 * sst(.3, 1, s), q = Math.min(1, (y - kl) / (6.2 - kl)), w = half * Math.pow(Math.sin(Math.min(1, q / .52) * Math.PI / 2), n) * (1 - .22 * sst(.35, 1, s) * (1 - Math.min(1, q)));
  return [25 * s + (s > 0 ? Math.pow(s, 5) * (-2.0 + 7.4 * Math.pow(Math.max(0, (y + 3.9) / 13.2), 1.15)) : -.6 * Math.pow(-s, 8) * (1 - t)), y, Math.max(w, .05)];
}
const VW = 14, vOf = y => (10 - y) / VW;                         // texture height
function paintM(glow) {
  return canvas(2048, 1024, (g, w, h) => {
    const Y = y => vOf(y) * h; g.fillStyle = glow ? '#000' : '#16345a'; g.fillRect(0, 0, w, h);
    if (!glow) {
      const r = mulberry(21); for (let i = 0; i < 46; i++) for (let j = 0; j < 7; j++) { g.fillStyle = r() > .5 ? `rgba(255,255,255,${r() * .022})` : `rgba(0,0,0,${r() * .06})`; g.fillRect(i * w / 46, j * h / 7, w / 46, h / 7); }
      g.fillStyle = 'rgba(4,10,20,.30)'; for (let i = 0; i < 46; i++) g.fillRect(i * w / 46, 0, 1, h); for (let j = 1; j < 7; j++) g.fillRect(0, j * h / 7, w, 1);
      g.fillStyle = '#8f3f26'; g.fillRect(0, Y(.35), w, h); g.fillStyle = '#eee9dd'; g.fillRect(0, Y(.62), w, Y(.35) - Y(.62));
      g.save(); g.beginPath(); g.rect(0, 0, w, Y(.62)); g.clip(); for (const [x, ww, col] of [[.775, .030, '#d9692c'], [.815, .008, '#eee9dd']]) { g.fillStyle = col; g.beginPath(); g.moveTo(w * x, Y(.6)); g.lineTo(w * (x + ww), Y(.6)); g.lineTo(w * (x + ww + .05), 0); g.lineTo(w * (x + .05), 0); g.fill(); } g.restore();
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(20,14,10,${r() * .10})`; g.fillRect(r() * w, Y(5 - r() * 3), 1 + r() * 2, 40 + r() * 120); }
    }
    for (let i = 0; i < 21; i++) { const x = w * (.50 + i * .0205), y = Y(i > 4 ? 5.1 : 3.6); if (i > 12 && i < 17) continue; if (!glow) { g.fillStyle = '#c9ccc9'; g.beginPath(); g.arc(x, y, 11, 0, TAU); g.fill(); } g.fillStyle = glow ? '#ffb765' : '#0f1721'; g.beginPath(); g.ellipse(x, y, 6, 8, 0, 0, TAU); g.fill(); }
  });
}
export function makeModern(ship) {
  const cut = layer(), k = new Kit(), group = new T.Group(), S = []; for (let i = 0; i <= 84; i++) { const u = i / 84 * 2 - 1; S.push(Math.sin(u * Math.PI / 2) * .4 + u * .6); }
  const at = (u, t) => hullM(S[Math.round(u * 84)], t), dk = s => deckM(s) - 1.15;
  for (const z of [1, -1]) {
    k.grid('steel', 84, 26, (u, t) => { const p = at(u, t); return [p[0], p[1], z * p[2], (S[Math.round(u * 84)] + 1) / 2, vOf(p[1])]; }, z < 0);
    k.grid('white', 84, 1, (u, t) => { const p = at(u, 1 - t * .13); return [p[0] - (u > .97 ? .3 : 0), p[1], z * Math.max(.02, p[2] - .16), u, t]; }, z < 0);
    for (let i = 0; i < 84; i++) { const a = hullM(S[i], 1), b = hullM(S[i + 1], 1); k.rod('white', [a[0], a[1], z * a[2]], [b[0], b[1], z * b[2]], .11, .11, 6); }
    k.grid('rubber', 60, 4, (u, t) => { const s = -.99 + u * 1.5, yy = 2.3, tt = (yy - hullM(s, 0)[1]) / (hullM(s, 1)[1] - hullM(s, 0)[1]), p = hullM(s, tt), a = t * Math.PI; return [p[0], yy - Math.cos(a) * .2, z * (p[2] + Math.sin(a) * .2), u, t]; }, z < 0);
  }
  k.grid('steel', 12, 16, (u, t) => { const p = hullM(-1, t); return [p[0], p[1], (u * 2 - 1) * p[2], .01 + u * .02, vOf(p[1])]; }, false);
  const deckG = (n, s0, s1, y) => k.grid(n, 40, 6, (u, q) => { const s = s0 + (s1 - s0) * u, yy = y(s), p = hullM(s, (yy - hullM(s, 0)[1]) / (hullM(s, 1)[1] - hullM(s, 0)[1])), z = (q * 2 - 1) * Math.max(.04, p[2] - .12); return [p[0], yy, z, p[0] / 9, z / 9]; }, true);
  deckG('deck', -.995, .16, () => 4.15); deckG('green', .14, .975, dk);

  // superstructure in tiers
  const tiers = [[-4.6, 10.6, 5.35, 4.1, 7.7], [-3.6, 11.6, 5.0, 7.7, 10.5], [-1.6, 11.6, 4.5, 10.5, 13.1]];
  tiers.forEach(([x0, x1, hw, y0, y1], i) => { block(k, 'white', plan(x0, x1, hw, 1.4, .5), y0, y1); block(k, 'white', plan(x0 - .5, x1 + .35, hw + .42, 1.6, .7), y1 - .12, y1 + .06, 0, .03);
    const n = Math.floor((x1 - x0 - 3) / 1.75); for (let j = 0; j < n; j++) for (const z of [1, -1]) { const x = x0 + 1.5 + j * 1.75; if (i === 0) k.add('win', new T.CylinderGeometry(.34, .34, .1, 18), move(x, y0 + 2.2, z * (hw + .01), 0, 0, Math.PI / 2)); else { k.box('win', x, y0 + 1.55, z * (hw + .01), 1.05, .95, .08); k.box('frame', x, y0 + 1.55, z * (hw - .02), 1.22, 1.12, .08); } }
    if (i) for (let j = -2; j <= 2; j++) { k.box('win', x1 + .01, y0 + 1.55, j * 1.35, .08, .95, .98); k.box('frame', x1 - .02, y0 + 1.55, j * 1.35, .08, 1.12, 1.15); }
    const p = plan(x0 - .42, x1 + .25, hw + .34, 1.6, .7, 4).map(([x, z]) => [x, y1 + .05, z]); railing(k, 'white', [...p, p[0]], .95, 3, .03);
  });
  for (const z of [1, -1]) k.box('door', -4.66, 5.3, z * 2.6, .1, 2.1, 1.0);
  // bridge: one band of glass that leans forward, with open wings
  const b0 = plan(2.4, 11.6, 4.7, 2.0, .6, 8), b1 = plan(2.2, 12.5, 5.2, 2.1, .6, 8); block(k, 'white', b0, 13.1, 14.35); wall(k, 'win', b0, b1, 14.3, 15.75);
  b0.forEach((p, i) => { if (i % 3 === 0) k.rod('white', [p[0] * 1.002, 14.3, p[1] * 1.006], [b1[i][0] * 1.002, 15.75, b1[i][1] * 1.006], .075, .075, 5); });
  for (let x = 4; x < 10; x += 1.6) for (const z of [1, -1]) k.rod('white', [x, 14.3, z * 4.73], [x, 15.75, z * 5.23], .075, .075, 5); for (let z = -2.7; z <= 2.8; z += 1.35) { k.rod('white', [11.62, 14.3, z], [12.53, 15.75, z], .075, .075, 5); }
  block(k, 'white', plan(1.5, 13.2, 5.6, 2.3, .8), 15.75, 16.35, 0, .16); block(k, 'orange', plan(1.46, 13.25, 5.64, 2.3, .8), 15.93, 16.08, 0, .02);
  for (const z of [1, -1]) { k.box('white', 8, 13.3, z * 6.3, 3.0, .18, 3.0); railing(k, 'white', [[6.5, 13.4, z * 5], [6.5, 13.4, z * 7.7], [9.5, 13.4, z * 7.7], [9.5, 13.4, z * 5]], 1.1, 3, .04); k.rod('white', [8, 10.6, z * 4.4], [8, 13.2, z * 7.2], .12, .12, 6); }
  // mast, radars, domes
  k.rod('white', [5.6, 16.3, 0], [4.9, 24.5, 0], .72, .34, 14); for (const z of [1, -1]) k.rod('white', [3.2, 16.3, z * 1.5], [5.0, 22.8, 0], .16, .12, 8);
  k.rod('white', [5.1, 20.2, -3.4], [5.1, 20.2, 3.4], .1, .1, 8); k.rod('white', [5, 22.6, -2.2], [5, 22.6, 2.2], .08, .08, 8); k.box('white', 6.4, 18.6, 0, 2.2, .14, 1.3); k.box('white', 6.1, 21.4, 0, 1.8, .14, 1.2);
  for (const [x, y, z, r] of [[2.9, 17.9, 3.4, 1.15], [2.9, 17.9, -3.4, 1.15], [9.4, 17.2, -3.1, .6]]) { k.rod('white', [x, 16.3, z], [x, y - r * .6, z], r * .4, r * .4, 10); k.add('dome', new T.SphereGeometry(r, 28, 20), move(x, y, z)); }
  for (const [z, h] of [[3.2, 3.2], [-3.2, 2.6], [1.7, 1.8], [-1.6, 2.2]]) k.rod('frame', [5.1, z > 2 || z < -2 ? 20.2 : 22.6, z], [5.1, (z > 2 || z < -2 ? 20.2 : 22.6) + h, z], .03, .02, 4); k.rod('frame', [4.9, 24.5, 0], [4.9, 27, 0], .04, .02, 4);
  // two slim funnels and the enclosed boats
  for (const z of [1, -1]) { block(k, 'orange', plan(-3.0, .1, .95, .9, .6), 13.0, 16.4, z * 2.9); block(k, 'navy', plan(-3.04, .14, .98, .9, .6), 15.3, 16.5, z * 2.9); for (const x of [-2.2, -1.3]) k.rod('dark', [x, 16.4, z * 2.9], [x - .4, 17.3, z * 2.9], .2, .2, 10);
    k.add('orange', new T.CapsuleGeometry(.82, 3.0, 8, 18), move(2.4, 9.5, z * 6.15, 0, Math.PI / 2)); k.box('win', 3.6, 9.95, z * 6.5, .7, .34, .9); for (const x of [.6, 4.2]) { k.rod('white', [x, 8, z * 5.1], [x, 11.1, z * 5.4], .13, .13, 8); k.rod('white', [x, 11.1, z * 5.4], [x, 10.4, z * 6.2], .1, .1, 8); } }
  // working deck: A-frame, crane, lab containers, vehicle on its cradle
  for (const z of [1, -1]) { k.rod('orange', [-22.6, 4.1, z * 4.3], [-25.6, 13.0, z * 3.6], .42, .34, 10); k.rod('steelg', [-18.8, 4.2, z * 4.3], [-24.0, 8.6, z * 4.0], .2, .13, 8); } k.rod('orange', [-25.6, 13.0, -3.8], [-25.6, 13.0, 3.8], .4, .4, 10); k.add('dark', new T.CylinderGeometry(.55, .55, .4, 18), move(-25.6, 12.2, 1.6, 0, 0, Math.PI / 2));
  k.add('white', new T.CylinderGeometry(.75, .9, 5.2, 18), move(-8.2, 6.7, 4.1)); k.box('orange', -8.2, 9.7, 4.1, 1.7, 1.2, 1.5); k.rod('orange', [-8.0, 10, 4.1], [-19.6, 12.6, 3.0], .42, .22, 8); k.rod('steelg', [-9, 9.4, 4.1], [-13.5, 10.9, 3.6], .15, .1, 8); k.rod('rope', [-19.6, 12.5, 3.0], [-19.6, 8.2, 3.0], .035, .035, 4); k.box('dark', -19.6, 8.0, 3.0, .25, .5, .25);
  const crate = (n, x, y, z, w) => { k.box(n, x, y, z, w, 2.5, 2.35); for (let i = 0; i < w / .42; i++) for (const s of [1, -1]) k.box(n, x - w / 2 + .21 + i * .42, y, z + s * 1.19, .2, 2.3, .07); }; crate('crateW', -9.1, 5.45, -3.5, 6.1); crate('orange', -9.1, 8.0, -3.5, 6.1); crate('navy', -15.6, 5.45, -3.6, 4.2);
  k.add('orange', new T.CapsuleGeometry(.62, 4.0, 10, 20), move(-15.2, 5.6, 1.2, 0, Math.PI / 2)); k.box('dark', -17.3, 5.6, 1.2, .5, 1.9, .1); k.box('dark', -17.3, 5.6, 1.2, .5, .1, 1.9); for (const x of [-13.8, -16.4]) k.box('steelg', x, 4.7, 1.2, .3, 1.0, 1.5); k.add('win', new T.SphereGeometry(.3, 12, 10), move(-12.75, 5.65, 1.2));
  k.add('steelg', new T.CylinderGeometry(.95, .95, 2.0, 22), move(-20.4, 5.3, 0, 0, 0, Math.PI / 2)); for (const z of [1.1, -1.1]) k.add('orange', new T.CylinderGeometry(1.2, 1.2, .12, 26), move(-20.4, 5.3, z, 0, 0, Math.PI / 2));
  // foredeck
  for (const z of [1.1, -1.1]) k.add('steelg', new T.CylinderGeometry(.55, .55, 1.1, 18), move(17.6, 8.3, z, 0, 0, Math.PI / 2)); k.rod('white', [20.6, 7.8, 0], [20.4, 13, 0], .16, .08, 8); block(k, 'white', plan(13.4, 15.2, 1.2, .3, .3), 7.6, 8.5);
  for (let i = 0; i < 5; i++) for (const z of [1, -1]) k.add('dark', new T.CylinderGeometry(.16, .16, .55, 10), move(-22 + i * 2.6, 4.45, z * 5.3));
  person(k, 8.2, 13.4, 7.1, 1); person(k, -19.3, 4.16, 1.6, 1);

  const c = cut, m = (key, o) => () => std(key, o, undefined, c), wood = canvas(1024, 1024, (g, w, h) => planks(g, w, h, '#9a8362', 30, mulberry(12), .12, 'rgba(25,20,14,.6)'));
  const mats = { ...people(c), steel: m('steelM', { map: paintM(false), emissiveMap: paintM(true), emissive: '#ffffff', roughness: .38, metalness: .15 }), white: m('white', { color: '#e9e6de', roughness: .45, side: T.DoubleSide }), rubber: m('rubber', { color: '#171b20', roughness: .9 }), deck: m('deckM', { map: wood, roughness: .9 }), green: m('green', { color: '#4d5f63', roughness: .85 }),
    win: m('win', { color: '#152230', emissive: '#ffb063', roughness: .12, metalness: .2, side: T.DoubleSide }), frame: m('frame', { color: '#9aa3a8', roughness: .5 }), door: m('door', { color: '#7f8a90', roughness: .6 }), orange: m('orange', { color: '#d2622a', roughness: .5 }), navy: m('navyM', { color: '#16345a', roughness: .45 }), dome: m('dome', { color: '#f4f2ec', roughness: .35 }), dark: m('darkM', { color: '#1d2226', roughness: .7 }), steelg: m('steelg', { color: '#8d969a', roughness: .5, metalness: .4 }), crateW: m('crateW', { color: '#d9dad5', roughness: .6 }), rope: m('ropeM', { color: '#33383b' }) };
  const parts = k.meshes(group, key => mats[key]());
  const radars = [[6.9, 19.05, 3.4], [6.5, 21.8, 2.4]].map(([x, y, w]) => { const g = new Kit(); g.rod('a', [0, -.5, 0], [0, 0, 0], .16, .16, 8); g.box('a', 0, .12, 0, .28, .26, w); const q = new T.Mesh(g.merged('a'), std('radar', { color: '#eceae4', roughness: .4 }, { vb: 'vSP=vec3(6.5,20.,0.);' }, c)); q.position.set(x, y, 0); q.castShadow = true; group.add(q); return q; });
  return { group, cut, sources: [[parts.steel.geometry, .34], [parts.white.geometry, .40], [parts.orange.geometry, .16], [parts.dome.geometry, .10]], glows: [[parts.win.material, 1.9], [parts.steel.material, 2.0]], update(dt, sp, a) { radars[0].rotation.y += dt * 1.5; radars[1].rotation.y -= dt * 2.1; } };
}

/* ---------- 3. the future ship: wings trimmed by agents, a person at the centre ---------- */
export const HELM = [-17.4, 5.12, 0];                                // where the person stands
const deckF = s => 5.0 + .55 * Math.pow(Math.abs(s), 2.4) + .7 * Math.pow(Math.max(0, s), 4);
function hullF(s, t) {
  const top = deckF(s), kl = -3.4 + (s < -.55 ? 3.0 * Math.pow((-s - .55) / .45, 1.5) : 0), y = kl + (top - kl) * t;
  const half = 3.5 * (s > -.1 ? Math.pow(Math.max(0, 1 - Math.pow((s + .1) / 1.1, 2.3)), .9) : 1 - .30 * Math.pow((-.1 - s) / .9, 2));
  return [26 * s + (s > 0 ? Math.pow(s, 5) * (6.2 - 5.6 * Math.pow(t, 1.4)) : -1.2 * Math.pow(-s, 6) * (1 - t)), y, Math.max(.04, half * Math.pow(Math.sin(Math.min(1, t / .62) * Math.PI / 2), .5 + .4 * sst(.3, 1, s)) * (1 - .20 * sst(.6, 1, t)))];
}
const AMA = { x: -7.5, z: 9.3, L: 14.5 };
function ama(s, t) { const top = 3.5 + .5 * Math.max(0, s), kl = -1.7 + 1.2 * Math.pow(Math.abs(s), 4), y = kl + (top - kl) * t, w = 1.05 * Math.pow(1 - Math.pow(Math.abs(s), 2.4), .8) * Math.pow(Math.sin(Math.min(1, t / .6) * Math.PI / 2), .6) * (1 - .35 * sst(.55, 1, t)); return [AMA.x + AMA.L * s + (s > 0 ? Math.pow(s, 4) * 2.2 * (1 - t) : 0), y, Math.max(.03, w)]; }
const foil = X => 5 * (.2969 * Math.sqrt(X) - .126 * X - .3516 * X * X + .2843 * X ** 3 - .1036 * X ** 4);
function wingTexture() {
  return canvas(1024, 2048, (g, w, h) => {                           // u around the section from the trailing edge, v from foot to tip
    g.fillStyle = '#eceae4'; g.fillRect(0, 0, w, h); const r = mulberry(61);
    for (const side of [0, 1]) { const X = t => side ? w * (1 - t) : w * t;
      for (let j = 0; j < 30; j++) { const y0 = h * (.06 + j * .0255), hh = h * .0225; for (let i = 0; i < 5; i++) { const a = .115 + i * .058, b = a + .053; g.fillStyle = `rgb(${18 + r() * 10 | 0},${34 + r() * 14 | 0},${62 + r() * 22 | 0})`; g.fillRect(Math.min(X(a), X(b)), y0, Math.abs(X(b) - X(a)), hh); } }
      g.fillStyle = 'rgba(40,56,76,.30)'; for (const a of [.095, .42]) g.fillRect(X(a), 0, 2, h); }
    g.fillStyle = 'rgba(40,56,76,.28)'; for (let j = 1; j < 12; j++) g.fillRect(0, j * h / 12, w, 2); g.fillStyle = '#d9692c'; g.fillRect(0, h * .895, w, h * .018);
  });
}
export function makeFuture(ship, low) {
  const cut = layer(), k = new Kit(), group = new T.Group(), N = 90, S = []; for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1; S.push(Math.sin(u * Math.PI / 2) * .5 + u * .5); } const at = (f, u, t) => f(S[Math.round(u * N)], t);
  const strip = (f, t, out, cz, w, side) => k.grid('seam', N, 1, (u, q) => { const p = at(f, u, t), b = at(f, u, t - .02), z = side * (p[2] + out); return [p[0], p[1] + (q - .5) * w, cz + z, u, q]; }, side < 0);
  for (const z of [1, -1]) {
    k.grid('pearl', N, 24, (u, t) => { const p = at(hullF, u, t); return [p[0], p[1], z * p[2], u, t]; }, z < 0); k.grid('under', N, 4, (u, t) => { const p = at(hullF, u, t * .46); return [p[0], p[1], z * (p[2] + .025), u, t]; }, z < 0); strip(hullF, .74, .03, 0, .10, z);
    for (const e of [1, -1]) { k.grid('pearl', N, 14, (u, t) => { const p = at(ama, u, t); return [p[0], p[1], z * AMA.z + e * p[2], u, t]; }, e < 0); k.grid('under', N, 4, (u, t) => { const p = at(ama, u, t * .36); return [p[0], p[1], z * AMA.z + e * (p[2] + .02), u, t]; }, e < 0); }
    k.grid('pearl', N, 2, (u, t) => { const p = at(ama, u, 1); return [p[0], p[1] + .1 * Math.sin(t * Math.PI), z * AMA.z + (t * 2 - 1) * p[2], u, t]; }, true); strip(ama, .78, .03, z * AMA.z, .08, z);
  }
  // transom, slightly hollow, with a step down to the water
  k.grid('pearl', 14, 18, (u, t) => { const p = hullF(-1, t); return [p[0] + .5 * Math.sin(Math.PI * u) * (1 - t * .6), p[1] + .08 * Math.sin(Math.PI * u) * t, (u * 2 - 1) * p[2], u, t]; }, false);
  // main deck
  k.grid('teak', N, 8, (u, q) => { const p = at(hullF, u, 1), z = (q * 2 - 1) * p[2]; return [p[0], p[1] + .08 * (1 - (q * 2 - 1) ** 2), z, p[0] / 7, z / 7]; }, true);
  // wing that joins the three hulls
  k.grid('pearl', 48, 44, (u, q) => { const z = (q * 2 - 1) * AMA.z, e = Math.abs(q * 2 - 1), c = 25 - 8.5 * Math.pow(e, .7), x1 = 6.2 - 5.2 * Math.pow(e, .8), X = .5 + .5 * Math.cos(u * TAU), th = .105 * (1 - .3 * e) * c * foil(1 - X) * .5; return [x1 - c * (1 - X), 4.25 - .85 * e * e + (u < .5 ? th : -th * .6), z, u, q]; }, false);
  for (const z of [1, -1]) k.grid('seam', 30, 1, (u, q) => { const e = .42 + u * .5, c = 25 - 8.5 * Math.pow(e, .7), x1 = 6.2 - 5.2 * Math.pow(e, .8); return [x1 - .1 + q * .16, 4.32 - .85 * e * e + .02, z * e * AMA.z, u, q]; }, z > 0);
  // teardrop deckhouse with a single sweep of glass
  const X0 = 16.2, X1 = -11.6, prof = t => Math.pow(Math.max(0, t), .62) * Math.pow(Math.max(0, 1 - t), .85) / .392, body = (t, a, off = 0) => { const f = prof(t), w = 3.15 * Math.pow(f, .8) + off, h = 4.3 * f + off; return [X0 + (X1 - X0) * t - 0, 4.75 + Math.pow(Math.abs(Math.sin(a)), .8) * h, Math.cos(a) * Math.pow(Math.abs(Math.cos(a)), -.25) * w]; };
  k.grid('pearl', 60, 30, (u, q) => { const t = .0015 + u * .997, p = body(t, Math.PI * q); return [p[0], p[1], p[2], u, q]; }, true);
  k.grid('canopy', 46, 26, (u, q) => { const t = .035 + u * (.60 + .10 * Math.sin(Math.PI * q)), m = .5 - .5 * Math.cos(Math.PI * Math.min(1, u * 1.25)), lo = .17 + .03 * m, p = body(t, Math.PI * (lo + (1 - 2 * lo) * q), .045); return [p[0], p[1], p[2], u, q]; }, true);
  for (const a of [.36, .5, .64]) k.grid('pearl', 40, 1, (u, q) => { const p = body(.03 + u * .66, Math.PI * (a + (q - .5) * .012), .075); return [p[0], p[1], p[2], u, q]; }, true);
  // helm: an open platform aft, the old wheel, and rings of light around the person
  const [hx, hy] = HELM; k.add('pearl', new T.CylinderGeometry(3.5, 3.15, .34, 64), move(hx, hy - .22, 0)); k.add('teak', new T.CylinderGeometry(3.3, 3.3, .04, 64), move(hx, hy - .03, 0));
  k.box('pearl', hx + 1.5, hy + .55, 0, .34, 1.1, .5, 0, -.12); wheel(k, hx + 1.25, hy + 1.2); person(k, hx, hy, 0, 1, 1.12);
  const arc = []; for (let i = 0; i <= 18; i++) { const a = Math.PI * (.62 + i / 18 * .76); arc.push([hx + Math.cos(a) * 3.35, hy - .03, Math.sin(a) * 3.35]); } arc.forEach((p, i) => { if (i) k.rod('chrome', [arc[i - 1][0], arc[i - 1][1] + 1.0, arc[i - 1][2]], [p[0], p[1] + 1.0, p[2]], .05, .05, 8); if (i % 3 === 0) k.rod('chrome', p, [p[0], p[1] + 1.0, p[2]], .035, .035, 6); });
  // stern sweep that carries the old lantern
  for (const z of [1, -1]) k.grid('pearl', 20, 8, (u, q) => { const t = u, a = q * TAU, r = .34 - .20 * t; return [-22.6 - 3.8 * t + Math.cos(a) * r * .8, 5.0 + 2.6 * Math.pow(t, 1.6) + Math.cos(a) * r * .6, z * (2.0 * (1 - Math.pow(t, 1.5))) + Math.sin(a) * r, u, q]; }, false);

  const c = cut, m = (key, o, x) => () => std(key, o, x, c), teak = ship.tex.deck;
  const pulse = /* glsl */`float q=fract(uv0.x*2.-uT*.16); outgoingLight+=vec3(1.,.56,.24)*(.30+1.5*pow(q,7.))*(.25+uNight*.9)+vec3(.25,.75,1.2)*pow(1.-q,9.)*(.2+uNight*.5);`;
  const mats = { ...people(c), pearl: m('pearl', { color: '#e9e8e4', roughness: .26, metalness: .08, side: T.DoubleSide }), under: m('under', { color: '#13263f', roughness: .3, metalness: .2, side: T.DoubleSide }), teak: m('teak', { map: teak, roughness: .8 }), canopy: m('canopy', { color: '#0c1826', emissive: '#ff9c4d', roughness: .06, metalness: .55, side: T.DoubleSide }),
    seam: m('seam', { color: '#10151c', roughness: .4, side: T.DoubleSide }, { vh: 'varying vec2 uv0;', vb: 'uv0=uv;', fh: 'varying vec2 uv0;', fo: pulse }), chrome: m('chrome', { color: '#cfd4d8', roughness: .2, metalness: .8 }), wood: m('wood', { map: ship.wood, color: '#5a3b22', roughness: .5 }), gold: m('goldF', { color: '#c6914a', roughness: .3, metalness: .6 }) };
  const parts = k.meshes(group, key => mats[key]());

  // three rigid wing sails, where the three masts stood
  const tex = wingTexture(), wings = [], wingGeo = [];
  for (const [i, w] of [{ x: 10.6, y: 7.2, h: 27, c: 7.6 }, { x: -.6, y: 8.6, h: 31, c: 8.6 }, { x: -10.6, y: 6.0, h: 23.5, c: 6.6 }].entries()) {
    const q = new Kit(), nu = low ? 30 : 44, nv = low ? 18 : 28, chord = t => w.c * (1 - .50 * Math.pow(t, 1.9)) * (t > .94 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - .94) / .062, 2))) * .75 + .25 : 1);
    const sec = (u, t, x0, x1, tk) => { const ch = chord(t), X = .5 + .5 * Math.cos(u * TAU), z = (u < .5 ? 1 : -1) * tk * foil(1 - X) * ch * (x1 - x0); return [(x0 + (x1 - x0) * X) * ch - .30 * ch + .9 * t * t * 1.4, t * w.h, z, u, t]; };
    // X = 1 is the trailing edge here; the nose points to +x after the flip below
    q.grid('a', nu, nv, (u, t) => { const p = sec(u, t, 0, .70, .20); return [-p[0], p[1], p[2], p[3], p[4]]; }, false); q.grid('a', nu, nv, (u, t) => { const p = sec(u, t, .72, 1.06, .16); const dz = (p[0] + .30 * chord(t) - .72 * chord(t)); return [-p[0], p[1], p[2] + dz * .26, p[3], p[4]]; }, false);
    q.rod('b', [0, -3.4, 0], [0, 1.5, 0], .46, .40, 18); q.add('b', new T.CylinderGeometry(1.05, 1.25, .5, 32), move(0, -.35, 0));
    const pivot = new T.Group(); pivot.position.set(w.x, w.y, 0); const off = `vSP=position+vec3(${w.x.toFixed(1)},${w.y.toFixed(1)},0.);`;
    const skin = std('wing' + i, { map: tex, roughness: .34, metalness: .06, side: T.DoubleSide }, { vh: 'varying vec2 uv0;', vb: 'uv0=uv;' + off, fh: 'varying vec2 uv0;', fo: /* glsl */`{ float te=min(uv0.x,1.-uv0.x); float ln=smoothstep(.016,.004,te); float q=fract(uv0.y*1.1-uT*.13+${(i * .31).toFixed(2)});
  outgoingLight+=vec3(1.,.60,.28)*ln*(.22+1.7*pow(q,8.))*(.3+uNight*.8); float rb=smoothstep(.035,.0,abs(fract(uv0.y*12.+.5)-.5))*smoothstep(.42,.47,te); outgoingLight+=vec3(.3,.8,1.2)*rb*(.10+.9*pow(q,10.))*(.4+uNight*.7);
  vec3 kv=normalize((viewMatrix*vec4(uKey,0.)).xyz); outgoingLight+=diffuseColor.rgb*uKeyCol*max(-dot(normal,kv),0.)*.05; outgoingLight+=diffuseColor.rgb*vec3(1.,.58,.27)*uNight*(.16*exp(-uv0.y*4.2)+.012); }` }, c);
    const a = new T.Mesh(q.merged('a'), skin), b = new T.Mesh(q.merged('b'), std('post', { color: '#d4d5d2', roughness: .3, metalness: .3 }, { vb: off }, c)); for (const o of [a, b]) { o.castShadow = o.receiveShadow = true; pivot.add(o); } group.add(pivot); wings.push({ pivot, ...w });
    const g = a.geometry.clone(); g.rotateY(-.62); g.translate(w.x, w.y, 0); wingGeo.push(g);
  }
  // rings that widen from the person across the deck
  const ring = new T.Mesh(new T.CircleGeometry(3.25, 64).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: U.uTime, uA: v(0) }, vertexShader: 'varying vec2 q; void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float uTime,uA; varying vec2 q; void main(){ float r=length(q),s=0.; for(int i=0;i<3;i++){ float c=fract(uTime*.16+float(i)/3.); float d=(r-c)/.022; s+=exp(-d*d)*(1.-c); } s+=.35*exp(-pow((r-.30)/.02,2.)); gl_FragColor=vec4(vec3(1.5,.85,.42)*s*uA,1.); }' })); ring.position.set(hx, hy + .02, 0); ring.renderOrder = 4; group.add(ring);
  return { group, cut, wings, tips: wings.map(w => [w.x - 1.2, w.y + w.h, 0]), sources: [[T.mergeGeometries(wingGeo), .58], [parts.pearl.geometry, .30], [parts.canopy.geometry, .06], [parts.seam.geometry, .06]], glows: [[parts.canopy.material, .55]],
    update(dt, sp, a, night, t) { ring.material.uniforms.uA.value = a * (.5 + night); wings.forEach((w, i) => { w.pivot.rotation.y = -.62 + Math.sin(t * .35 + i * .9) * .07; }); } };
}
