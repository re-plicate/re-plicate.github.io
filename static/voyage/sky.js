// Time of day, sky dome and volumetric clouds.
// Every other shader samples the same sky functions, so water, fog and light always agree.
import * as T from './three.vendor.min.js';

const C = (hex, k = 1) => new T.Color(hex).multiplyScalar(k);
const v = x => ({ value: x });

// Uniforms shared by all custom shaders.
export const U = {
  uTime: v(0),
  uSun: v(new T.Vector3(1, 0.2, 0)), uMoon: v(new T.Vector3(-1, 0.2, 0)),
  uKey: v(new T.Vector3(1, 0.2, 0)), uKeyCol: v(new T.Color()),
  uZenith: v(new T.Color()), uMid: v(new T.Color()), uHorizon: v(new T.Color()),
  uGlow: v(new T.Color()), uAmb: v(new T.Color()),
  uCloudLit: v(new T.Color()), uCloudShade: v(new T.Color()),
  uDeep: v(new T.Color()), uScatter: v(new T.Color()),
  uStars: v(0), uMoonI: v(0), uSunI: v(0), uFlash: v(0),
  uCloud: v(null),
};

// hour, zenith, mid, horizon, glow, key light, key strength, ambient, cloud lit, cloud shade, deep water, scatter, stars
const KEYS = [
  [0,    '#040914', '#0b1a36', '#1c3558', '#000000', '#9fbcf0', 0.55, '#22365c', '#3d5580', '#0b1428', '#020a14', '#07283a', 1],
  [4,    '#060c1c', '#142447', '#33405f', '#1a0d10', '#9fbcf0', 0.45, '#24365c', '#46547c', '#0f1830', '#030c18', '#082a3c', 0.9],
  [5.1,  '#12224a', '#4a5482', '#b98287', '#b0523c', '#c9b4d8', 0.35, '#4a5580', '#a8809a', '#2b335a', '#06182a', '#0e3a4c', 0.35],
  [5.9,  '#27447a', '#8f8fae', '#f4ad7e', '#ff8a48', '#ffae78', 1.2,  '#6d7799', '#f0b08e', '#57587e', '#0a2438', '#17505c', 0.03],
  [6.7,  '#3668a6', '#a8b7c6', '#ffd3a1', '#ffa95c', '#ffc890', 2.9,  '#8b9ab5', '#ffdcb4', '#7f86a0', '#0a2c44', '#1d6068', 0],
  [8.5,  '#2767b4', '#7cb0dd', '#d3e2ea', '#ffe2b4', '#ffeed2', 3.6,  '#9db7d2', '#ffffff', '#93a8c0', '#07304f', '#15657a', 0],
  [12,   '#1b59ad', '#5b9bd6', '#c0daea', '#fff0d4', '#fff8ea', 4.0,  '#a6c2de', '#ffffff', '#93adc9', '#06345a', '#127088', 0],
  [15.6, '#2560a8', '#78a6d0', '#dadfdc', '#ffe0ac', '#ffeac6', 3.6,  '#a0b4cc', '#fffaf0', '#929fb6', '#07304f', '#15657a', 0],
  [17.2, '#335c97', '#b3a3a4', '#ffc583', '#ff9a45', '#ffb670', 3.0,  '#8f93ab', '#ffd2a0', '#7a7590', '#0a2840', '#235a60', 0],
  [18.0, '#2a4276', '#9a6f86', '#fb8e52', '#ff6a2c', '#ff9154', 1.9,  '#6e6a8c', '#ff9e70', '#553f63', '#0a1c34', '#2a4452', 0.02],
  [18.9, '#14224a', '#463f6c', '#a05a5e', '#a03c28', '#c07a70', 0.45, '#3e4470', '#8a5870', '#231f42', '#061224', '#123244', 0.35],
  [20.2, '#050b1a', '#0e1d3c', '#23395c', '#10080a', '#9fbcf0', 0.5,  '#22365c', '#3d5580', '#0b1428', '#020a14', '#07283a', 0.95],
  [24,   '#040914', '#0b1a36', '#1c3558', '#000000', '#9fbcf0', 0.55, '#22365c', '#3d5580', '#0b1428', '#020a14', '#07283a', 1],
].map(k => ({
  h: k[0], uZenith: C(k[1]), uMid: C(k[2]), uHorizon: C(k[3]), uGlow: C(k[4]), uKeyCol: C(k[5], k[6]),
  uAmb: C(k[7]), uCloudLit: C(k[8]), uCloudShade: C(k[9]), uDeep: C(k[10]), uScatter: C(k[11]), stars: k[12],
}));
const STORM = {
  uZenith: C('#06080d'), uMid: C('#0b1017'), uHorizon: C('#1a222c'), uGlow: C('#000000'), uKeyCol: C('#7d92b8', 0.22),
  uAmb: C('#1a2433'), uCloudLit: C('#27303d'), uCloudShade: C('#05070b'), uDeep: C('#01060a'), uScatter: C('#06202a'),
};
const NAMES = ['uZenith', 'uMid', 'uHorizon', 'uGlow', 'uKeyCol', 'uAmb', 'uCloudLit', 'uCloudShade', 'uDeep', 'uScatter'];
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export function setTime(hour, storm) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = ss(a.h, b.h, h);
  for (const n of NAMES) U[n].value.copy(a[n]).lerp(b[n], t).lerp(STORM[n], storm);
  U.uStars.value = (a.stars + (b.stars - a.stars) * t) * (1 - storm);
  const th = (h - 6) / 12 * Math.PI;
  const sun = U.uSun.value.set(Math.cos(th), Math.sin(th) * 0.95, 0.42).normalize();
  U.uMoon.value.set(-Math.cos(th) * 0.9, -Math.sin(th) * 0.8, -0.62).normalize();
  const dayness = ss(-0.10, 0.02, sun.y);
  U.uSunI.value = dayness * (1 - storm);
  U.uMoonI.value = (1 - ss(-0.06, 0.12, sun.y)) * ss(-0.02, 0.12, U.uMoon.value.y) * (1 - storm);
  // The key light is the sun by day and the moon by night; it fades while they trade places.
  const useSun = sun.y > -0.075;
  U.uKey.value.copy(useSun ? sun : U.uMoon.value);
  if (U.uKey.value.y < 0.045) { U.uKey.value.y = 0.045; U.uKey.value.normalize(); }
  const swap = ss(0.0, 0.07, Math.abs(sun.y + 0.075));
  U.uKeyCol.value.multiplyScalar(swap);
  if (U.uFlash.value > 0.001) {
    const f = U.uFlash.value;
    U.uAmb.value.add(C('#9fb4dc', 0.5 * f)); U.uCloudLit.value.add(C('#aebfe6', 0.55 * f));
    U.uHorizon.value.add(C('#8ea4cc', 0.16 * f)); U.uMid.value.add(C('#7f95c0', 0.10 * f));
  }
  return { night: 1 - ss(-0.05, 0.16, sun.y), sunY: sun.y };
}

export const SKY_GLSL = /* glsl */`
uniform vec3 uSun,uMoon,uKey,uKeyCol,uZenith,uMid,uHorizon,uGlow,uAmb,uCloudLit,uCloudShade;
uniform float uTime,uStars,uMoonI,uSunI;
uniform sampler2D uCloud;
vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uHorizon,uMid,smoothstep(0.,.22,h));
  c=mix(c,uZenith,smoothstep(.08,.66,h));
  float s=max(dot(d,uSun),0.),m=max(dot(d,uMoon),0.);
  c+=uGlow*(pow(s,5.)*.20+pow(s,40.)*.30+pow(s,500.)*.8);
  float az=dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4));
  c+=uGlow*.28*pow(max(az,0.),4.)*exp(-h*8.)*(1.-smoothstep(.25,.6,uSun.y));
  c+=vec3(.55,.68,.95)*uMoonI*(pow(m,24.)*.07+pow(m,400.)*.35);
  return c;
}
vec4 cloudAt(vec3 d,float lod){
  float el=asin(clamp(d.y,0.,1.))/1.5707963;
  return textureLod(uCloud,vec2(atan(d.z,d.x)/6.2831853+.5,sqrt(el)),lod);
}
vec3 skyAll(vec3 d,float lod){
  vec3 c=skyBase(d);
  vec4 k=cloudAt(d,lod);
  float s=max(dot(d,uSun),0.),m=max(dot(d,uMoon),0.);
  vec3 cl=mix(uCloudShade,uCloudLit,k.r);
  cl+=uGlow*pow(s,9.)*(1.-k.a*.8)*.9+vec3(.5,.62,.9)*uMoonI*pow(m,14.)*(1.-k.a*.75)*.5;
  cl=mix(cl,skyBase(normalize(vec3(d.x,.01,d.z))),exp(-max(d.y,0.)*11.)*.72);
  return mix(c,cl,k.a*smoothstep(.0,.035,d.y));
}
`;

/* ---------- 3D noise for the clouds ---------- */
function noise3D(n) {
  const rnd = mulberry(7), data = new Uint8Array(n * n * n * 2);
  const cells = [4, 8, 16].map(c => {
    const p = new Float32Array(c * c * c * 3);
    for (let i = 0; i < p.length; i++) p[i] = rnd();
    return { c, p };
  });
  const worley = ({ c, p }, x, y, z) => {
    x *= c; y *= c; z *= c;
    const X = x | 0, Y = y | 0, Z = z | 0; let m = 9;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const o = (((Z + k + c) % c) * c + ((Y + j + c) % c)) * c + ((X + i + c) % c);
      const dx = X + i + p[o * 3] - x, dy = Y + j + p[o * 3 + 1] - y, dz = Z + k + p[o * 3 + 2] - z;
      const d = dx * dx + dy * dy + dz * dz; if (d < m) m = d;
    }
    return 1 - Math.min(1, Math.sqrt(m));
  };
  const grids = [3, 6, 12].map(c => ({ c, g: Float32Array.from({ length: c * c * c }, () => rnd()) }));
  const f = t => t * t * (3 - 2 * t), L = (a, b, t) => a + (b - a) * t;
  const value = ({ c, g }, x, y, z) => {
    x *= c; y *= c; z *= c;
    const X = x | 0, Y = y | 0, Z = z | 0, u = f(x - X), w = f(y - Y), q = f(z - Z);
    const X1 = (X + 1) % c, Y1 = (Y + 1) % c, Z1 = (Z + 1) % c, G = (i, j, k) => g[(k * c + j) * c + i];
    return L(L(L(G(X, Y, Z), G(X1, Y, Z), u), L(G(X, Y1, Z), G(X1, Y1, Z), u), w),
             L(L(G(X, Y, Z1), G(X1, Y, Z1), u), L(G(X, Y1, Z1), G(X1, Y1, Z1), u), w), q);
  };
  let o = 0;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n, z = k / n;
    const w0 = worley(cells[0], x, y, z), w1 = worley(cells[1], x, y, z), w2 = worley(cells[2], x, y, z);
    const p = value(grids[0], x, y, z) * 0.55 + value(grids[1], x, y, z) * 0.3 + value(grids[2], x, y, z) * 0.15;
    data[o++] = Math.min(255, Math.max(0, (p * 0.55 + (w0 * 0.65 + w1 * 0.35) * 0.45) * 255));
    data[o++] = Math.min(255, (w1 * 0.6 + w2 * 0.4) * 255);
  }
  const t = new T.Data3DTexture(data, n, n, n);
  t.format = T.RGFormat; t.type = T.UnsignedByteType;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
export function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/* ---------- Clouds: ray-marched a strip at a time into a panoramic texture ---------- */
export class Clouds {
  constructor(renderer, low) {
    this.r = renderer; this.W = low ? 1024 : 2048; this.H = low ? 320 : 512; this.n = low ? 10 : 8; this.i = 0;
    const mk = () => new T.WebGLRenderTarget(this.W, this.H, {
      depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter,
      wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping,
    });
    this.front = mk(); this.back = mk();
    this.mat = new T.ShaderMaterial({
      glslVersion: T.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { uN: v(noise3D(64)), uL: v(new T.Vector3()), uW: v(0), uCover: v(0.5), uSteps: v(low ? 18 : 30) },
      vertexShader: 'out vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */`
precision highp float; precision highp sampler3D;
in vec2 q; out vec4 o; uniform sampler3D uN; uniform vec3 uL; uniform float uW,uCover,uSteps;
const float R=1100.,B=1.15,TP=2.9;
float den(vec3 p,float hi){
  float h=(p.y-B)/(TP-B);
  vec3 s=vec3(p.x+uW,p.y*1.25,p.z+uW*.25);
  float big=texture(uN,s*.021+vec3(.2,.6,.1)).r;
  float n=texture(uN,s*.085).r;
  float cov=mix(.60,.30,uCover)-(big-.5)*.62;
  float prof=smoothstep(0.,.10,h)*smoothstep(1.,.28,h);
  float d=n-cov-(1.-prof)*.42;
  if(d<=0.) return 0.;
  if(hi>.5) d-=(1.-texture(uN,s*.34).g)*.16;
  return clamp(d*5.,0.,1.);
}
float shell(float y,float H){float c=max(1.-y*y,1e-5);return (-y+sqrt(y*y+2.*H*c/R))*R/c;}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  float el=q.y*q.y*1.5707963,a=(q.x-.5)*6.2831853;
  vec3 d=vec3(cos(a)*cos(el),sin(el),sin(a)*cos(el));
  float t0=shell(d.y,B),t1=min(shell(d.y,TP),t0+16.);
  float dt=(t1-t0)/uSteps,t=t0+dt*hash(gl_FragCoord.xy),T1=1.,lum=0.,w=0.;
  float c=1.-d.y*d.y;
  for(float i=0.;i<uSteps;i++){
    vec3 p=d*t; p.y+=t*t*c/(2.*R);
    float s=den(p,1.);
    if(s>.001){
      float h=(p.y-B)/(TP-B),od=0.;
      for(float j=1.;j<4.5;j++) od+=den(p+uL*j*j*.07,0.)*j*.5;
      float beer=exp(-od*.75),li=mix(beer,beer*(1.-exp(-s*4.)),.35)*.86+h*.22;
      float ab=1.-exp(-s*dt*5.5);
      lum+=li*ab*T1; w+=ab*T1; T1*=1.-ab;
      if(T1<.02) break;
    }
    t+=dt;
  }
  float alpha=1.-T1; lum=w>0.?lum/w:.9;
  // thin, high cirrus
  float tc=shell(d.y,7.); vec3 pc=d*tc;
  float ci=texture(uN,vec3(pc.x*.006+uW*.01,.3,pc.z*.022)).r*.6+texture(uN,vec3(pc.x*.02,.7,pc.z*.07+uW*.01)).r*.4;
  float ca=smoothstep(.50,.78,ci)*.42*smoothstep(.04,.3,d.y);
  lum=mix(.95,lum,alpha/max(alpha+ca*(1.-alpha),1e-3));
  o=vec4(lum,0.,0.,alpha+ca*(1.-alpha));
}`,
    });
    this.scene = new T.Scene(); this.cam = new T.Camera();
    this.scene.add(Object.assign(new T.Mesh(new T.PlaneGeometry(2, 2), this.mat), { frustumCulled: false }));
    this.full();
  }
  strip(i) {
    const w = this.W / this.n, r = this.r, pa = r.autoClear;
    this.back.scissorTest = true; this.back.scissor.set(Math.floor(i * w), 0, Math.ceil(w), this.H);
    r.autoClear = false; r.setRenderTarget(this.back); r.render(this.scene, this.cam); r.setRenderTarget(null); r.autoClear = pa;
  }
  swap() { [this.front, this.back] = [this.back, this.front]; U.uCloud.value = this.front.texture; }
  snap(cover, drift) { const u = this.mat.uniforms; u.uL.value.copy(U.uKey.value); u.uCover.value = cover; u.uW.value = drift; }
  full(cover = 0.45, drift = 0) { this.snap(cover, drift); for (let i = 0; i < this.n; i++) this.strip(i); this.swap(); this.i = 0; }
  update(cover, drift) {
    if (this.i === 0) this.snap(cover, drift);
    this.strip(this.i);
    if (++this.i >= this.n) { this.i = 0; this.swap(); }
  }
}

export function makeDome() {
  const m = new T.Mesh(new T.SphereGeometry(7000, 48, 32), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: SKY_GLSL + /* glsl */`
varying vec3 d;
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
  vec3 v=normalize(d); vec3 c=skyAll(v,0.);
  float a=cloudAt(v,0.).a*smoothstep(0.,.035,v.y),open=1.-a;
  if(uStars>.01&&v.y>-.02){
    vec3 g=v*210.,id=floor(g); float r=h31(id);
    vec3 o=fract(g)-.5-(vec3(h31(id+7.),h31(id+13.),h31(id+29.))-.5)*.5;
    float st=step(.972,r)*smoothstep(.22,.0,length(o))*(.35+1.6*pow(fract(r*91.7),6.));
    st*=.75+.25*sin(uTime*2.2+r*900.);
    float bd=dot(v,normalize(vec3(.35,.45,.82)))*3.2,band=exp(-bd*bd);
    float mw=band*(n3(v*6.)*.6+n3(v*17.)*.4);
    c+=uStars*open*smoothstep(0.,.18,v.y)*(vec3(.85,.92,1.)*st*1.5+vec3(.20,.24,.38)*mw*mw*.55);
  }
  float s=dot(v,uSun); c+=uSunI*open*vec3(1.,.86,.66)*(uGlow+.35)*22.*smoothstep(.99991,.99995,s);
  float m=dot(v,uMoon);
  if(uMoonI>.01&&m>.9990){
    float disc=smoothstep(.99962,.99967,m);
    float cr=.72+.28*n3(v*140.)+.18*n3(v*330.)-.1;
    c=mix(c,vec3(.95,.96,1.)*1.7*cr,disc*uMoonI*(1.-a*.85));
  }
  gl_FragColor=vec4(c,1.);
}`,
  }));
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}
