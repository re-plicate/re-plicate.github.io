// The sea. The ship stays at the origin and the water travels past it.
// The same wave set is evaluated on the GPU (surface, ribbons, grass) and the CPU (ship and boats).
import * as T from './three.vendor.min.js';
import { U, SKY_GLSL, mulberry } from './sky.js';

const v = x => ({ value: x });
//            length, amplitude, heading (radians from +x)
const WAVES = [[92, .50, .12], [61, .42, -.38], [43, .33, .52], [29, .24, -.15], [19, .15, .85], [12.5, .10, -.72], [8.1, .06, .25], [5.3, .035, -1.1]];
const N = WAVES.length;
const W = WAVES.map(([l, a, d]) => ({ k: 2 * Math.PI / l, a, x: Math.cos(d), z: Math.sin(d), w: Math.sqrt(9.81 * 2 * Math.PI / l), ph: l * 1.7 }));

export const OU = {
  uWave: v(W.map(w => new T.Vector4(w.x * w.k, w.z * w.k, w.k, w.a))), uPh: v(new Float32Array(N)), uSea: v(1),
  uDetail: v(null), uFoamT: v(null), uOff: v(new T.Vector2()), uSpeed: v(1),
  uRefl: v(null), uReflM: v(new T.Matrix4()), uReflOn: v(1),
  uGrid: v(0), uBio: v(0), uPrairie: v(0), uPing: v(0), uPaddle: v(0), uCalm: v(0), uLampCol: v(new T.Color('#ffb060')), uLamp: v(0),
};

export const WAVE_GLSL = /* glsl */`
uniform vec4 uWave[${N}]; uniform float uPh[${N}]; uniform float uSea;
vec3 waveAt(vec2 p,float dist){
  vec3 o=vec3(0.);
  for(int i=0;i<${N};i++){
    vec4 w=uWave[i]; float f=dot(w.xy,p)+uPh[i],a=w.w*uSea*exp(-dist*w.z*.018);
    o.y+=a*sin(f); o.xz+=w.xy/w.z*a*.85*cos(f);
  }
  return o;
}
`;

export class Motion {
  constructor() { this.travel = 0; }
  step(dt, speed) {
    this.travel += dt * speed;
    W.forEach((w, i) => { w.ph = (w.ph + dt * (w.k * w.x * speed - w.w)) % (2 * Math.PI); OU.uPh.value[i] = w.ph; });
    // all water textures repeat within 1200 m
    OU.uOff.value.x = this.travel % 1200;
  }
}
export function heightAt(x, z) {
  const s = OU.uSea.value, d = Math.hypot(x, z); let y = 0;
  for (const w of W) y += w.a * s * Math.exp(-d * w.k * .018) * Math.sin(w.k * (w.x * x + w.z * z) + w.ph);
  return y;
}

/* ---------- tiling detail textures ---------- */
function detailTexture(n = 256) {
  const r = mulberry(21), waves = [];
  for (let i = 0; i < 110; i++) {
    const mag = 1.5 + Math.pow(r(), 1.7) * 34, a = (r() + r() + r() - 1.5) * 1.5;
    const kx = Math.round(Math.cos(a) * mag), kz = Math.round(Math.sin(a) * mag), k = Math.hypot(kx, kz);
    if (!k) continue;
    waves.push([kx, kz, Math.pow(k, -1.28), r() * 6.283]);
  }
  const g = new Float32Array(n * n * 2), TWO = 2 * Math.PI / n; let m = 0;
  for (const [kx, kz, a, p] of waves) {
    const amp = a * .06;
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 2) {
      const c = Math.cos((kx * i + kz * j) * TWO + p), s = c + .28 * Math.cos(2 * Math.acos(Math.max(-1, Math.min(1, c))));
      g[o] += kx * amp * s; g[o + 1] += kz * amp * s;
    }
  }
  for (const x of g) m = Math.max(m, Math.abs(x));
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { d[i * 4] = 127.5 + 127.5 * g[i * 2] / m; d[i * 4 + 1] = 127.5 + 127.5 * g[i * 2 + 1] / m; d[i * 4 + 3] = 255; }
  return tile(d, n);
}
function foamTexture(n = 512) {
  const r = mulberry(5), c1 = 14, c2 = 30, mk = c => Float32Array.from({ length: c * c * 2 }, r), P = [mk(c1), mk(c2)];
  const edge = (p, c, x, y) => {
    x *= c; y *= c; const X = x | 0, Y = y | 0; let a = 9, b = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const o = (((Y + j + c) % c) * c + (X + i + c) % c) * 2, dx = X + i + p[o] - x, dy = Y + j + p[o + 1] - y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return b - a;
  };
  const g = [5, 11, 23, 64].map(c => ({ c, v: Float32Array.from({ length: c * c }, r) }));
  const val = ({ c, v }, x, y) => { x *= c; y *= c; const X = x | 0, Y = y | 0; let u = x - X, w = y - Y; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w); const q = (i, j) => v[(j % c) * c + i % c]; return (q(X, Y) * (1 - u) + q(X + 1, Y) * u) * (1 - w) + (q(X, Y + 1) * (1 - u) + q(X + 1, Y + 1) * u) * w; };
  const d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n, f = val(g[0], x, y) * .5 + val(g[1], x, y) * .3 + val(g[2], x, y) * .2;
    const xx = (x + f * .13 + 1) % 1, yy = (y + val(g[1], y, x) * .12 + 1) % 1;
    const web = 1 - Math.min(1, edge(P[0], c1, xx, yy) * 2.1), fine = 1 - Math.min(1, edge(P[1], c2, xx, yy) * 2.2), o = (j * n + i) * 4;
    d[o] = 255 * Math.min(1, (Math.pow(web, 1.8) * .40 + Math.pow(fine, 1.4) * .30) * (.55 + .9 * val(g[1], x, y)) + val(g[2], x, y) * .18 + val(g[3], x, y) * .17); d[o + 1] = 255 * f; d[o + 3] = 255;
  }
  return tile(d, n);
}
function tile(d, n) {
  const t = new T.DataTexture(d, n, n, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

function polarGrid(seg) {
  const radii = [0]; let r = 0;
  while (r < 7200) { r += r < 160 ? .5 + .013 * r : .5 + .013 * 160 + (r - 160) * .06; radii.push(r); }
  const pos = [], idx = [];
  for (const q of radii) for (let i = 0; i < seg; i++) { const a = i / seg * 2 * Math.PI; pos.push(q * Math.cos(a), 0, q * Math.sin(a)); }
  for (let j = 0; j < radii.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

export function makeOcean(low) {
  OU.uDetail.value = detailTexture(); OU.uFoamT.value = foamTexture();
  const mat = new T.ShaderMaterial({
    uniforms: { ...U, ...OU }, side: T.DoubleSide,
    vertexShader: WAVE_GLSL + /* glsl */`
varying vec3 vW; varying vec2 vP; varying float vH; uniform float uSpeed;
void main(){
  vec2 p=position.xz; float dist=length(p);
  vec3 o=waveAt(p,dist);
  float db=23.-p.x, arm=3.+max(db,0.)*.31;
  if(db>0.&&db<500.){ float e=(abs(p.y)-arm)/(1.4+db*.03); o.y+=exp(-e*e)*exp(-db/60.)*.55*uSpeed*min(1.,uSea+.35); }
  vP=p; vH=o.y; vW=vec3(p.x+o.x,o.y,p.y+o.z);
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}`,
    fragmentShader: SKY_GLSL + /* glsl */`
uniform vec4 uWave[${N}]; uniform float uPh[${N}]; uniform float uSea,uSpeed,uGrid,uBio,uPrairie,uPing,uCalm,uReflOn,uLamp,uPaddle;
uniform sampler2D uDetail,uFoamT,uRefl; uniform mat4 uReflM; uniform vec2 uOff; uniform vec3 uDeep,uScatter,uLampCol;
varying vec3 vW; varying vec2 vP; varying float vH;
vec2 det(vec2 p){return texture2D(uDetail,p).xy*2.-1.;}
float hullHalf(float x){
  float s=clamp(x/25.,-1.,1.);
  return 5.7*(s>.05?pow(max(0.,1.-pow((s-.05)/.95,2.2)),.75):1.-.35*pow((.05-s)/1.05,2.6));
}
void main(){
  vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
  float rd=length(vP);
  vec2 g=vec2(0.); float J=0.;
  for(int i=0;i<${N};i++){
    vec4 w=uWave[i]; float f=dot(w.xy,vP)+uPh[i],a=w.w*uSea*exp(-rd*w.z*.018);
    a*=1.-.65*smoothstep(200.,2200.,dist);
    g+=w.xy*a*cos(f); J+=w.z*a*sin(f);
  }
  vec2 q=vP+uOff; float t=uTime;
  float near=1./(1.+dist*.006);
  vec2 d1=det(q/40.+vec2(-t*.021,t*.006)), d2=det(q.yx*vec2(1.,-1.)/24.+vec2(t*.012,-t*.03)), d3=det(q/8.+vec2(-t*.07,t*.02)), d4=det(q/300.+vec2(-t*.004,0.));
  float rough=mix(.45,1.35,clamp(uSea*.6,0.,1.))*(1.-uCalm*.82);
  vec2 fine=(d1*.42+vec2(-d2.y,d2.x)*.34)*mix(.55,1.,near)+d3*.34*near+d4*.22;
  vec3 N=normalize(vec3(-(g+fine*.30*rough)*vec2(1.),1.).xzy);
  N=normalize(mix(N,vec3(0.,1.,0.),smoothstep(400.,5000.,dist)*.55));
  float NV=max(dot(N,V),.02);
  float F=.02+.98*pow(1.-NV,5.); F=mix(F,min(F,.62),smoothstep(60.,1500.,dist)*.6*rough);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.015; R=normalize(R);
  vec3 refl=skyAll(R,1.5+2.5*smoothstep(30.,600.,dist));
  if(uReflOn>.5&&dist<420.){
    vec4 rp=uReflM*vec4(vW.x,vW.y*.35,vW.z,1.);
    vec2 ruv=rp.xy/rp.w+N.xz*vec2(.10,.16)*min(1.,28./dist+.18);
    if(ruv.x>0.&&ruv.x<1.&&ruv.y>0.&&ruv.y<1.){vec4 s=texture2D(uRefl,ruv);refl=mix(refl,refl*(1.-min(s.a,1.))+min(s.rgb,vec3(6.)),.92);}
  }
  // water body: deep colour plus light scattered through the crests
  float crest=clamp(vH/(1.1*uSea+.25)*.5+.5,0.,1.);
  float back=pow(max(dot(-V,uKey*vec3(1.,.3,1.)),0.),3.);
  vec3 lit=uKeyCol*.30+uAmb*.55;
  vec3 body=uDeep*(.55+lit)+uScatter*lit*(.10+.35*crest*crest*(.35+back*2.2)*(1.-NV*.4)+.16*max(N.x*uKey.x+N.z*uKey.z,0.));
  vec3 col=mix(body,refl,F);
  // sun or moon glitter
  vec3 H=normalize(uKey+V); float nh=max(dot(N,H),0.);
  float sp=mix(700.,150.,min(smoothstep(0.,700.,dist)*rough,1.));
  col+=uKeyCol*(pow(nh,sp)*sp*.010+pow(nh,sp*.16)*.035)*mix(1.,.22,smoothstep(.15,.75,uKey.y))*smoothstep(-.02,.05,uKey.y)*(.35+F);
  // foam: whitecaps, bow wave, hull wash and the long wake
  vec4 ft=texture2D(uFoamT,q/12.+fine*.015), ft2=texture2D(uFoamT,q/30.+.3);
  float caps=smoothstep(.20,.62,J+(ft2.g-.5)*.42)*smoothstep(.75,1.9,uSea)*(1.-smoothstep(300.,1200.,dist));
  float db=23.-vP.x,az=abs(vP.y),hh=hullHalf(vP.x),wk=0.;
  if(db>-3.&&db<420.){
    float arm=3.+max(db,0.)*.31;
    float ae=(az-arm)/(1.1+max(db,0.)*.035); wk+=exp(-ae*ae)*exp(-max(db,0.)/55.)*.85*step(0.,db);
    float sd=az-hh; wk+=smoothstep(2.2,-.4,sd)*step(-25.5,vP.x)*(.45+.55*smoothstep(8.,24.,vP.x));
    float da=-(vP.x+23.); float wd=4.2+max(da,0.)*.05;
    wk+=smoothstep(-1.,3.,da)*exp(-max(da,0.)/120.)*smoothstep(wd,wd*.25,az+(ft2.g-.5)*3.)*1.05;
  }
  if(uPaddle>.01){ float pd=-(vP.x-3.), pz=(az-7.3)/(1.5+max(pd,0.)*.03); wk+=uPaddle*smoothstep(-2.,2.,pd)*exp(-max(pd,0.)/42.)*exp(-pz*pz)*1.15; }
  wk*=uSpeed;
  float fm=clamp(caps+wk,0.,1.15);
  float tx=ft.r*.62+ft.g*.30+texture2D(uFoamT,q.yx/4.8).r*.22;
  float foam=(smoothstep(1.0-fm,1.42-fm,tx)*.85+.28*fm*fm*tx)*step(.02,fm);
  vec3 fc=(uAmb*.75+uKeyCol*.24*max(dot(N,uKey),.15))*vec3(.95,.98,1.);
  col=mix(col,fc,foam*.88);
  // warm light the lantern throws on the water
  float lr=length(vP-vec2(-22.,0.)); col+=uLampCol*uLamp*(.14+foam*.6)*exp(-lr*lr/520.)*.35;
  // living light in the neural sea
  col+=vec3(.05,.62,.80)*uBio*(foam*1.3+smoothstep(.22,.6,J+(ft2.g-.5)*.6)*.5*ft.r);
  // blueprint grid, before the ship is built
  if(uGrid>.01){
    vec2 a=abs(fract(q/6.-.5)-.5)/fwidth(q/6.),b=abs(fract(q/30.-.5)-.5)/fwidth(q/30.);
    float ln=(1.-min(min(a.x,a.y),1.))*.28+(1.-min(min(b.x,b.y),1.))*.6;
    col+=vec3(.45,.72,1.)*ln*uGrid*exp(-rd/85.)*.55;
  }
  // sensing pulses that spread out from the ship
  if(uPing>.01){
    float e=abs(length((vP+vec2(17.4,0.))*vec2(.8,1.))-mod(t*14.,120.));
    float e2=abs(length((vP+vec2(17.4,0.))*vec2(.8,1.))-mod(t*14.+60.,120.));
    col+=vec3(1.,.55,.28)*uPing*(exp(-e*e*5.)*exp(-mod(t*14.,120.)/38.)+exp(-e2*e2*5.)*exp(-mod(t*14.+60.,120.)/38.))*.8;
  }
  // the sea becomes tallgrass prairie
  if(uPrairie>.001){
    float front=mix(2600.,-170.,pow(uPrairie,.35));
    float m=smoothstep(front-60.,front+60.,vP.x+(ft2.g-.5)*70.);
    float wind=texture2D(uFoamT,q/150.+vec2(-t*.035,0.)).g, row=texture2D(uFoamT,q/8.).g, big=texture2D(uFoamT,q/600.).g;
    vec3 gold=mix(vec3(.30,.19,.06),vec3(.86,.60,.22),smoothstep(.25,.8,wind*.65+row*.35));
    gold=mix(gold,vec3(.34,.36,.12),smoothstep(.5,.72,big)*.6);
    float sh=.55+.45*clamp(crest+(wind-.5),0.,1.);
    vec3 gr=gold*(uAmb*.6+uKeyCol*(.20+.32*pow(max(dot(-V,uKey),0.),4.)+.12*max(dot(N,uKey),0.)))*sh;
    float keep=smoothstep(5.2,9.,az-hh*step(-25.,vP.x)*step(vP.x,27.)-max(-(vP.x+23.),0.)*.02);
    if(vP.x>27.) keep=1.;
    col=mix(col,gr,m*mix(.0,1.,keep)*.97);
  }
  float fog=1.-exp(-pow(dist/2600.,1.35)); fog=max(fog,smoothstep(3500.,6800.,dist));
  vec3 fd=normalize(vec3(-V.x,.012,-V.z));
  col=mix(col,skyBase(fd),fog);
  gl_FragColor=vec4(col,1.);
}`,
  });
  const m = new T.Mesh(polarGrid(low ? 200 : 340), mat); m.frustumCulled = false; return m;
}

/* ---------- planar reflection of ship, boats and lighthouse ---------- */
export class Mirror {
  constructor(w, h) {
    this.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 0 });
    this.cam = new T.PerspectiveCamera(); this.cam.layers.set(1);
    OU.uRefl.value = this.rt.texture;
  }
  size(w, h) { this.rt.setSize(Math.max(2, w | 0), Math.max(2, h | 0)); }
  render(renderer, scene, camera) {
    const c = this.cam, p = new T.Vector3().setFromMatrixPosition(camera.matrixWorld), q = new T.Vector3(), look = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    if (p.y < .2) return;
    q.copy(p).add(look); c.position.set(p.x, -p.y, p.z);
    c.up.set(0, 1, 0).applyQuaternion(camera.quaternion); c.up.y *= -1;
    c.lookAt(q.x, -q.y, q.z); c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix);
    OU.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // clip everything below the surface with an oblique near plane
    const pl = new T.Plane().setFromNormalAndCoplanarPoint(new T.Vector3(0, 1, 0), new T.Vector3(0, -.15, 0)).applyMatrix4(c.matrixWorldInverse);
    const cp = new T.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = c.projectionMatrix.elements;
    const k = new T.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    cp.multiplyScalar(2 / cp.dot(k)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
    const a = renderer.getClearAlpha(), bg = scene.background;
    scene.background = null; renderer.setClearAlpha(0);
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null);
    renderer.setClearAlpha(a); scene.background = bg;
  }
}
