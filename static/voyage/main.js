// The Voyage: scroll position drives one continuous state (hour, sea, scenes, camera).
import * as T from './three.vendor.min.js';
import { U, setTime, Clouds, makeDome } from './sky.js';
import { OU, Motion, heightAt, makeOcean, Mirror } from './ocean.js';
import { makeShip, SU } from './ship.js';
import { makeSteamer, makeModern, makeFuture } from './fleet.js';
import * as S from './scenes.js';
import { CARDS } from './cards.js';

const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const env = (a, b, c, d, x) => ss(a, b, x) * (1 - ss(c, d, x));
const mix = (a, b, t) => a + (b - a) * t;
const damp = (a, b, l, dt) => mix(a, b, 1 - Math.exp(-l * dt));
const track = keys => p => { let i = 0; while (i < keys.length - 2 && keys[i + 1][0] <= p) i++; const a = keys[i], b = keys[i + 1], t = ss(a[0], b[0], p); return a.length === 2 ? mix(a[1], b[1], t) : a.slice(1).map((x, j) => mix(x, b[j + 1], t)); };

/* ---------- the script of the voyage: p = chapter + progress inside it ---------- */
const HOUR = track([[0, 5.98], [.6, 6.75], [1, 8.6], [1.3, 11.4], [1.85, 13.8], [2.05, 16.2], [2.3, 17.05], [2.85, 17.85], [3.06, 20.4], [3.2, 22.6], [3.95, 24.3], [4.2, 25], [4.9, 27.0], [5.15, 28.75], [5.9, 29.35], [6.2, 30.15], [6.9, 30.75], [7.15, 31.3], [9, 31.3]]);
const SEA = track([[0, .5], [1, .55], [2, .7], [2.8, 1.0], [3.08, 2.0], [3.5, 2.25], [3.9, 1.25], [4.15, .7], [5, .4], [5.2, .10], [5.8, .10], [6.1, .5], [7, .75], [9, .85]]);
const COVER = track([[0, .52], [1, .50], [1.8, .46], [2.3, .62], [2.9, .8], [3.1, 1.2], [3.6, 1.1], [4.1, .34], [5, .25], [5.9, .34], [6.3, .55], [7.2, .55], [9, .55]]);
const SPEED = track([[0, 1.5], [.6, 5], [1, 7], [2, 6], [3, 5.5], [4, 6], [5.1, 4], [5.9, 4], [6.2, 5.5], [9, 7]]);
//                 p    az   el  dist  tx  ty  tz fov
const CAM = track([
  [0, 46, 4.5, 86, 1, 17, 0, 38], [.35, 60, 6, 78, 1, 15, 0, 38], [.8, 100, 8, 96, 0, 17, 0, 38],
  [1.2, 150, 26, 118, 4, 8, 0, 40], [1.8, 172, 33, 140, 12, 2, 0, 40],
  [2.2, 52, 5, 98, 1, 20, 0, 38], [2.8, 30, 4.5, 96, 3, 20, 0, 38],
  [3.1, -28, 4, 78, 2, 13, 0, 40], [3.42, -112, 5, 84, 0, 13, 0, 40], [3.8, -181, 17, 116, 26, 9, 4, 42], [4.0, -184, 18, 114, 22, 10, 2, 42],
  [4.3, -206, 20, 104, 6, 8, 0, 42], [4.85, -226, 15, 98, 2, 11, 0, 42],
  [5.22, -184, 13, 116, -6, 11, 10, 42], [5.6, -176, 11, 112, -6, 12, 9, 42], [5.88, -190, 8, 96, 0, 15, 1, 42],
  [6.22, -192, 8, 92, 10, 14, 0, 42], [6.66, -304, 5.5, 72, 5, 12, 0, 40], [6.9, -312, 5, 74, 5, 13, 0, 40],
  [7.24, -250, 9, 104, 8, 16, -2, 44], [7.6, -219, 12, 124, 18, 17, -8, 44], [9, -219, 12, 124, 18, 17, -8, 44],
]);
// one ship, four generations: each sweep runs from the stern lantern to the bow
const SWEEPS = [[3.46, 3.92], [4.93, 5.16], [6.97, 7.22]], SWEEP_COL = [[2.4, 1.0, .32], [.45, .80, 1.25], [.40, 1.0, 1.4]];
const VIEWS = { bow: [22, 3, 27, 22, 10.5, 0, 46], deck: [177, 2.5, 27, 6.5, 9.0, 2.4, 64], deckS: [172, 6, 20, 8.6, 8.4, -.6, 66], deckF: [176, 13, 13.5, -12.2, 8.2, 0, 62], aerial: [180, 64, 150, 8, 4, 0, 42] };
const HOLD = [0, 1.5, 2.72, 3.84, 4.6, 5.5, 6.74, 7.6];

/* ---------- setup ---------- */
const root = document.documentElement, canvas = $('#sea');
const coarse = matchMedia('(pointer:coarse)').matches, low = coarse || innerWidth < 760 || new URLSearchParams(location.search).has('low');
const still = new URLSearchParams(location.search).has('still'), embed = new URLSearchParams(location.search).has('embed');
// on phones and tablets every gesture on the scene belongs to the camera, so the page itself never scrolls
const touch = coarse && !embed; if (touch) root.classList.add('touch');
let renderer;
try { renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: still }); } catch { renderer = null; }

export async function start() {
  if (!renderer) throw new Error('WebGL is not available');
  const tick = () => new Promise(r => setTimeout(r, 16)), load = (t, f) => { $('#load-bar').style.transform = `scaleX(${f})`; $('#load-text').textContent = t; return tick(); };
  renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.setClearColor(0, 0);
  const phone = Math.min(screen.width, screen.height) < 600 && coarse, dprMax = Math.min(devicePixelRatio || 1, phone ? 2 : low ? 1.4 : 1.6); let dpr = Math.min(dprMax, phone ? 1.6 : low ? 1.25 : 1.4);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 1, .5, 9000); camera.layers.enable(1);
  scene.fog = new T.FogExp2(0xffffff, .0009);

  await load('Charting the sky', .12); setTime(6, 0);
  const clouds = new Clouds(renderer, low), dome = makeDome(); scene.add(dome);
  await load('Filling the sea', .34); const ocean = makeOcean(low); scene.add(ocean); const motion = new Motion(), mirror = new Mirror(512, 320);
  await load('Cutting the sails', .55); const ship = makeShip(low); const shipG = ship.group; scene.add(shipG);
  await load('Laying the next keels', .66); const steam = makeSteamer(ship, low), modern = makeModern(ship), future_ = makeFuture(ship, low), fleet = [steam, modern, future_]; for (const f of fleet) { f.group.traverse(o => o.layers.enable(1)); shipG.add(f.group); }
  await load('Lighting the lamps', .78);
  const traffic = S.makeTraffic(), routes = S.makeRoutes(), eeg = S.makeEEG(low), halos = S.makeHalos(24), boats = S.makeLanternBoats(), robots = S.makeRobots(), twin = S.makeTwin(), ghostM = S.makePointShip(modern.sources, low), ghostF = S.makePointShip(future_.sources, low), frames = new S.Frames(low), agent = S.makeAgent(), prairie = S.makePrairie(low), land = S.makeLandfall(), rain = S.makeRain(low), gulls = S.makeGulls();
  for (const o of [traffic, routes, eeg, halos, boats, robots, twin, ghostM, ghostF, frames, prairie, rain, gulls]) scene.add(o.group);
  scene.add(land.root, agent.orb, agent.link.group); ghostF.group.layers.disable(1);

  const key = new T.DirectionalLight(), hemi = new T.HemisphereLight(0xffffff, 0x223344, 1), lamp = new T.PointLight('#ff9d48', 0, 60, 1.7), lamp2 = new T.PointLight('#ff9d48', 0, 46, 1.8), front = new T.PointLight('#ff9d48', 0, 40, 1.8);
  key.castShadow = true; key.shadow.mapSize.setScalar(low ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -44, right: 44, top: 44, bottom: -40, near: 10, far: 260 }); key.shadow.bias = -.0006; key.shadow.normalBias = .08;
  for (const l of [key, hemi, lamp, lamp2, front]) l.layers.enable(1);
  lamp.position.copy(ship.lampAt).add(new T.Vector3(1.8, .8, 0)); lamp2.position.set(-6, 7.2, 0); front.position.set(16, 8.2, 0); shipG.add(lamp, lamp2, front); scene.add(key, key.target, hemi);

  /* ---------- image pipeline ---------- */
  const target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: low ? 2 : 4 }), composer = new T.EffectComposer(renderer, target);
  composer.addPass(new T.RenderPass(scene, camera)); const bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), .30, .75, 1.0); composer.addPass(bloom);
  // one invalid pixel must never spread through the blur
  bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); if(!(texel.r>=0.&&texel.r<9e3&&texel.g>=0.&&texel.g<9e3&&texel.b>=0.&&texel.b<9e3)) texel=vec4(0.); texel.rgb=min(texel.rgb,vec3(24.));');
  const grade = new T.ShaderPass(new T.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uExp: { value: 1 }, uVig: { value: .3 }, uCool: { value: 0 }, uT: U.uTime }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: /* glsl */`
uniform sampler2D tDiffuse; uniform float uExp,uVig,uCool,uT; varying vec2 q;
vec3 aces(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081; c=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
void main(){ vec3 c=max(texture2D(tDiffuse,q).rgb,0.)*uExp; vec2 v=q-.5; c*=1.-uVig*smoothstep(.15,.95,dot(v,v)*2.2);
 c=aces(c*1.45); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.10); c=mix(c,c*vec3(.90,.98,1.10),uCool);
 c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
 c+=(fract(sin(dot(gl_FragCoord.xy+uT,vec2(12.9898,78.233)))*43758.5453)-.5)/255.*1.5; gl_FragColor=vec4(c,1.); }` })); composer.addPass(grade);

  let W = 0, H = 0;
  function fit() { if (W !== (canvas.clientWidth || innerWidth) || H !== (canvas.clientHeight || innerHeight)) resize(); else measure(); }   // Safari reports a resize whenever its toolbar moves
  function resize() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); composer.setPixelRatio(dpr); composer.setSize(W, H); bloom.setSize(W * dpr * .5, H * dpr * .5);
    mirror.size(W * dpr * .5, H * dpr * .5); camera.aspect = W / H; S.RES.value.set(W, H); halos.mat.uniforms.uH.value = H * dpr; ghostM.u.uH.value = ghostF.u.uH.value = steam.smoke.u.uH.value = H * dpr; measure();
  }

  /* ---------- scroll ---------- */
  const sections = $$('.chapter'); let tops = [], vy = 0;
  function measure() { tops = sections.map(s => [s.offsetTop, s.offsetHeight]); if (touch) vy = yAt(goal); }
  const pAt = y => { let i = 0; while (i < tops.length - 1 && y >= tops[i + 1][0]) i++; return i + clamp((y - tops[i][0]) / tops[i][1], 0, .9999); };
  const yAt = p => { const i = Math.min(tops.length - 1, Math.floor(p)); return tops[i][0] + (p - i) * tops[i][1]; };
  let goal = 0, p = 0, jumping = false; const END = 7.61;
  const where = () => touch ? vy : scrollY, sail = (y, behavior = 'instant') => { if (!touch) return scrollTo({ top: y, behavior }); vy = clamp(y, 0, yAt(END)); goal = pAt(vy); };
  // the chart puts each stop where its scene is best seen, so the little boat rests exactly on it
  const toChart = x => { let i = 0; while (i < 6 && x >= HOLD[i + 1]) i++; return clamp((i + (x - HOLD[i]) / (HOLD[i + 1] - HOLD[i])) / 7); }, fromChart = f => { const x = clamp(f) * 7, i = Math.min(6, Math.floor(x)); return mix(HOLD[i], HOLD[i + 1], x - i); };
  const stills = new URLSearchParams(location.search).get('p');
  if (!touch) addEventListener('scroll', () => { goal = pAt(scrollY); }, { passive: true });
  async function go(i) { stopAuto(); const y = yAt(HOLD[i]); if (Math.abs(HOLD[i] - p) < .9) { sail(y, 'smooth'); return; } if (jumping) return; jumping = true; root.classList.add('veil'); await new Promise(r => setTimeout(r, 420)); sail(y); goal = p = pAt(y); cs = null; aim(); await new Promise(r => setTimeout(r, 160)); root.classList.remove('veil'); jumping = false; }

  /* ---------- controls ---------- */
  const drag = { az: 0, el: 0, z: 1, px: 0, py: 0, on: false, x: 0, y: 0, vx: 0, at: 0 }; let view = 'voyage', manual = null, auto = false, pinch = null, tap = null, looked = -9, moved = false;
  const aim = () => { drag.az = drag.el = drag.px = drag.py = drag.vx = 0; drag.z = 1; };      // back to the planned camera
  const pts = new Map(), turn = touch ? .36 : .28, tilt = touch ? .26 : .18;
  const hold = () => { const [a, b] = [...pts.values()]; pinch = b ? { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null; if (a) { drag.x = a.x; drag.y = a.y; } };
  const onto = touch ? [canvas, $('#spots')] : [canvas], listen = (n, f) => onto.forEach(el => el.addEventListener(n, f));      // a drag may also begin on a label
  listen('pointerdown', e => {
    if (pts.size > 1) return; if (!pts.size) moved = false; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag.on = true; drag.vx = 0; hold(); if (e.target === canvas) canvas.setPointerCapture(e.pointerId); canvas.classList.add('grab');
    if (pts.size > 1) moved = true; if (touch) tap = pts.size > 1 || e.target !== canvas ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp, last: tap };
  });
  listen('pointermove', e => {
    const q = pts.get(e.pointerId); if (!q) return; q.x = e.clientX; q.y = e.clientY; drag.at = e.timeStamp; if (Math.abs(q.x - drag.x) + Math.abs(q.y - drag.y) > 8) moved = true;
    if (e.target !== canvas && !moved) return; if (tap && Math.hypot(q.x - tap.x, q.y - tap.y) > 9) { tap = null; moved = true; } if (moved) looked = t;
    if (pinch) { const was = pinch; hold(); zoom(was.d / pinch.d); if (view === 'voyage') { const k = 2 * (cs ? cs[2] : 100) * Math.tan(camera.fov * Math.PI / 360) / H; drag.px = clamp(drag.px - (pinch.x - was.x) * k, -34, 34); drag.py = clamp(drag.py + (pinch.y - was.y) * k, -12, 22); } return; }
    const dx = q.x - drag.x, dy = q.y - drag.y; drag.x = q.x; drag.y = q.y; drag.az += dx * turn; drag.vx = dx * turn; drag.el = clamp(drag.el + dy * tilt, -40, 70);
  });
  const up = e => {
    if (!pts.delete(e.pointerId)) return; const two = !!pinch; hold(); if (two || e.timeStamp - drag.at > 70) drag.vx = 0;
    if (!pts.size) { drag.on = false; canvas.classList.remove('grab'); }
    // double tap: come close, or go back to the planned view
    if (tap && e.type === 'pointerup' && e.timeStamp - tap.t < 260) { const l = tap.last; if (l && tap.t - l.t < 420 && Math.hypot(l.x - tap.x, l.y - tap.y) < 34) { if (drag.z < .8) aim(); else zoom(.5 / drag.z); tap = null; looked = t; } else tap.last = null; } else if (!pts.size) tap = null;
  };
  listen('pointerup', up); listen('pointercancel', up);
  if (touch) {      // Safari would otherwise zoom or bounce the whole page
    for (const n of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', e => { if (e.cancelable && (e.touches.length > 1 || !e.target.closest?.('#card, input'))) e.preventDefault(); }, { passive: false });
    document.addEventListener('dblclick', e => e.preventDefault());
  }
  const zoom = k => { drag.z = clamp(drag.z * k, touch ? .2 : .32, touch ? 1.7 : 2.1); };
  addEventListener('wheel', e => { if (!embed) stopAuto(); if (e.ctrlKey || e.shiftKey || e.altKey) { e.preventDefault(); zoom(Math.exp((e.deltaY || e.deltaX) * .004)); } }, { passive: false });
  listen('pointerdown', stopAuto);
  $('#zoom-in').onclick = () => { zoom(touch ? .7 : .8); looked = t; }; $('#zoom-out').onclick = () => { zoom(touch ? 1 / .7 : 1.25); looked = t; };
  const setView = n => { view = n; aim(); $$('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === n)); root.classList.toggle('free', n !== 'voyage'); };
  $$('[data-view]').forEach(b => { b.onclick = () => setView(b.dataset.view); });
  const slider = $('#hour'), clockEl = $('#clock'), autoTime = $('#time-auto');
  slider.oninput = () => { manual = +slider.value; autoTime.hidden = false; root.classList.add('own-time'); }; autoTime.onclick = () => { manual = null; autoTime.hidden = true; root.classList.remove('own-time'); slider.focus(); };
  const playB = $('#play'); function stopAuto() { if (!auto) return; auto = false; playB.setAttribute('aria-pressed', 'false'); playB.querySelector('span').textContent = 'Autopilot'; }
  let autoY = 0; playB.onclick = () => { if (auto) return stopAuto(); if (p > 7.5) sail(0); auto = true; autoY = where(); playB.setAttribute('aria-pressed', 'true'); playB.querySelector('span').textContent = 'Pause'; };
  const stops = $$('#chart button'); stops.forEach((b, i) => { b.onclick = () => { if (!slid) go(i); }; });
  // slide the boat along the chart
  const chart = $('#chart'), line = $('#chart ol'); let grip = null, slid = false; const along = x => { const r = line.getBoundingClientRect(); return (x - r.left - 5) / (r.width - 10); };
  chart.addEventListener('pointerdown', e => { if (e.button || grip) return; slid = false; grip = { id: e.pointerId, x: e.clientX, off: e.target.closest('#marker') ? toChart(p) - along(e.clientX) : 0 }; });
  addEventListener('pointermove', e => { if (!grip || e.pointerId !== grip.id) return; if (!slid && Math.abs(e.clientX - grip.x) < 6) return; if (!slid) { slid = true; stopAuto(); root.classList.add('sliding'); chart.setPointerCapture(e.pointerId); } sail(yAt(Math.min(END, fromChart(along(e.clientX) + grip.off)))); });
  const drop = e => { if (!grip || e.pointerId !== grip.id) return; if (!slid && e.type === 'pointerup' && chart.contains(e.target) && !e.target.closest('button')) go(Math.round(clamp(along(e.clientX)) * 7)); grip = null; root.classList.remove('sliding'); setTimeout(() => { slid = false; }, 0); };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  addEventListener('keydown', e => { if (e.target.matches('input')) return; const i = Math.floor(p + .02); if (e.key === 'ArrowRight') { e.preventDefault(); go(Math.min(7, i + 1)); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(Math.max(0, i - 1)); } if (e.key === 'Escape') closeCard(); });

  /* ---------- notes attached to things in the scene ---------- */
  const logs = $$('.log').map(el => ({ el, a: +el.dataset.from, b: +el.dataset.to }));
  logs.forEach(l => l.el.addEventListener('focusin', () => { if (!l.el.classList.contains('on')) sail(yAt((l.a + l.b) / 2)); }));
  const card = $('#card'); let opener = null;
  function openCard(id, from) { const c = CARDS[id]; opener = from; $('#card-kind').textContent = c.kind; $('#card-title').textContent = c.title; $('#card-text').textContent = c.text; const a = $('#card-link'); a.hidden = !c.link; if (c.link) { a.href = c.link; a.textContent = c.cta || 'Read the paper ↗'; } card.hidden = false; $('#card-close').focus({ preventScroll: true }); }
  function closeCard() { if (card.hidden) return; card.hidden = true; opener?.focus?.({ preventScroll: true }); } $('#card-close').onclick = closeCard;
  const wp = new T.Vector3(), L = (x, y, z) => () => shipG.localToWorld(wp.set(x, y, z));
  const pick = (tx, tz) => { let cur = -1; return () => { const off = motion.travel % traffic.TX, X = i => { let x = (traffic.nodes[i][0] + 40 - off) % traffic.TX; if (x < -160) x += traffic.TX; if (x > 160) x -= traffic.TX; return x; }; if (cur < 0 || X(cur) < tx - 55 || X(cur) > tx + 75) { let best = 1e9; traffic.nodes.forEach((n, i) => { const d = Math.hypot(X(i) - tx - 30, (n[1] - tz) * 1.4); if (Math.abs(n[1]) > 12 && d < best) { best = d; cur = i; } }); } const x = X(cur), z = traffic.nodes[cur][1]; return wp.set(x, heightAt(x, z) + 3, z); }; };
  const spots = [
    ['dynagraph', 1.15, 1.95, pick(14, 40)], ['tpgraph', 1.15, 1.95, pick(30, -40)], ['crossgai', 2.35, 2.98, L(4.5, 20, 3)],
    ['neurobci', 4.28, 4.95, () => wp.copy(robots.pos[3])], ['deepbrain', 4.28, 4.95, () => wp.copy(robots.pos[0])], ['actthink', 4.28, 4.95, () => wp.set(-34, heightAt(-34, 20) + 1.5, 20.5)],
    ['redirection', 5.2, 5.95, () => wp.set(6, 11, ghostM.group.position.z)],
    ['agent', 7.25, 9, () => wp.copy(agent.at)], ['fourd', 7.25, 9, () => frames.planes[(frames.next - 3 + frames.n * 2) % frames.n].getWorldPosition(wp)], ['tothepoint', 7.25, 9, () => wp.set(ghostF.group.position.x + 2, 30, ghostF.group.position.z)],
  ].map(([id, a, b, at]) => { const el = document.createElement('button'); el.className = 'spot'; el.type = 'button'; el.innerHTML = '<i aria-hidden="true"></i><span></span>'; el.lastChild.textContent = CARDS[id].label; el.onclick = e => { if (!e.detail || !moved) openCard(id, el); }; $('#spots').append(el); return { el, a, b, at, x: 0, y: 0 }; });

  /* ---------- frame ---------- */
  let rate = .55, cs = null, last = performance.now(), t = 0, lapse = 0, flashAt = 3, boot = 0, slow = 0, fast = 0, raises = 0, n = 0, drift = 0, hourNow = 6; const tmp = new T.Vector3(), P = new T.Vector3(), Q = new T.Vector3(), euler = new T.Euler(0, 0, 0, 'YXZ'), motionS = { y: 0, pitch: 0, roll: 0 };
  function step(dt) {
    t += dt; U.uTime.value = t; boot = Math.min(1, boot + dt / 4.5);
    if (auto && !document.hidden) { const i = Math.min(7, Math.floor(p)); autoY += dt * tops[i][1] / (i === 3 ? 22 : i === 0 ? 17 : 14); if (autoY >= (touch ? yAt(END) : document.documentElement.scrollHeight - innerHeight) - 2) stopAuto(); else sail(autoY); }
    if (stills !== null) goal = p = +stills;
    const p0 = p; p = damp(p, goal, 5, dt); if (Math.abs(goal - p) > 1.6) p = goal + Math.sign(p - goal) * 1.6; const vp = Math.abs(p - p0) / Math.max(dt, 1e-3);

    /* time and weather */
    const future = env(7.12, 7.4, 20, 21, p); lapse = future > .01 ? (lapse + dt * rate * future) % 24 : 0;
    const storm = env(2.93, 3.12, 3.60, 3.98, p);
    let h = HOUR(p) + lapse * ss(7.05, 7.2, p); if (manual !== null) h = manual; let dh = ((h - hourNow) % 24 + 36) % 24 - 12; hourNow = Math.abs(dh) < .0005 ? h : hourNow + dh * (1 - Math.exp(-6 * dt));
    U.uFlash.value *= Math.exp(-dt * 3.2); if (storm > .6 && t > flashAt) { U.uFlash.value = .75; flashAt = t + 7 + Math.random() * 6; }
    const { night: ni } = setTime(hourNow, storm * (manual === null ? 1 : .55)), night = Math.max(ni, storm);
    if (!slider.matches(':active')) slider.value = ((hourNow % 24) + 24) % 24; const hh = ((hourNow % 24) + 24) % 24; const txt = String(Math.floor(hh)).padStart(2, '0') + ':' + String(Math.floor(hh % 1 * 6) * 10).padStart(2, '0'); if (clockEl.textContent !== txt) { clockEl.textContent = txt; slider.setAttribute('aria-valuetext', txt); }
    drift += dt * .011; clouds.update(COVER(p), drift);

    /* sea */
    OU.uSea.value = damp(OU.uSea.value, SEA(p), 2.5, dt); const sp = SPEED(p); OU.uSpeed.value = clamp(sp / 6) * ss(.3, .8, SU.uBuild.value); motion.step(dt, sp);
    OU.uCalm.value = env(5.05, 5.25, 5.85, 6.05, p); OU.uGrid.value = (1 - ss(.55, .9, p)) * boot; const neural = env(4.08, 4.35, 4.9, 5.12, p); OU.uBio.value = neural; OU.uPrairie.value = env(6.04, 6.55, 6.98, 7.22, p); OU.uPing.value = future; OU.uLamp.value = night;

    /* ship */
    const build = mix(.40 * ss(0, 1, boot), 1.001, ss(.08, .62, p)); SU.uBuild.value = build; ship.blueprint.visible = build < 1; SU.uArt.value = ss(2.12, 2.68, p) * (1 - ss(2.96, 3.1, p)); SU.uNight.value = night; SU.uBreath.value = .7 + OU.uSea.value * .4;
    const a = heightAt(20, 0), b = heightAt(-20, 0), c = heightAt(0, 6), d = heightAt(0, -6), m = heightAt(0, 0), k = 2.2;
    motionS.y = damp(motionS.y, (a + b + c + d + m) / 5 * .8, k, dt); motionS.pitch = damp(motionS.pitch, (a - b) / 40 * .85, k, dt); motionS.roll = damp(motionS.roll, (d - c) / 12 * .5 + .035 + storm * (.10 + .07 * Math.sin(t * .7)), 1.6, dt) ;
    shipG.position.y = motionS.y; shipG.quaternion.setFromEuler(euler.set(motionS.roll, Math.sin(t * .17) * .02, motionS.pitch)); shipG.updateMatrixWorld(true);
    const g = SWEEPS.map(([a, b]) => clamp((p - a) / (b - a))), X = g.map(x => x <= 0 ? -1e4 : x >= 1 ? 1e4 : mix(-34, 52, x)), busy = g.findIndex(x => x > 0 && x < 1);
    ship.cutRig.value.set(X[0], 1e4); ship.cutHull.value.set(X[1], 1e4); steam.cut.value.set(X[1], X[0]); modern.cut.value.set(X[2], X[1]); future_.cut.value.set(-1e4, X[2]); if (busy >= 0) SU.uCutCol.value.setRGB(...SWEEP_COL[busy]);
    ship.inRig.forEach(o => { o.visible = g[0] < 1; }); ship.inHull.forEach(o => { o.visible = g[1] < 1; }); steam.group.visible = g[0] > 0 && g[1] < 1; modern.group.visible = g[1] > 0 && g[2] < 1; future_.group.visible = g[2] > 0;
    key.shadow.intensity = ss(.9, 1, build) * (busy < 0 ? 1 : 1 - env(0, .12, .88, 1, g[busy]) * .85); OU.uPaddle.value = g[0] * (1 - g[1]);
    steam.update(dt, sp, ss(.55, 1, g[0]) * (1 - ss(0, .35, g[1])), night, t); modern.update(dt, sp, g[1], night, t); future_.update(dt, sp, g[2], night, t); for (const f of fleet) for (const [m, k] of f.glows) m.emissiveIntensity = .04 + night * k;
    ship.mats.hull.emissiveIntensity = ship.mats.stern.emissiveIntensity = night * 2.1; ship.mats.glass.emissiveIntensity = .15 + night * 2.2; ship.mats.lamp.emissiveIntensity = ship.mats.lampC.emissiveIntensity = 2.4 + night * 5;
    const fl = 1 + .08 * Math.sin(t * 9.1) * Math.sin(t * 4.3); lamp.intensity = night * 170 * fl; lamp2.intensity = night * 110 * fl * (1 - .86 * g[2]); front.intensity = night * 62 * (1 - .6 * g[1]); lamp2.position.set(mix(mix(mix(-6, -10.4, g[0]), -13.5, g[1]), -13, g[2]), mix(7.2, 9.4, g[1]), 0); front.position.y = mix(8.2, 10.4, g[1]);
    const lw = shipG.localToWorld(tmp.copy(ship.lampAt)), lg = (.22 + night * .9) * fl * ss(.35, .5, build); halos.set(0, lw.x, lw.y, lw.z, 1.9 * lg, .95 * lg, .36 * lg, 7 + night * 6); const lampW = lw.clone();
    for (const [i, z] of [[1, 2.6], [2, -2.6]]) { const q = shipG.localToWorld(tmp.set(ship.lampAt.x + .3, ship.lampAt.y - .5, z)); const ls = lg * (1 - ss(0, .12, g[1])); halos.set(i, q.x, q.y, q.z, .9 * ls, .45 * ls, .17 * ls, 6 + night * 4); }

    /* scenes */
    traffic.update(env(.98, 1.28, 1.86, 2.08, p), motion.travel, t); routes.update(env(3.08, 3.25, 3.92, 4.1, p), ss(3.55, 3.9, p), motion.travel);
    eeg.update(neural, motion.travel); const lanterns = ss(3.44, 3.86, p); boats.update(dt, t, lanterns, 1 - ss(3.95, 4.3, p), halos, 3, night, 1 + .35 * neural);
    robots.update(env(4.12, 4.4, 4.88, 5.1, p), t, [lampW, shipG.localToWorld(new T.Vector3(12.9, 24, 0)), shipG.localToWorld(new T.Vector3(-14.4, 22, 0))], halos, 13);
    const tw = env(5.05, 5.25, 5.86, 6.02, p), part = ss(5.08, 5.32, p) * (1 - ss(5.5, 5.82, p)), off = 25 * part; twin.update(tw, off, motion.travel);
    ghostM.group.visible = tw > .003; ghostF.group.visible = future > .003;
    if (tw > .003) { const G = ghostM.group; G.position.set(0, motionS.y, off); G.quaternion.copy(shipG.quaternion); ghostM.u.uA.value = tw * (.35 + .65 * ss(0, .25, part)); }
    if (future > .003) { const G = ghostF.group, u = ghostF.u, cyc = t % 17; G.position.set(92, heightAt(92, -16), -16); G.rotation.set(0, .06, motionS.pitch); u.uGen.value = 1; u.uA.value = future * 1.15; u.uForm.value = ss(0, 6, cyc) * (1 - ss(13.5, 17, cyc)); const f = frames.latest(); u.uFrame.value = f.tex; f.plane.updateMatrixWorld(); u.uFrom.value.copy(f.plane.matrixWorld); }
    agent.update(future, t, shipG, future_.tips, halos, 19); land.update(env(6.0, 6.3, 7.05, 7.35, p), mix(260, 118, ss(6.05, 6.95, p)) - ss(6.95, 7.35, p) * 120, t, night, halos, 20); prairie.update(env(6.12, 6.6, 6.98, 7.2, p), motion.travel);
    rain.update(storm); gulls.update(Math.min(1 - night, Math.max(env(.5, .8, 2.7, 2.95, p), env(6.2, 6.4, 9, 10, p))), t); halos.flush();

    /* camera */
    const base = view === 'voyage' ? CAM(p) : VIEWS[view !== 'deck' ? view : g[2] > .5 ? 'deckF' : g[0] > .5 && g[1] < .5 ? 'deckS' : 'deck'], portrait = clamp((1.25 - camera.aspect) / .8);
    if (!drag.on) { drag.az += drag.vx; drag.vx *= Math.exp(-dt * 4); if (view === 'voyage' && vp > .02) { const r = Math.exp(-dt * vp * 14); drag.az *= r; drag.el *= r; drag.px *= r; drag.py *= r; if (touch) drag.z = 1 + (drag.z - 1) * r; } }
    if (drag.az > 540) drag.az -= 360; if (drag.az < -540) drag.az += 360;
    const close = touch && drag.z < .8; root.classList.toggle('close', touch && (close || t - looked < 1.4));
    const goalC = [base[0] + drag.az + (view === 'voyage' ? Math.sin(t * .07) * 3 + future * Math.sin(t * .09) * 5 : 0), clamp(base[1] + drag.el, view === 'deck' ? -14 : .8, 84), base[2] * drag.z * (view === 'deck' ? 1 : 1 + portrait * (view === 'bow' ? .5 : .62 + .72 * env(6.3, 6.62, 7.0, 7.3, p))), base[3], base[4], base[5], base[6] + portrait * 6, view === 'deck' ? 1 : 0, view === 'voyage' ? (close ? .25 : 1) : 0, drag.px, drag.py];
    if (!cs) cs = goalC.slice(); else { let da = (goalC[0] - cs[0]) % 360; if (view !== 'voyage' || Math.abs(da) > 200) da = ((da + 540) % 360) - 180; const l = drag.on ? 12 : 4; cs[0] += da * (1 - Math.exp(-l * dt)); for (let i = 1; i < cs.length; i++) cs[i] = damp(cs[i], goalC[i], i < 3 || i > 8 ? l : 3.2, dt); }
    const A = cs[0] * Math.PI / 180, E = cs[1] * Math.PI / 180; Q.set(cs[3], cs[4], cs[5]); P.set(Math.cos(E) * Math.cos(A), Math.sin(E), Math.cos(E) * Math.sin(A)).multiplyScalar(cs[2]).add(Q);
    if (cs[7] > .001) { P.lerp(shipG.localToWorld(tmp.copy(P)), cs[7]); Q.lerp(shipG.localToWorld(tmp.copy(Q)), cs[7]); }
    if (cs[9] || cs[10]) { tmp.set(Math.sin(A) * cs[9], cs[10], -Math.cos(A) * cs[9]); P.add(tmp); Q.add(tmp); }
    P.y = Math.max(P.y, heightAt(P.x, P.z) + 1.6); camera.position.copy(P); camera.up.set(0, 1, 0); camera.fov = cs[6]; camera.lookAt(Q);
    const sx = W > 760 ? (embed ? -.08 : -.12) * cs[8] : 0, sy = W > 760 ? (embed ? .03 : .015) : (touch && H < 720 ? .19 : .15) * cs[8]; camera.setViewOffset(W, H, sx * W, sy * H, W, H); camera.updateMatrixWorld(); dome.position.copy(camera.position);

    /* light */
    key.color.copy(U.uKeyCol.value); key.intensity = 1.15; key.position.copy(U.uKey.value).multiplyScalar(130).add(tmp.set(0, 14, 0)); key.target.position.set(0, 14, 0);
    hemi.color.copy(U.uAmb.value); hemi.groundColor.copy(U.uDeep.value).lerp(U.uAmb.value, .28); hemi.intensity = 2.5; scene.fog.color.copy(U.uHorizon.value); scene.fog.density = .0007 + storm * .0016;
    grade.material.uniforms.uExp.value = 1 + night * .35 - storm * .15; grade.material.uniforms.uCool.value = night * .35; bloom.strength = .20 + night * .22 + future * .05;

    if (future > .25) frames.shoot(dt, t, renderer, scene, [ghostF.group, frames.group, agent.link.group, halos.group]); frames.layout(future, t);
    return night;
  }
  let shadowTick = 0; renderer.shadowMap.autoUpdate = false;
  function draw() { mirror.render(renderer, scene, camera); if (shadowTick++ % 2 === 0) renderer.shadowMap.needsUpdate = true; composer.render(); }
  function overlay() {
    logs.forEach(l => l.el.classList.toggle('on', p >= l.a && p < l.b && view === 'voyage')); const cur = clamp(Math.floor(p + .04), 0, 7);
    stops.forEach((b, i) => { if (i === cur) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); $('#chart').style.setProperty('--at', toChart(p)); root.classList.toggle('started', p > .06);
    const on = logs.find(l => l.el.classList.contains('on')), box = on && on.el.getBoundingClientRect();
    const set = [];   // labels already placed, so on small screens they never cover each other
    for (const s of spots) { let vis = p >= s.a && p < s.b && !jumping; if (vis) { const v = s.at().project(camera); s.x = (v.x * .5 + .5) * W; s.y = (-v.y * .5 + .5) * H; if (touch && s.x > W - 78 && s.x < W + 10 && s.y > 92 && s.y < 236) s.x = W - 78; const w = s.el.offsetWidth || 120; vis = v.z < 1 && s.x > 12 && s.x < W - 20 && s.y > (embed ? 52 : 76) && s.y < H - (embed ? 84 : 120); let flip = s.x + w > W - 12;
      if (touch && vis) { const ok = f => (f ? s.x - w + 18 > 4 : s.x + w - 18 < W - 4) && !set.some(q => Math.abs(q.y - s.y) < 30 && (f ? s.x - w + 18 : s.x - 18) < q.b + 4 && (f ? s.x + 18 : s.x + w - 18) > q.a - 4), was = s.el.classList.contains('flip'); const side = [was, !was].find(ok); flip = side ?? flip; s.el.classList.toggle('bare', side === undefined); set.push(side === undefined ? { y: s.y, a: s.x - 12, b: s.x + 12 } : { y: s.y, a: flip ? s.x - w + 18 : s.x - 18, b: flip ? s.x + 18 : s.x + w - 18 }); }
      s.el.classList.toggle('flip', flip); const x0 = flip ? s.x - w : s.x; if (vis && box && x0 < box.right + 10 && x0 + w > box.left && s.y > box.top - 24 && s.y < box.bottom + 24) vis = false; s.el.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px)`; } if (s.vis !== vis) { s.vis = vis; s.el.classList.toggle('on', vis); s.el.tabIndex = vis ? 0 : -1; } }
  }
  let raf = 0, resting = false, avg = 0, before = null, capped = false; if (embed) addEventListener('message', e => { if (e.origin === location.origin && e.source === parent) resting = e.data === 'voyage-rest'; });
  function loop(now) {
    raf = requestAnimationFrame(loop); if (resting || window.voyage?.held) { last = now; return; }
    const ms = Math.max(0, now - last);   // the first frame can carry an older timestamp
    last = now; const dt = Math.min(.05, ms / 1000); step(dt); draw(); overlay();
    // trade resolution for smoothness when the machine is struggling
    if (++n > 90 && ms < 250) { if (ms > 24) { slow++; fast = 0; } else { slow = Math.max(0, slow - .5); fast++; }
      avg = avg ? avg + (ms - avg) * .05 : ms;
      if (phone && slow > 36 && before && avg > before.avg * .9 && dpr < before.dpr * .75) { dpr = before.dpr; capped = true; slow = fast = 0; resize(); }   // a 30 fps limit (Low Power Mode), not a slow phone
      else if (capped) slow = 0;
      else if (slow > 36 && dpr > .75) { before ??= { avg, dpr }; dpr = Math.max(.75, dpr * .85); slow = fast = 0; resize(); }
      else if (fast > 420 && dpr < dprMax - .02 && raises < 3) { dpr = Math.min(dprMax, dpr * 1.14); fast = 0; raises++; resize(); } }
  }
  addEventListener('resize', fit); resize(); const from = +new URLSearchParams(location.search).get('from'); if (from > 0) sail(yAt(Math.min(from, 7.6))); goal = p = pAt(where());
  await load('Casting off', .94);
  if (stills !== null) boot = 1;
  step(.016); clouds.full(COVER(p), drift); 
  // compile what the first scene needs, set sail, then prepare the later scenes in the background
  const later = [traffic, routes, eeg, boats, robots, twin, ghostM, ghostF, frames, prairie, rain, gulls, ...fleet].map(o => o.group).concat(land.root, agent.orb, agent.link.group), homes = later.map(o => o.parent);
  later.forEach(o => o.removeFromParent()); try { await renderer.compileAsync(scene, camera); } catch { /* compiled on first draw instead */ }
  later.forEach((o, i) => homes[i].add(o)); draw();
  (async () => { for (const g of later) { try { await renderer.compileAsync(g, camera, scene); } catch { /* compiled when shown */ } } })();
  document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(loop); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); root.className = 'static'; });
  root.classList.add('ready'); if (touch) { const tip = $('#tip'), off = () => tip.classList.add('off'); setTimeout(off, 9000); canvas.addEventListener('pointermove', off, { once: true }); } if (embed && parent !== window) parent.postMessage('voyage-ready', location.origin); last = performance.now(); raf = requestAnimationFrame(loop);
  // development handle, only with ?still
  if (still) window.voyage = { go, setView, set(x) { sail(yAt(x)); goal = p = x; cs = null; }, advance(s) { for (let i = 0; i < s * 30; i++) step(1 / 30); clouds.full(COVER(p), drift); draw(); overlay(); }, hour(x) { manual = x; }, held: false, film(x, dt) { rate = 1.55; frames.every = .85; goal = p = x; step(dt); draw(); }, info: () => ({ p, goal, dpr, drag: { ...drag }, view, auto, close: root.classList.contains('close'), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }), renderer, scene, camera, T, shot(w = 1600, q = .86) { draw(); const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * canvas.height / canvas.width); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); } };
}
