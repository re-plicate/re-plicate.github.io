// Everything the sea becomes along the way: traffic network, brain waves, lantern boats, prairie, 4D frames.
import * as T from './three.vendor.min.js';
import { U, mulberry } from './sky.js';
import { OU, WAVE_GLSL, heightAt } from './ocean.js';
import { HELM } from './fleet.js';

const v = x => ({ value: x }), clamp01 = x => Math.max(0, Math.min(1, x));
const waveU = { uWave: OU.uWave, uPh: OU.uPh, uSea: OU.uSea, uTime: U.uTime };
const glow = (o) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, ...o });

/* ---------- ribbons lying on the water ---------- */
function ribbon(paths) {
  const pos = [], nrm = [], info = [], idx = [];
  for (const { pts, w = .5, id = 0, kind = 0 } of paths) {
    let s = 0; const base = pos.length / 3;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      if (i) s += Math.hypot(p[0] - a[0], p[1] - a[1]);
      for (const e of [-1, 1]) { pos.push(p[0], 0, p[1]); nrm.push(-dz / l * e, dx / l * e, e); info.push(s, w, id, kind); }
      if (i) { const q = base + i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); }
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aN', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('aI', new T.Float32BufferAttribute(info, 4)); g.setIndex(idx);
  return g;
}
const RIBBON_V = WAVE_GLSL + /* glsl */`
attribute vec3 aN; attribute vec4 aI; varying float vS,vE,vId,vK,vD; varying vec2 vXZ; uniform float uLift;
void main(){
  vec2 p=(modelMatrix*vec4(position,1.)).xz; float cd=distance(cameraPosition,vec3(p.x,0.,p.y));
  p+=aN.xy*(aI.y*.5+cd*.0016); vec3 o=waveAt(p,length(p));
  vS=aI.x; vE=aN.z; vId=aI.z; vK=aI.w; vXZ=p; vD=length(p);
  gl_Position=projectionMatrix*viewMatrix*vec4(p.x+o.x,o.y+uLift+cd*.0012,p.y+o.z,1.);
}`;

/* Noon: streets drift in the current, traffic flows along them */
export function makeTraffic() {
  const r = mulberry(12), TX = 320, nx = 8, nz = 9, nodes = [];
  const at = (i, j) => { const n = nodes[j * nx + ((i % nx) + nx) % nx]; return [n[0] + Math.floor(i / nx) * TX, n[1]]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) nodes.push([i * 40 + (r() - .5) * 20, (j - 4) * 34 + (r() - .5) * 15]);
  const paths = []; let id = 0;
  const road = (a, b, w, kind) => { const bow = (r() - .5) * 9, n = 12, pts = []; for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), o = Math.sin(Math.PI * t) * bow; pts.push([x - dz / l * o, z + dx / l * o]); } paths.push({ pts, w, id: (id++ * .618) % 1, kind }); };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const main = j === 2 || j === 6;
    if (main || r() < .84) road(at(i, j), at(i + 1, j), main ? 2.6 : 1.5, main ? 1 : 0);
    if (j < nz - 1 && (i % 3 === 0 || r() < .68)) road(at(i, j), at(i, j + 1), i % 3 === 0 ? 2.2 : 1.5, i % 3 === 0 ? 1 : 0);
    if (j < nz - 1 && r() < .2) road(at(i, j), at(i + 1, j + 1), 1.2, 0);
  }
  const mat = glow({ blending: T.NormalBlending, uniforms: { ...waveU, uA: v(0), uLift: v(.12), uNight: v(0) }, vertexShader: RIBBON_V, fragmentShader: /* glsl */`
uniform float uA,uTime,uNight; varying float vS,vE,vId,vK,vD;
float car(float lane,float dir){float q=vS*.11*dir-uTime*(.55+.35*fract(vId*7.3))+lane*.37+vId*9.; float c=floor(q),f=fract(q); float on=step(.34,fract(sin(c*91.7+vId*37.)*437.5)); return on*smoothstep(.0,.42,f)*smoothstep(.62,.55,f);}
void main(){
  float e=abs(vE),edge=smoothstep(1.,.82,e);
  float a1=car(0.,1.)*smoothstep(.34,.1,abs(vE-.45)),a2=car(1.,-1.)*smoothstep(.34,.1,abs(vE+.45));
  float border=smoothstep(.72,.88,e)*edge;
  vec3 c=vec3(.72,.93,1.)*(.55+border*.7)+vec3(1.,.72,.34)*a1*3.4+vec3(1.,.32,.14)*a2*2.8;
  float a=edge*(.13+border*.42+vK*.08)+a1*.95+a2*.9;
  float seen=smoothstep(250.,130.,vD)*smoothstep(0.,1.,uA*1.6-vD/250.*.6);
  gl_FragColor=vec4(c,min(a,1.)*seen);
}` });
  const g = ribbon(paths), group = new T.Group(), tiles = [-1, 0, 1].map(() => { const m = new T.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2; group.add(m); return m; });
  // junction buoys
  const body = new T.LatheGeometry([[0, -1], [.9, -.9], [1.15, 0], [1.0, .55], [.42, .7], [.26, 2.5], [.5, 2.55], [.5, 2.7], [0, 2.72]].map(p => new T.Vector2(...p)), 18);
  const n = nodes.length * 3, buoy = new T.InstancedMesh(body, new T.MeshStandardMaterial({ color: '#d9692c', roughness: .5 }), n), lamp = new T.InstancedMesh(new T.SphereGeometry(.42, 12, 10), new T.MeshBasicMaterial({ color: new T.Color(2.6, 1.7, .7) }), n);
  for (const b of [buoy, lamp]) { b.frustumCulled = false; b.layers.enable(1); group.add(b); } buoy.castShadow = false;
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3();
  return { group, mat, update(a, travel, t) {
    group.visible = a > .003; if (!group.visible) return; mat.uniforms.uA.value = a;
    const off = travel % TX; tiles.forEach((m, i) => { m.position.x = (i - 1) * TX - off + 40; m.updateMatrixWorld(); });
    let k = 0; for (let c = -1; c < 2; c++) for (const [x0, z0] of nodes) { const x = x0 + c * TX - off + 40, d = Math.hypot(x, z0), y = heightAt(x, z0), sc = Math.abs(z0) < 8.5 && Math.abs(x) < 36 ? 0 : Math.max(0, Math.min(1, (235 - d) / 50)) * Math.min(1, Math.max(0, a * 1.8 - d / 300)); e.set(Math.sin(t * 1.1 + x0) * .12, 0, Math.cos(t * .9 + z0) * .12); q.setFromEuler(e); p.set(x, y, z0); s.setScalar(sc + 1e-4); m4.compose(p, q, s); buoy.setMatrixAt(k, m4); p.y += 2.95 * sc; m4.compose(p, q, s); lamp.setMatrixAt(k++, m4); }
    buoy.instanceMatrix.needsUpdate = lamp.instanceMatrix.needsUpdate = true;
  }, anchor(i) { const [x0, z0] = nodes[i], x = ((x0 - 0 + 40) % TX); return [x, z0]; }, nodes, TX };
}

/* Storm: the other roads */
export function makeRoutes() {
  const P = [];
  const road = (z1, x0, x1, w, id, kind) => { const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60, x = x0 + (x1 - x0) * t; pts.push([x, z1 * t * t * (3 - 2 * t) + Math.sin(t * 5 + id * 9) * 3 * t]); } P.push({ pts, w, id, kind }); };
  road(-74, 26, 150, .8, .1, 0); road(-38, 26, 118, .8, .3, 0); road(52, 26, 170, .8, .5, 0); road(92, 26, 128, .8, .7, 0); road(0, 27, 420, 1.2, .9, 1);
  const mat = glow({ uniforms: { ...waveU, uA: v(0), uLit: v(0), uLift: v(.2), uTravel: v(0) }, vertexShader: RIBBON_V, fragmentShader: /* glsl */`
uniform float uA,uLit,uTravel; varying float vS,vE,vId,vK;
void main(){ float d=smoothstep(.42,.5,abs(fract((vS+uTravel)/5.)-.5)*2.); float e=smoothstep(1.,.2,abs(vE));
  float other=(1.-vK)*smoothstep(150.,70.,vS+vId*34.)*(1.-uLit*.75)*.34; float mine=vK*uLit*smoothstep(uLit*420.,uLit*420.-60.,vS)*.9;
  vec3 c=mix(vec3(.45,.6,.85),vec3(1.,.66,.30),vK); gl_FragColor=vec4(c*1.3,(other+mine)*d*e*uA); }` });
  const m = new T.Mesh(ribbon(P), mat); m.frustumCulled = false; m.renderOrder = 2;
  return { group: m, update(a, lit, travel) { m.visible = a > .003; mat.uniforms.uA.value = a; mat.uniforms.uLit.value = lit; mat.uniforms.uTravel.value = travel % 5; } };
}

/* ---------- lines with constant screen width ---------- */
const WIDE = /* glsl */`
uniform vec2 uRes;
vec4 wide(vec3 a,vec3 b,float side,float px){
  vec4 A=projectionMatrix*viewMatrix*vec4(a,1.),B=projectionMatrix*viewMatrix*vec4(b,1.);
  vec2 d=normalize((B.xy/max(B.w,.01)-A.xy/max(A.w,.01))*uRes+1e-6); A.xy+=vec2(-d.y,d.x)*side*px/uRes*A.w; return A;
}`;
export const RES = v(new T.Vector2(1280, 800));

/* Night: the swell carries an EEG recording, one channel per line */
export function makeEEG(low) {
  const ch = 18, n = low ? 420 : 760, pos = [], idx = [];
  for (let c = 0; c < ch; c++) for (let i = 0; i <= n; i++) { const b = pos.length / 3; pos.push(i / n, c, -1, i / n, c, 1); if (i < n) idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const mat = glow({ uniforms: { ...waveU, uRes: RES, uA: v(0), uTravel: v(0), uPx: v(2.1) }, vertexShader: WAVE_GLSL + WIDE + /* glsl */`
uniform float uTravel,uTime,uA,uPx; varying float vE,vF,vBurst,vC;
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f)*2.-1.;}
float burst(float x,float c){return smoothstep(.15,.75,n1(x*.016+floor(c/3.)*7.7+4.));}
float eeg(float x,float c){
  float b=burst(x,c);
  float alpha=sin(x*.62+c*1.7+n1(x*.05+c)*2.)*(.35+.65*n1(x*.022+c*3.1));
  float beta=n1(x*.95+c*31.)*.42+n1(x*1.9+c*17.)*.22;
  return (alpha*.85+beta+n1(x*.11+c*11.)*.6)*(1.-b*.55)+b*(sin(x*1.35+c)*1.15+n1(x*1.7+c*5.)*.5);
}
vec3 P(float u,float c){
  float x=mix(-170.,190.,u),k=floor(c/2.),z=(mod(c,2.)<.5?1.:-1.)*(13.+k*7.+k*k*.55);
  float sx=x+uTravel; vec3 w=waveAt(vec2(x,z),length(vec2(x,z)));
  return vec3(x+w.x,w.y+.5+eeg(sx,c)*1.5*uA,z+w.z);
}
void main(){ float u=position.x,c=position.y; vec3 a=P(u,c),b=P(u+.0013,c); vE=position.z; vC=c; float x=mix(-170.,190.,u);
  vBurst=burst(x+uTravel,c); vF=smoothstep(0.,.16,u)*smoothstep(1.,.80,u)*exp(-floor(c/2.)*.17); gl_Position=wide(a,b,position.z,uPx*(1.+vBurst*.5)); }`,
  fragmentShader: /* glsl */`uniform float uA; varying float vE,vF,vBurst,vC; void main(){ float e=1.-vE*vE; vec3 c=mix(vec3(.10,.62,.86),vec3(1.,.62,.30),vBurst*.9); gl_FragColor=vec4(c*(1.1+vBurst*1.1),e*vF*uA*.95); }` });
  const m = new T.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 3;
  return { group: m, update(a, travel) { m.visible = a > .003; mat.uniforms.uA.value = a; mat.uniforms.uTravel.value = travel % 100000; } };
}

/* arcs that carry messages between the ship and others */
export function makeArcs(count, color, px = 2.4) {
  const n = 48, pos = [], idx = []; for (let i = 0; i <= n; i++) { pos.push(i / n, 0, -1, i / n, 0, 1); if (i < n) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const group = new T.Group(), arcs = [];
  for (let i = 0; i < count; i++) {
    const mat = glow({ uniforms: { uRes: RES, uTime: U.uTime, uP0: v(new T.Vector3()), uP1: v(new T.Vector3()), uH: v(14), uA: v(0), uC: v(new T.Color(color)), uI: v(i), uPx: v(px) }, vertexShader: WIDE + /* glsl */`
uniform vec3 uP0,uP1; uniform float uH,uPx; varying float vT,vE; vec3 P(float t){vec3 p=mix(uP0,uP1,t);p.y+=4.*uH*t*(1.-t);return p;}
void main(){vT=position.x;vE=position.z;gl_Position=wide(P(vT),P(vT+.004),position.z,uPx);}`, fragmentShader: /* glsl */`
uniform float uTime,uA,uI; uniform vec3 uC; varying float vT,vE; void main(){ float f=fract(vT*2.2-uTime*.42+uI*.31); float p=smoothstep(.55,.98,f)*smoothstep(1.,.985,f); gl_FragColor=vec4(uC*(1.+p*3.),(1.-vE*vE)*uA*(.20+p)*smoothstep(0.,.05,vT)*smoothstep(1.,.95,vT)); }` });
    const m = new T.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 4; group.add(m); arcs.push(mat.uniforms);
  }
  return { group, arcs };
}

/* ---------- soft light points ---------- */
export function makeHalos(n) {
  const g = new T.BufferGeometry(), p = new T.BufferAttribute(new Float32Array(n * 3), 3), c = new T.BufferAttribute(new Float32Array(n * 4), 4);
  g.setAttribute('position', p); g.setAttribute('aC', c); p.setUsage(T.DynamicDrawUsage); c.setUsage(T.DynamicDrawUsage);
  const mat = glow({ uniforms: { uH: v(800) }, vertexShader: `attribute vec4 aC; varying vec3 vC; uniform float uH; void main(){vC=aC.rgb; vec4 m=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_Position.z-=.0012*gl_Position.w; gl_PointSize=min(aC.a*uH*projectionMatrix[1][1]*.5/max(-m.z,.1),900.);}`,
    fragmentShader: `varying vec3 vC; void main(){float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; float a=pow(1.-r,3.)*.55+exp(-r*r*70.)*1.2; gl_FragColor=vec4(vC*a,a*min(1.,max(vC.r,max(vC.g,vC.b))));}` });
  const m = new T.Points(g, mat); m.frustumCulled = false; m.renderOrder = 6; m.layers.enable(1);
  return { group: m, mat, set(i, x, y, z, r, gg, b, size) { p.setXYZ(i, x, y, z); c.setXYZW(i, r, gg, b, Math.max(r, gg, b) > .002 ? size : 0); }, flush() { p.needsUpdate = c.needsUpdate = true; } };
}

/* ---------- lantern boats: the people who helped ---------- */
function skiff() {
  const gs = [], add = (g, x = 0, y = 0, z = 0) => { g.translate(x, y, z); if (g.index) g = g.toNonIndexed(); gs.push(g); };
  for (const side of [1, -1]) { const p = [], ix = []; for (let j = 0; j <= 6; j++) for (let i = 0; i <= 16; i++) { const s = i / 8 - 1, t = j / 6, w = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.4)), .65) * Math.pow(Math.sin(t * Math.PI / 2), .55); p.push(s * 3.4 + Math.sign(s) * t * .4 * s * s, -.55 + t * (1.25 + .5 * s * s), side * (w * 1.05 + .02)); } for (let j = 0; j < 6; j++) for (let i = 0; i < 16; i++) { const a = j * 17 + i, b = a + 1, c = a + 17, d = c + 1; side < 0 ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); add(g); }
  for (const x of [-1.5, .4, 2]) add(new T.BoxGeometry(.4, .07, 1.8), x, .42, 0);
  add(new T.BoxGeometry(5.4, .06, 1.1), 0, -.1, 0); add(new T.CylinderGeometry(.06, .07, 2.9, 6), 1.9, 1.6, 0); add(new T.CylinderGeometry(.035, .035, .9, 5).rotateZ(Math.PI / 2), 2.3, 3.0, 0);
  add(new T.LatheGeometry([[0, 0], [.26, 0], [.3, .5], [.2, .85], [0, .9]].map(p => new T.Vector2(...p)), 10), -1.2, .42, 0); add(new T.SphereGeometry(.16, 10, 8), -1.2, 1.48, 0);
  gs.forEach(g => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); });
  return T.mergeGeometries(gs);
}
export function makeLanternBoats() {
  const n = 10, r = mulberry(99), hull = new T.InstancedMesh(skiff(), new T.MeshStandardMaterial({ color: '#4c3a2a', roughness: .8, side: T.DoubleSide }), n);
  const lamp = new T.InstancedMesh(new T.CylinderGeometry(.2, .16, .46, 8), new T.MeshBasicMaterial({ color: new T.Color(6, 3.0, 1.0) }), n);
  const group = new T.Group(); for (const m of [hull, lamp]) { m.frustumCulled = false; m.layers.enable(1); group.add(m); }
  const path = [], home = [], cur = [], phase = [];
  for (let i = 0; i < n; i++) { const z = i % 2 ? 1 : -1; path.push([30 + i * 14 + r() * 6, (z > 0 ? 36 : -26) - z * (i * .9 - r() * 3)]); home.push([-52 + i * 13 + r() * 12, z * (34 + r() * 34)]); cur.push([...home[i]]); phase.push(r() * 6); }
  const lit = new Float32Array(n), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), p = new T.Vector3(), one = new T.Vector3(1, 1, 1), l = new T.Vector3();
  const pos = cur.map(() => new T.Vector3());
  return { group, n, lit, pos, update(dt, t, count, formation, halos, off, night, spread = 1) {
    group.visible = count > .001;
    for (let i = 0; i < n; i++) {
      const tl = Math.max(0, Math.min(1, count * n - i)); lit[i] += (tl - lit[i]) * Math.min(1, dt * 1.6);
      const hx = home[i][0], hz = home[i][1] * spread, tx = path[i][0] * formation + hx * (1 - formation), tz = path[i][1] * formation + hz * (1 - formation), k = Math.min(1, dt * .5);
      cur[i][0] += (tx + Math.sin(t * .13 + phase[i]) * 3 - cur[i][0]) * k; cur[i][1] += (tz + Math.cos(t * .11 + phase[i]) * 2 - cur[i][1]) * k;
      const [x, z] = cur[i], y = heightAt(x, z), y2 = heightAt(x + 3, z), y3 = heightAt(x, z + 2), vis = Math.min(1, lit[i] * 2.5);
      e.set(-(y3 - y) * .35, Math.sin(t * .2 + phase[i]) * .1, (y2 - y) * .28); q.setFromEuler(e); p.set(x, y + .1, z); one.setScalar(vis * 1.05 + 1e-4); m4.compose(p, q, one); hull.setMatrixAt(i, m4);
      l.set(2.65, 2.72, 0).multiplyScalar(vis).applyQuaternion(q).add(p); pos[i].copy(l); m4.compose(l, q, one); lamp.setMatrixAt(i, m4);
      const fl = .9 + .1 * Math.sin(t * 7 + phase[i] * 5) * Math.sin(t * 3.1 + phase[i]), b = lit[i] * fl * (.16 + .84 * night); halos.set(off + i, l.x, l.y, l.z, 1.5 * b, .72 * b, .26 * b, 5 + 10 * night);
    }
    hull.instanceMatrix.needsUpdate = lamp.instanceMatrix.needsUpdate = true;
  } };
}

/* ---------- the robots of NeuroBCI ---------- */
export function makeRobots() {
  const n = 6, gs = [], add = g => { gs.push(g.index ? g.toNonIndexed() : g); };
  for (const z of [.95, -.95]) { add(new T.CapsuleGeometry(.36, 3.4, 5, 12).rotateZ(Math.PI / 2).translate(0, 0, z)); }
  add(new T.BoxGeometry(2.1, .22, 2.3).translate(-.1, .5, 0)); add(new T.CylinderGeometry(.62, .78, .5, 18).translate(-.1, .85, 0)); add(new T.CylinderGeometry(.07, .07, 1.0, 8).translate(-.1, 1.55, 0)); add(new T.SphereGeometry(.34, 16, 12).translate(-.1, 2.2, 0));
  gs.forEach(g => g.deleteAttribute('uv'));
  const body = new T.InstancedMesh(T.mergeGeometries(gs), new T.MeshStandardMaterial({ color: '#dfe5ea', roughness: .35, metalness: .2 }), n);
  const ring = new T.InstancedMesh(new T.TorusGeometry(.74, .06, 8, 32).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color(.4, 2.6, 3.4) }), n);
  const group = new T.Group(); for (const m of [body, ring]) { m.frustumCulled = false; m.layers.enable(1); group.add(m); }
  const arcs = makeArcs(n, '#63d6ff'); group.add(arcs.group);
  const form = [[34, -15], [34, 15], [12, -25], [12, 25], [-12, -32], [-12, 32]], pos = form.map(() => new T.Vector3()), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), s = new T.Vector3();
  return { group, pos, update(a, t, src, halos, off) {
    group.visible = a > .003;
    form.forEach(([x0, z0], i) => {
      const sw = Math.sin(t * .22 + i * 1.1), x = x0 + sw * 5 - (1 - a) * 60, z = z0 + Math.sin(t * .31) * 4 * Math.sign(z0) * (i % 2 ? 1 : -1) * .6, y = heightAt(x, z);
      e.set(-(heightAt(x, z + 2) - y) * .3, Math.cos(t * .22 + i) * .18, (heightAt(x + 2, z) - y) * .4); q.setFromEuler(e); pos[i].set(x, y + .15, z); s.setScalar(Math.max(1e-4, a) * 1.25); m4.compose(pos[i], q, s); body.setMatrixAt(i, m4);
      const p = new T.Vector3(-.1, 1.12, 0).multiplyScalar(1.25).applyQuaternion(q).add(pos[i]); m4.compose(p, q, s); ring.setMatrixAt(i, m4);
      pos[i].y += 2.9; const u = arcs.arcs[i]; u.uP0.value.copy(src[i % src.length]); u.uP1.value.copy(pos[i]); u.uH.value = 7 + i; u.uA.value = a; halos.set(off + i, pos[i].x, pos[i].y, pos[i].z, .12 * a, .75 * a, 1.0 * a, 7);
    });
    body.instanceMatrix.needsUpdate = ring.instanceMatrix.needsUpdate = true;
  } };
}

/* Before dawn: the path you see and the path you move */
export function makeTwin() {
  const pts = []; for (let i = 0; i <= 150; i++) pts.push([-23 - i * 1.6, 0]);
  const mat = glow({ uniforms: { ...waveU, uA: v(0), uOff: v(0), uFreq: v(0), uLift: v(.15), uTravel: v(0) },
    vertexShader: RIBBON_V.replace('void main(){', 'uniform float uOff,uTravel; float path(float x){return uOff*.5*(1.+cos((x+23.)/95.*3.14159));}\nvoid main(){').replace('p+=aN.xy*', 'if(aI.w>.5) p.y+=path(p.x); p+=aN.xy*'),
    fragmentShader: `uniform float uA,uTravel; varying float vS,vE,vK; void main(){ float e=pow(1.-abs(vE),1.5); float d=vK>.5?smoothstep(.2,.4,abs(fract((vS-uTravel)/4.)-.5)*2.):1.; vec3 c=vK>.5?vec3(.42,.80,1.):vec3(1.,.60,.28); gl_FragColor=vec4(c*1.7,e*d*uA*exp(-vS/120.)); }` });
  const m = new T.Mesh(ribbon([{ pts, w: 1.1, kind: 0 }, { pts, w: 1.1, kind: 1 }]), mat); m.frustumCulled = false; m.renderOrder = 3;
  return { group: m, update(a, off, travel) { m.visible = a > .003; mat.uniforms.uA.value = a; mat.uniforms.uOff.value = off; mat.uniforms.uTravel.value = travel % 4; } };
}

/* ---------- a ship made of points: first the virtual twin, later the generated one ---------- */
export function makePointShip(src, low) {
  const n = low ? 26000 : 64000, pos = new Float32Array(n * 3), rnd = new Float32Array(n * 4), r = mulberry(1234), p = new T.Vector3(); let k = 0;
  for (const [g, w] of src) { const s = new T.MeshSurfaceSampler(new T.Mesh(g)).setRandomGenerator(r).build(), c = g === src.at(-1)[0] ? n - k : Math.floor(n * w); for (let i = 0; i < c; i++) { s.sample(p); pos.set([p.x, p.y, p.z], k * 3); rnd.set([r(), r(), r(), g === src[0][0] ? 1 : 0], k * 4); k++; } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aR', new T.BufferAttribute(rnd, 4));
  const uni = { uTime: U.uTime, uForm: v(1), uA: v(0), uGen: v(0), uFrom: v(new T.Matrix4()), uFrame: v(null), uH: v(800), uSz: v(low ? .34 : .24) };
  const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: uni, vertexShader: /* glsl */`
attribute vec4 aR; uniform float uTime,uForm,uA,uGen,uH,uSz; uniform mat4 uFrom; uniform sampler2D uFrame; varying vec4 vC;
void main(){
  vec3 p=position; vec3 tint=mix(vec3(.95,.46,.18),vec3(.62,.86,1.),aR.w);
  // the fourth dimension: each slice of the ship keeps its own clock
  float w=sin(uTime*1.3-position.x*.22+position.y*.08); p+=vec3(w*.22*aR.w,0.,w*.35*aR.w)*uGen;
  vec4 W=modelMatrix*vec4(p,1.);
  vec2 uv=aR.xy; vec4 F=uFrom*vec4(uv-.5,0.,1.);
  float d=clamp(uForm*1.7-aR.z*.35-(1.-(position.x+27.)/70.)*.35,0.,1.); d=d*d*(3.-2.*d);
  vec3 mid=mix(F.xyz,W.xyz,.5)+vec3(0.,14.,0.)+(aR.xyz-.5)*26.;
  vec3 gen=mix(mix(F.xyz,mid,d),mix(mid,W.xyz,d),d);
  vec3 q=mix(W.xyz,gen,uGen);
  vec3 px=texture2D(uFrame,uv).rgb;
  vec3 c=mix(vec3(.40,.78,1.)*(.55+.45*aR.x),mix(px*1.5+.08,tint*(.5+.5*aR.x),d*.82),uGen);
  vec4 m=viewMatrix*vec4(q,1.); gl_Position=projectionMatrix*m;
  gl_PointSize=clamp(uSz*(.6+aR.y*.9)*uH*projectionMatrix[1][1]*.5/max(-m.z,.1),1.,14.);
  float edge=smoothstep(0.,.12,uForm);
  vC=vec4(c,uA*mix(.34,.62*edge,uGen));
}`, fragmentShader: 'varying vec4 vC; void main(){float r=length(gl_PointCoord-.5)*2.; float a=exp(-r*r*2.6)-.07; if(a<=0.) discard; gl_FragColor=vec4(vC.rgb*a*vC.a,a*vC.a);}' });
  const m = new T.Points(g, mat); m.frustumCulled = false; m.renderOrder = 5; m.layers.enable(1);
  return { group: m, u: uni };
}

/* ---------- video frames hanging in the air, filmed live from this scene ---------- */
export class Frames {
  constructor(low) {
    this.n = 7; this.group = new T.Group(); this.cam = new T.PerspectiveCamera(38, 16 / 9, 1, 9000); this.next = 0; this.clock = 0; this.rts = []; this.planes = [];
    for (let i = 0; i < this.n; i++) {
      const rt = new T.WebGLRenderTarget(low ? 256 : 448, low ? 144 : 252, { type: T.HalfFloatType, samples: low ? 0 : 4 }); this.rts.push(rt);
      const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, uniforms: { t: v(rt.texture), uA: v(0), uE: v(0) }, vertexShader: 'varying vec2 q; void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform sampler2D t; uniform float uA,uE; varying vec2 q; void main(){ vec2 u=q; vec3 c=texture2D(t,u).rgb; vec2 b=min(u,1.-u)*vec2(16.,9.); float e=min(b.x,b.y); float fr=1.-smoothstep(.10,.16,e); c=mix(c*1.05,vec3(1.,.93,.82)*1.15,fr); gl_FragColor=vec4(c,uA*(.96)); }` }));
      m.renderOrder = 4; this.group.add(m); this.planes.push(m);
    }
  }
  layout(a, t, compact) {
    this.group.visible = a > .003; const c = (this.clock / this.every) || 0;
    this.planes.forEach((m, i) => {
      // oldest frame is furthest along the strip; the strip slides as time passes
      const age = ((this.next - 1 - i + this.n * 2) % this.n) + c, f = age / this.n, ang = -.15 + f * 1.15, R = 66;
      m.position.set(62 - f * 108, 31 + Math.sin(f * 3.1 + .2) * 11 + Math.sin(t * .5 + i) * .5, -46 - Math.sin(f * 3.14) * 22); m.rotation.set(0, .42 - f * .62, Math.sin(t * .4 + i * 2) * .015);
      const s = 15.5; m.scale.set(s * 16 / 9, s, 1); m.material.uniforms.uA.value = this.ready?.[i] ? a * clamp01(age * 2.5) * clamp01((this.n - age) * 1.2) : 0;
      m.updateMatrixWorld();
    });
  }
  // film the ship from a slowly circling camera, one frame at a time
  shoot(dt, t, renderer, scene, hide) {
    this.every ??= 1.5; this.clock += dt; if (this.clock < this.every) return; this.clock %= this.every;
    const i = this.next, a = t * .21; this.ready ||= []; this.cam.position.set(Math.cos(a) * 78, 15 + Math.sin(a * .7) * 9, Math.sin(a) * 78); this.cam.lookAt(0, 16, 0); this.cam.updateMatrixWorld();
    const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); const on = OU.uReflOn.value; OU.uReflOn.value = 0;
    renderer.setRenderTarget(this.rts[i]); renderer.clear(); renderer.render(scene, this.cam); renderer.setRenderTarget(null);
    hide.forEach((o, j) => { o.visible = vis[j]; }); OU.uReflOn.value = on; this.ready[i] = true; this.next = (i + 1) % this.n;
  }
  latest() { const i = (this.next - 2 + this.n * 2) % this.n; return { tex: this.rts[i].texture, plane: this.planes[i] }; }
}

/* ---------- the agent: a small light that stays beside the person and tends the wings for them ---------- */
export function makeAgent() {
  const orb = new T.Group(), core = new T.Mesh(new T.SphereGeometry(.20, 24, 16), new T.MeshBasicMaterial({ color: new T.Color(3.4, 2.5, 1.6) })); orb.add(core);
  const rings = [0, 1].map(i => { const m = new T.Mesh(new T.TorusGeometry(.44 + i * .17, .022, 8, 48), new T.MeshBasicMaterial({ color: i ? new T.Color(.5, 1.5, 2.2) : new T.Color(2.4, 1.1, .4) })); orb.add(m); return m; }); orb.traverse(q => q.layers.enable(1));
  const link = makeArcs(4, '#ffb26a', 1.8), at = new T.Vector3(), head = new T.Vector3(), tip = new T.Vector3();
  return { orb, link, at, update(a, t, shipG, tips, halos, off) {
    orb.visible = link.group.visible = a > .003; if (!orb.visible) { halos.set(off, 0, 0, 0, 0, 0, 0, 0); for (let i = 0; i < 3; i++) halos.set(off + 2 + i, 0, 0, 0, 0, 0, 0, 0); return; }
    const an = t * .45; shipG.localToWorld(at.set(HELM[0] - .2 + Math.cos(an) * 1.5, HELM[1] + 2.9 + Math.sin(t * .9) * .28, HELM[2] + Math.sin(an) * 2.1)); orb.position.copy(at); orb.scale.setScalar(Math.max(1e-3, a) * 1.5);
    rings[0].rotation.set(t * .9, t * .6, 0); rings[1].rotation.set(-t * .7, t * .5, 1); halos.set(off, at.x, at.y, at.z, 1.0 * a, .62 * a, .32 * a, 6.5);
    shipG.localToWorld(head.set(HELM[0], HELM[1] + 2.0, HELM[2])); const set = (i, p, q, h, k) => { const u = link.arcs[i]; u.uP0.value.copy(p); u.uP1.value.copy(q); u.uH.value = h; u.uA.value = a * k; }; set(0, head, at, .35, 1);
    tips.forEach((p, i) => { shipG.localToWorld(tip.set(...p)); set(i + 1, at, tip, 2.5 + i, .55); const b = a * (.35 + .25 * Math.sin(t * 1.6 + i * 2)); halos.set(off + 2 + i, tip.x, tip.y + .3, tip.z, .5 * b, .85 * b, 1.1 * b, 3.4); });
  } };
}

/* ---------- tallgrass that ripples over the swell ---------- */
export function makePrairie(low) {
  const W = 250, D = 230, n = low ? 16000 : 60000, r = mulberry(55), blade = [], ix = [], side = []; const B = 4;
  for (let b = 0; b < B; b++) { const a = b / B * 6.283 + .4, ox = Math.cos(a) * .34, oz = Math.sin(a) * .34, base = blade.length / 3, h = .72 + ((b * 37) % 10) / 28; for (let s = 0; s <= 3; s++) { const t = s / 3, w = .092 * (1 - t * .55) * (s === 3 ? 1.9 : 1); for (const e of [-1, 1]) { blade.push(ox + Math.cos(a + 1.57) * w * e, t * h, oz + Math.sin(a + 1.57) * w * e); side.push(b / B, t); } if (s) { const q = base + s * 2; ix.push(q - 2, q - 1, q, q - 1, q + 1, q); } } }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(blade, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(side, 2)); g.setIndex(ix);
  const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) o.set([r() * W, (r() - .5) * D, r(), r()], i * 4); g.setAttribute('aO', new T.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
  const mat = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...U, ...waveU, uA: v(0), uTravel: v(0), uFoamT: OU.uFoamT }, vertexShader: WAVE_GLSL + /* glsl */`
attribute vec4 aO; uniform float uA,uTravel,uTime; uniform sampler2D uFoamT; varying vec3 vW; varying vec2 vB; varying float vR,vGust;
float hh(float x){float s=clamp(x/25.,-1.,1.);return 5.7*(s>.05?pow(max(0.,1.-pow((s-.05)/.95,2.2)),.75):1.-.35*pow((.05-s)/1.05,2.6));}
void main(){
  vec2 c=vec2(mod(aO.x-uTravel,${W.toFixed(1)})-${(W * .45).toFixed(1)},aO.y); float d=length(c); vec3 o=waveAt(c,d);
  float gust=texture2D(uFoamT,(c+vec2(uTravel,0.))/150.+vec2(-uTime*.035,0.)).g; vGust=gust;
  float front=mix(130.,-130.,uA); float k=smoothstep(front,front+26.,c.x+(aO.w-.5)*30.);
  float az=abs(c.y); float clear=smoothstep(.6,2.4,az-(c.x>-25.&&c.x<27.?hh(c.x)+.5:0.)-(c.x<-22.?4.6+(-22.-c.x)*.035:0.)); if(c.x>27.) clear=1.;
  float edge=smoothstep(${(W * .45).toFixed(1)},${(W * .34).toFixed(1)},abs(c.x-${(W * .05).toFixed(1)}))*smoothstep(${(D * .5).toFixed(1)},${(D * .40).toFixed(1)},az);
  float s=k*clear*edge*(1.2+aO.z*1.2)*step(aO.w*.8,1.15-smoothstep(60.,118.,d)); float a=aO.w*6.283; vec3 p=position; p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz*(1.+aO.z*.7); p.y*=s;
  float b=p.y*p.y*.16; p.x+=b*(.45+gust*1.5+.22*sin(uTime*2.6+c.x*.5+aO.z*6.)); p.z+=b*.35*sin(uTime*1.9+c.y*.6+aO.w*6.);
  vB=uv; vR=aO.z; vW=vec3(c.x+o.x,o.y-.15,c.y+o.z)+p; if(s<.02) vW.y-=50.; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}`, fragmentShader: /* glsl */`
uniform vec3 uKey,uKeyCol,uAmb; varying vec3 vW; varying vec2 vB; varying float vR,vGust;
void main(){ vec3 V=normalize(cameraPosition-vW); float t=vB.y; vec3 root=vec3(.10,.085,.03),mid=mix(vec3(.44,.31,.09),vec3(.30,.31,.09),step(.72,vR)),tip=mix(vec3(.92,.68,.28),vec3(.80,.42,.16),step(.8,fract(vR*7.)));
  vec3 c=mix(mix(root,mid,smoothstep(0.,.5,t)),tip,smoothstep(.5,1.,t)); float tr=pow(max(dot(-V,uKey),0.),3.);
  vec3 g=c*(uAmb*(.30+.35*t)+uKeyCol*(.09+.13*t+tr*.30*t)*(.6+.7*vGust));
  // far blades melt into the painted prairie beyond them
  float far=smoothstep(55.,105.,length(vW.xz)); vec3 gold=mix(vec3(.34,.22,.07),vec3(.80,.55,.20),smoothstep(.25,.8,vGust)); g=mix(g,gold*(uAmb*.6+uKeyCol*(.22+.30*tr))*(.62+.35*t),far*.85);
  gl_FragColor=vec4(g,1.); }` });
  const m = new T.Mesh(g, mat); m.frustumCulled = false;
  return { group: m, update(a, travel) { m.visible = a > .003; mat.uniforms.uA.value = a; mat.uniforms.uTravel.value = travel % W; } };
}

/* ---------- landfall ---------- */
export function makeLandfall() {
  const group = new T.Group(), r = mulberry(31), std = o => new T.MeshStandardMaterial({ roughness: .85, ...o });
  const mesh = (g, m, x = 0, y = 0, z = 0, p = group) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
  const bump = (g, a, f) => { const p = g.attributes.position, q = new T.Vector3(); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const n = Math.sin(q.x * f + 1.3) * Math.cos(q.z * f * 1.2) + .5 * Math.sin(q.x * f * 2.3 + q.y) * Math.sin(q.z * f * 2.1 + 2); q.multiplyScalar(1 + n * a); p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals(); return g; };
  const rock = std({ color: '#6d665c', flatShading: true }), turf = std({ color: '#8d7a38' }), white = std({ color: '#efe9dc', roughness: .6 }), navy = std({ color: '#1b2f4d', roughness: .55 }), orange = std({ color: '#d9692c', roughness: .6 }), red = std({ color: '#8c3424' }), tin = std({ color: '#b9bec2', roughness: .35, metalness: .4 }), dark = std({ color: '#2a2622' });
  mesh(bump(new T.SphereGeometry(26, 48, 24), .07, .16).scale(1.25, .26, .95), rock, 0, -1.2, 0); mesh(bump(new T.SphereGeometry(22, 40, 20), .05, .2).scale(1.2, .27, .92), turf, -1, .35, 0);
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, q = 24 + r() * 7; mesh(bump(new T.IcosahedronGeometry(1.3 + r() * 2.4, 1), .12, 1.1), rock, Math.cos(a) * q * 1.18, -.3 + r() * .6, Math.sin(a) * q * .9); }
  // tower in the homepage's navy and orange
  const tower = new T.Group(); tower.position.set(3, 5.6, 0); group.add(tower);
  const rad = y => 3.5 - 1.5 * Math.pow(y / 27, .8); for (let i = 0; i < 5; i++) { const a = i * 5.4, b = a + 5.4; mesh(new T.CylinderGeometry(rad(b), rad(a), 5.4, 40), i % 2 ? navy : white, 0, a + 2.7, 0, tower); }
  mesh(new T.CylinderGeometry(3.0, 2.2, .7, 32), navy, 0, 27.3, 0, tower); for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; mesh(new T.CylinderGeometry(.04, .04, 1.1, 5), dark, Math.cos(a) * 2.85, 28.1, Math.sin(a) * 2.85, tower); } mesh(new T.TorusGeometry(2.85, .05, 6, 40).rotateX(Math.PI / 2), dark, 0, 28.65, 0, tower);
  const lamp = mesh(new T.CylinderGeometry(1.15, 1.15, 2.3, 20), new T.MeshBasicMaterial({ color: new T.Color(5, 3.4, 1.6) }), 0, 28.9, 0, tower); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; mesh(new T.BoxGeometry(.09, 2.6, .09), dark, Math.cos(a) * 1.5, 28.95, Math.sin(a) * 1.5, tower); }
  mesh(new T.ConeGeometry(2.05, 1.9, 24), orange, 0, 31.2, 0, tower); mesh(new T.SphereGeometry(.28, 12, 8), orange, 0, 32.3, 0, tower); mesh(new T.BoxGeometry(.2, 2.3, 1.3), dark, 3.4, 1.2, 0, tower); for (const y of [8, 14, 20]) mesh(new T.BoxGeometry(.3, 1.1, .7), dark, rad(y), y, 0, tower);
  const house = (x, z, w, h, d, wall, roof, ry) => { const g = new T.Group(); g.position.set(x, 5.4, z); g.rotation.y = ry; group.add(g); mesh(new T.BoxGeometry(w, h, d), wall, 0, h / 2, 0, g); const s = new T.Shape([new T.Vector2(-d / 2 - .5, 0), new T.Vector2(d / 2 + .5, 0), new T.Vector2(0, d * .42)]); mesh(new T.ExtrudeGeometry(s, { depth: w + .8, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-w / 2 - .4, h, 0), roof, 0, 0, 0, g); return g; };
  const h1 = house(-7, 5, 7, 3.4, 5, white, navy, .3); const win = new T.MeshBasicMaterial({ color: new T.Color(2.2, 1.2, .5) }); for (const x of [-2, 0, 2]) mesh(new T.BoxGeometry(.8, 1.1, .1), win, x, 1.9, 2.53, h1);
  house(-13, -5, 9, 5, 6.4, red, tin, -.2); mesh(new T.CylinderGeometry(1.9, 1.9, 10, 24), tin, -18.6, 9.2, -8); mesh(new T.SphereGeometry(1.9, 24, 10, 0, 6.283, 0, 1.57), tin, -18.6, 14.2, -8);
  // light beam
  const beamMat = glow({ uniforms: { uA: v(0) }, vertexShader: 'varying float l; varying vec3 vN2,vV; void main(){l=uv.y; vec4 m=modelViewMatrix*vec4(position,1.); vN2=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform float uA; varying float l; varying vec3 vN2,vV; void main(){float f=abs(dot(normalize(vN2),normalize(vV))); gl_FragColor=vec4(vec3(1.,.78,.46),uA*pow(f,2.4)*pow(l,2.6)*.5);}' });
  const beam = new T.Group(); beam.position.set(0, 28.9, 0); tower.add(beam); for (const s of [0, Math.PI]) { const g = new T.CylinderGeometry(.9, 11, 150, 32, 1, true).translate(0, -75, 0).rotateZ(Math.PI / 2 + .02).rotateY(s); const m = mesh(g, beamMat, 0, 0, 0, beam); m.renderOrder = 4; }
  // wind turbines on the horizon
  const turbines = new T.Group(), rotors = []; for (const [x, z, s] of [[210, -190, 1], [290, -120, 1.1], [380, -250, 1.2], [330, 150, 1.1], [450, 60, 1.2]]) { const g = new T.Group(); g.position.set(x, -2, z); g.scale.setScalar(s); g.rotation.y = -.5; mesh(new T.CylinderGeometry(.8, 1.7, 62, 14), white, 0, 31, 0, g); mesh(new T.BoxGeometry(5, 1.8, 1.8), white, -1, 62.5, 0, g); const ro = new T.Group(); ro.position.set(-3.8, 62.5, 0); for (let i = 0; i < 3; i++) { const b = mesh(new T.ConeGeometry(1.05, 29, 5).scale(.3, 1, 1).translate(0, 14.5, 0), white, 0, 0, 0, ro); b.rotation.x = i / 3 * 6.283; } ro.userData.p = r() * 6; g.add(ro); rotors.push(ro); turbines.add(g); }
  const root = new T.Group(); root.add(group, turbines); root.traverse(o => { o.layers.enable(1); if (o.isMesh && o.material.isMeshStandardMaterial) o.receiveShadow = false; });
  const lampW = new T.Vector3();
  return { root, lampW, update(a, x, t, night, halos, off) {
    root.visible = a > .003; group.position.set(x, -.4 - (1 - a) * 26, -46); group.rotation.y = -.5; turbines.position.set(x * .55 - 60, -(1 - a) * 90, 0); rotors.forEach(q => { q.rotation.x = t * .8 + q.userData.p; });
    beam.rotation.y = t * .42; beamMat.uniforms.uA.value = a * (.35 + .65 * night); lamp.getWorldPosition(lampW); const b = a * (.35 + night); halos.set(off, lampW.x, lampW.y, lampW.z, 2.4 * b, 1.5 * b, .7 * b, 26);
  } };
}

/* ---------- weather and wildlife ---------- */
export function makeRain(low) {
  const n = low ? 1800 : 5200, r = mulberry(2), p = []; for (let i = 0; i < n; i++) { const a = [r(), r(), r()]; p.push(...a, 0, ...a, 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('a4', new T.Float32BufferAttribute(p, 4));
  const mat = glow({ uniforms: { uTime: U.uTime, uA: v(0) }, vertexShader: `attribute vec4 a4; uniform float uTime; varying float vF; void main(){ vec3 B=vec3(90.,55.,90.); vec3 vel=vec3(9.,-46.,3.); vec3 p=mod(a4.xyz*B+vel*uTime-cameraPosition,B)-B*.5+cameraPosition; p+=vel*a4.w*.032; vec4 m=viewMatrix*vec4(p,1.); vF=smoothstep(2.,9.,-m.z)*smoothstep(50.,22.,-m.z); gl_Position=projectionMatrix*m; }`, fragmentShader: 'uniform float uA; varying float vF; void main(){gl_FragColor=vec4(vec3(.55,.66,.85),vF*uA*.20);}' });
  const m = new T.LineSegments(g, mat); m.frustumCulled = false; m.renderOrder = 7; return { group: m, update(a) { m.visible = a > .01; mat.uniforms.uA.value = a; } };
}
export function makeGulls() {
  const n = 8, s = []; // wings as two bent triangles each side
  for (const z of [1, -1]) s.push(.28, 0, 0, -.26, 0, 0, .1, .1, z * .95, -.26, 0, 0, -.22, .1, z * .95, .1, .1, z * .95, .1, .1, z * .95, -.22, .1, z * .95, -.34, 0, z * 2.05);
  s.push(.75, .02, 0, -.5, .0, .14, -.5, 0, -.14, .75, .02, 0, -.2, -.12, 0, -.5, 0, .14, .75, .02, 0, -.5, 0, -.14, -.2, -.12, 0);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(s, 3)); g.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({ color: '#f3f1ea', side: T.DoubleSide, roughness: .9 }); mat.onBeforeCompile = q => { q.uniforms.uT = U.uTime; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat id=instanceMatrix[3][1]*1.7; float gl=smoothstep(-.3,.5,sin(uT*.5+float(gl_InstanceID)*2.)); float w=sin(uT*6.5+float(gl_InstanceID)*1.9)*gl; transformed.y+=abs(position.z)*w*.42+max(abs(position.z)-.95,0.)*(-w*.3-.12);'); };
  const m = new T.InstancedMesh(g, mat, n); m.frustumCulled = false; m.layers.enable(1); const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), p = new T.Vector3(), sc = new T.Vector3();
  return { group: m, update(a, t) { m.visible = a > .01; if (!m.visible) return; for (let i = 0; i < n; i++) { const w = .16 + i * .011, A = t * w + i * .9, R = 46 + i * 6; p.set(Math.cos(A) * R * 1.2 + 4, 24 + i * 2.4 + Math.sin(t * .4 + i) * 3, Math.sin(A) * R); e.set(-.35, -A - Math.PI / 2, 0); q.setFromEuler(e); sc.setScalar(a * 1.15); m4.compose(p, q, sc); m.setMatrixAt(i, m4); } m.instanceMatrix.needsUpdate = true; } };
}
