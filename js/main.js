import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PLANETS, waveJS } from './planets.js';
import { Terrain, Atlas } from './terrain.js';
import { makeSky, makeBlackHole, makeAtmosphere, makeClouds, makeAurora } from './space.js';
import { buildVireya, buildKryos, buildKristalis, buildMechanos, shadowify } from './props.js';
import { buildGalleon } from './galleon.js';
import { buildPort, buildDepot, buildTavern, buildSloop } from './stations.js';
import { Walker } from './kit.js';
import { LocalScatter, plantGeo, shardGeo, rockGeo, greebleGeo, crystalGeo } from './scatter.js';
import { umbrellaTree, palmTree, willowTree } from './trees.js';

const $ = (id) => document.getElementById(id);
const statusEl = $('status');
let LOW = false;
try { const s = localStorage.getItem('pasti-q'); LOW = s ? s === 'low' : (matchMedia('(pointer:coarse)').matches || innerWidth < 700); } catch (e) { LOW = matchMedia('(pointer:coarse)').matches; }
const V = () => new THREE.Vector3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ================= renderer ================= */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = !LOW; renderer.shadowMap.type = THREE.PCFShadowMap;
let dynScale = 1;
const PR = () => Math.min(devicePixelRatio || 1, LOW ? 1 : 1.25) * dynScale;
renderer.setPixelRatio(PR()); renderer.setSize(innerWidth, innerHeight, false);
let shaderErr = '';
renderer.debug.onShaderError = (gl, program, vs, fs) => {
  const lg = ((gl.getShaderInfoLog(fs) || '') + (gl.getShaderInfoLog(vs) || '') + (gl.getProgramInfoLog(program) || '')).trim().split('\n')[0] || 'неизвестная ошибка';
  console.error('Shader error:', lg); if (!shaderErr) { shaderErr = lg; statusEl.textContent = 'Ошибка шейдера (пришлите скрин): ' + lg; try { toast('Ошибка шейдера: ' + lg, 12); } catch (e) { } }
};
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.1, 3e6);
scene.add(camera);

const RS = 1600;
const BH_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.07, 0, 0.035));
const sky = makeSky(renderer, new THREE.Vector3(0, 0, -1), LOW);
scene.background = sky;
const BH = makeBlackHole(sky, RS); BH.mesh.quaternion.copy(BH_Q); scene.add(BH.mesh);
BH.mat.uniforms.uRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(BH_Q));
if (LOW) { BH.mat.uniforms.uStep.value = 0.11; BH.mat.uniforms.uMax.value = 170; }

/* env for the ship's metal */
let ENV;
{
  const es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = mix(vec3(0.03,0.03,0.07), vec3(0.3,0.26,0.4), d.y*0.5+0.5); c += vec3(1.0,0.7,0.4)*pow(max(dot(d, normalize(vec3(0.3,0.2,-1.0))),0.0),12.0)*5.0; gl_FragColor = vec4(c,1.0); }' })));
  ENV = new THREE.PMREMGenerator(renderer).fromScene(es, 0.03).texture;
}

/* lights for ship and props */
const key = new THREE.DirectionalLight(0xffe2c4, 2.2); scene.add(key, key.target);
const hemi = new THREE.HemisphereLight(0x7d73a8, 0x15101c, 0.35); scene.add(hemi);

/* ================= planets ================= */
const TIME = { value: 0 };
const SUNCOL = { value: new THREE.Vector3(1.0, 0.86, 0.72).multiplyScalar(1.85) };
statusEl.textContent = 'Строим планеты…';
const beacons = [];
const ATLAS = new Atlas(renderer, LOW ? 16 : 32, LOW ? 1024 : 2048);
const i0 = (P) => P.idx * 1.3;
PLANETS.forEach((P, i) => {
  P.idx = i;
  P.w = 0.0022 * Math.pow(60000 / P.orbit.d, 1.5);
  P.omega = Math.PI * 2 / P.spin;
  P.tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), P.tilt);
  P.pos = V(); P.vel = V(); P.quat = new THREE.Quaternion(); P.qi = new THREE.Quaternion();
  P.group = new THREE.Group(); scene.add(P.group);
  P.uni = { uPC: { value: V() }, uSunW: { value: V() }, uSunL: { value: V() }, uTime: TIME };
  const shared = { uR: { value: P.R }, uRa: { value: P.R + P.atm.h }, uH: { value: P.atm.h / 4 }, uFog: { value: new THREE.Vector3(...P.atm.fog) }, uFogK: { value: P.atm.fogK }, uSunCol: SUNCOL, uTime: TIME, uSunW: P.uni.uSunW, uPC: P.uni.uPC };
  P.terrain = new Terrain(P, P.group, shared, { atlas: ATLAS, seg: LOW ? 16 : 32, split: LOW ? 2.8 : 3.6, loct: LOW ? 2 : 4, minSpacing: LOW ? 1.4 : 0.75, budget: LOW ? 8 : 18, low: LOW });
  P.group.add(makeAtmosphere(P, LOW));
  if (P.clouds) P.group.add(makeClouds(P));
  if (P.key === 'kryos') P.group.add(makeAurora(P));
});
function updatePlanets(t) {
  const qs = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  for (const P of PLANETS) {
    const a = P.orbit.ph + P.w * t, d = P.orbit.d, si = Math.sin(P.orbit.inc), ci = Math.cos(P.orbit.inc);
    P.pos.set(d * Math.cos(a), d * Math.sin(a) * si, d * Math.sin(a) * ci);
    P.vel.set(-d * P.w * Math.sin(a), d * P.w * Math.cos(a) * si, d * P.w * Math.cos(a) * ci);
    P.quat.copy(P.tiltQ).multiply(qs.setFromAxisAngle(Y, P.omega * t + i0(P)));
    P.qi.copy(P.quat).invert();
  }
}
const T0 = 40;
/* where the opening shot looks: used to put floating mountains in view */
function spawnGeom(P, alt) {
  const L = P.pos.clone().negate().normalize().applyQuaternion(P.qi);
  let ax = new THREE.Vector3().crossVectors(L, new THREE.Vector3(0, 1, 0)); if (ax.lengthSq() < 1e-4) ax.set(1, 0, 0); ax.normalize();
  const dip = Math.acos(P.R / (P.R + alt));
  const d = L.clone().applyAxisAngle(ax, -(Math.PI / 2 - 0.27)).normalize();
  return { L, ax, dip, d };
}
updatePlanets(T0);
{
  const P = PLANETS[0]; const g = spawnGeom(P, 520);
  const tg = g.L.clone().addScaledVector(g.d, -g.L.dot(g.d)).normalize();
  const f1 = g.d.clone().applyAxisAngle(g.ax, 0.3).applyAxisAngle(tg, 0.24).normalize(), f2 = g.d.clone().applyAxisAngle(g.ax, 0.45).applyAxisAngle(tg, -0.27).normalize();
  buildVireya(P, P.group, P.uni, [f1, f2]);
}
buildKryos(PLANETS[3], PLANETS[3].group, PLANETS[3].uni);
buildKristalis(PLANETS[5], PLANETS[5].group, PLANETS[5].uni);
{ const r = buildMechanos(PLANETS[1], PLANETS[1].group, PLANETS[1].uni); beacons.push(r.beacon); }
/* dense local props around the camera */
{
  const C = (...h) => h.map(x => new THREE.Color(x));
  const sm = (P, o) => shadowify(new THREE.MeshStandardMaterial(o), P.uni, P.R);
  const [Pv, Pm, Po, Pk, Pi, Pc] = PLANETS;
  const veg = shadowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), Pv.uni, Pv.R, { glow: 2.2 });
  const tints = C(0xffffff, 0xe6fff4, 0xf4e8ff, 0xfff6e8, 0xdff4ff);
  Pv.scatter = new LocalScatter(Pv, Pv.group, [
    { geo: umbrellaTree(), mat: veg, cell: 34, prob: 0.2, radius: LOW ? 600 : 950, max: LOW ? 600 : 1600, scale: [16, 36], sink: 0.01, colors: tints, filter: (h) => h > -30 && h < 560 },
    { geo: palmTree(), mat: veg, cell: 24, prob: 0.2, radius: LOW ? 450 : 750, max: LOW ? 800 : 2200, scale: [9, 18], sink: 0.01, colors: tints, salt: 7, filter: (h) => h > -40 && h < 380 },
    { geo: willowTree(), mat: veg, cell: 40, prob: 0.14, radius: LOW ? 400 : 650, max: LOW ? 300 : 800, scale: [10, 19], sink: 0.01, colors: tints, filter: (h) => h > -60 && h < 300 },
    { geo: plantGeo(), mat: sm(Pv, { color: 0xffffff, roughness: 0.6, emissive: 0x5ff6ff, emissiveIntensity: 0.9, flatShading: true }), cell: 7, prob: 0.3, radius: LOW ? 150 : 260, max: LOW ? 1200 : 4000, scale: [0.8, 3.4], pow: 2, colors: C(0x3fe8d8, 0xd85bff, 0x8cff6a, 0x5ab4ff) },
  ]);
  Pk.scatter = new LocalScatter(Pk, Pk.group, [{ geo: shardGeo(), mat: sm(Pk, { color: 0xd6f2ff, roughness: 0.12, metalness: 0.1, emissive: 0x2a74c8, emissiveIntensity: 0.18, flatShading: true }), cell: 16, prob: 0.3, radius: LOW ? 450 : 750, max: LOW ? 1200 : 3500, scale: [2, 10], pow: 2, tilt: 0.6, sink: 0.05 }]);
  Pc.scatter = new LocalScatter(Pc, Pc.group, [{ geo: crystalGeo(), mat: sm(Pc, { color: 0xffffff, roughness: 0.1, metalness: 0.25, emissive: 0xa24dff, emissiveIntensity: 0.5, flatShading: true }), cell: 15, prob: 0.2, radius: LOW ? 450 : 750, max: LOW ? 1000 : 3000, scale: [1.2, 8], pow: 2.2, tilt: 0.5, sink: 0.05, colors: C(0xe7a8ff, 0xffb0d8, 0x9fe8ff, 0xc9a0ff) }]);
  Pi.scatter = new LocalScatter(Pi, Pi.group, [{ geo: rockGeo(), mat: sm(Pi, { color: 0x2a2523, roughness: 0.95, flatShading: true }), cell: 12, prob: 0.33, radius: LOW ? 350 : 550, max: LOW ? 1000 : 3000, scale: [0.8, 5], pow: 2, sink: 0.1 }]);
  Pm.scatter = new LocalScatter(Pm, Pm.group, [{ geo: greebleGeo(), mat: sm(Pm, { color: 0x6a6c76, metalness: 0.7, roughness: 0.45, emissive: 0x1a2a3a, emissiveIntensity: 0.4, flatShading: true }), cell: 10, prob: 0.26, radius: LOW ? 300 : 480, max: LOW ? 1000 : 3000, scale: [2, 6], pow: 1.5 }]);
  Po.scatter = new LocalScatter(Po, Po.group, [{ geo: rockGeo(), mat: sm(Po, { color: 0x5a5650, roughness: 0.9, flatShading: true }), cell: 12, prob: 0.25, radius: LOW ? 300 : 550, max: LOW ? 800 : 2500, scale: [0.8, 4], pow: 2, sink: 0.1, filter: (h) => h > 1.5 }]);
}

/* ================= the galleon, stations and player state ================= */
const GAL = buildGalleon(ENV);
const shipUni = { uPC: { value: V() }, uSunW: { value: V() }, uRp: { value: 1 } };
{ const seen = new Set(); for (const o of GAL.meshes) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const mm of ms) if (mm && mm.isMeshStandardMaterial && !seen.has(mm)) { seen.add(mm); shadowify(mm, shipUni, 1); } } }
scene.add(GAL.group);
const SHIP = {
  bottom: 8.3, QD: GAL.dims.QD, helm: new THREE.Vector3(0, GAL.dims.QD, 17.2), wheel: new THREE.Vector3(0, GAL.dims.QD, 16.2), gang: new THREE.Vector3(5.0, 0, 2.0),
  samples: [[0, 0, -18], [0, 0, 16], [0, 0, 0], [-4.5, 0, 0], [4.5, 0, 0]].map(a => new THREE.Vector3(...a)),
  coll: [[0, -1.5, -17], [0, -1.5, 0], [0, -1.5, 14]].map(a => new THREE.Vector3(...a)),
};
for (const P of PLANETS) P.wl = new THREE.Vector3(0, P.omega, 0);

const STATIONS = [];
{
  const port = buildPort(ENV); port.orbit = { center: PLANETS[0], r: PLANETS[0].R * 2.7, w: 2 * Math.PI / 720, ph: 0, inc: 0.32 }; port.desc = 'Вокзал с табло рейсов, причалы, лавки и толпа пассажиров. Здесь стоит ваш галеон.';
  const d1 = buildDepot(ENV, 'Заправка «Солнечный колодец»'); d1.orbit = { center: PLANETS[1], r: PLANETS[1].R * 2.6, w: 2 * Math.PI / 820, ph: 1.0, inc: -0.28 }; d1.desc = 'Шар солнечного заряда у Механоса. Пришвартуйтесь — заряд зальют сами.';
  const d2 = buildDepot(ENV, 'Заправка «Тихая гавань»'); d2.orbit = { center: PLANETS[2], r: PLANETS[2].R * 2.5, w: 2 * Math.PI / 900, ph: 2.6, inc: 0.22 }; d2.desc = 'Вторая заправка, над океаном Талассы.';
  const tav = buildTavern(ENV); tav.orbit = { center: null, r: 24000, w: 0.0022 * Math.pow(60000 / 24000, 1.5), ph: 2.2, inc: 0.2 }; tav.desc = 'Бар на камне у самого края диска. Окна смотрят прямо в Пасть.';
  STATIONS.push(port, d1, d2, tav);
  STATIONS.forEach((S, k) => { S.idx = 100 + k; S.pos = V(); S.vel = V(); S.quat = new THREE.Quaternion(); S.qi = new THREE.Quaternion(); S.wl = V(); S.soi = 1600; scene.add(S.group); });
  // put the port on Vireya's day side at the start
  const P = PLANETS[0]; const sd = P.pos.clone().negate().normalize(); port.orbit.ph = Math.atan2(sd.z, sd.x) - port.orbit.w * T0 + 0.55;
}
function updateStations(t) {
  const r = V(), tg = V(), n = V(), x = V(), y = V(), z = V(), m = new THREE.Matrix4();
  for (const S of STATIONS) {
    const o = S.orbit, a = o.ph + o.w * t, si = Math.sin(o.inc), ci = Math.cos(o.inc);
    r.set(Math.cos(a), Math.sin(a) * si, Math.sin(a) * ci); tg.set(-Math.sin(a), Math.cos(a) * si, Math.cos(a) * ci); n.crossVectors(r, tg).normalize();
    const C = o.center; S.pos.copy(r).multiplyScalar(o.r); S.vel.copy(tg).multiplyScalar(o.r * o.w);
    if (C) { S.pos.add(C.pos); S.vel.add(C.vel); y.copy(r).multiplyScalar(0.5).addScaledVector(n, 0.866).normalize(); z.copy(tg).negate(); } else { y.copy(n); z.copy(r); }
    x.crossVectors(y, z); S.quat.setFromRotationMatrix(m.makeBasis(x, y, z)); S.qi.copy(S.quat).invert();
    S.wl.copy(n).multiplyScalar(o.w).applyQuaternion(S.qi);
  }
}
updateStations(T0);

const st = { frame: 0, pos: V(), vel: V(), q: new THREE.Quaternion(), landed: false, docked: null, dock: null, mode: 'fly', auto: null, descend: false, view: 'chase', camQ: new THREE.Quaternion(), camYaw: 0, camPitch: 0, dead: 0, fuel: 1, refuel: 0, at: -1, drunk: 0 };
const foot = { pos: V(), fwd: V(), pitch: 0, vr: 0, onG: true };
const WK = new Walker();
const FR = (i) => i < 0 ? null : i < 100 ? PLANETS[i] : STATIONS[i - 100];
const isPlanet = (i) => i >= 0 && i < 100;

function toWorldPos(frame, p, out) { const F = FR(frame); if (!F) return out.copy(p); return out.copy(p).applyQuaternion(F.quat).add(F.pos); }
function setFrame(nf) {
  if (nf === st.frame) return;
  const wp = V(), wv = V(), wq = new THREE.Quaternion();
  const F0 = FR(st.frame);
  if (F0) { wp.copy(st.pos).applyQuaternion(F0.quat).add(F0.pos); wv.copy(F0.wl).cross(st.pos).add(st.vel).applyQuaternion(F0.quat).add(F0.vel); wq.copy(F0.quat).multiply(st.q); }
  else { wp.copy(st.pos); wv.copy(st.vel); wq.copy(st.q); }
  const cq = F0 ? F0.quat.clone().multiply(st.camQ) : st.camQ.clone();
  const F1 = FR(nf);
  if (F1) { st.pos.copy(wp).sub(F1.pos).applyQuaternion(F1.qi); st.vel.copy(wv).sub(F1.vel).applyQuaternion(F1.qi).sub(V().copy(F1.wl).cross(st.pos)); st.q.copy(F1.qi).multiply(wq); st.camQ.copy(F1.qi).multiply(cq); }
  else { st.pos.copy(wp); st.vel.copy(wv); st.q.copy(wq); st.camQ.copy(cq); }
  st.frame = nf;
}
function groundR(P, d, t, rNow, forFoot) {
  let h = P.H(d.x, d.y, d.z);
  if (P.water) { const w = waveJS(d.x, d.y, d.z, t); h = Math.max(h, forFoot ? w - 1.25 : w); }
  let r = P.R + h;
  if (P.islands && rNow !== undefined) for (const it of P.islands) {
    const c = d.dot(it.d); if (c < 0.995) continue;
    const horiz = Math.acos(Math.min(1, c)) * it.top; if (horiz < it.rad * 0.72 && rNow >= it.top - 3) r = Math.max(r, it.top);
  }
  return r;
}
function surfNormal(P, d, t) {
  const up = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const t1 = V().crossVectors(d, up).normalize(), t2 = V().crossVectors(d, t1); const e = 3 / P.R;
  const p0 = d.clone().multiplyScalar(groundR(P, d, t));
  const d1 = d.clone().addScaledVector(t1, e).normalize(), d2 = d.clone().addScaledVector(t2, e).normalize();
  const p1 = d1.multiplyScalar(groundR(P, d1, t)), p2 = d2.multiplyScalar(groundR(P, d2, t));
  const n = V().crossVectors(p1.sub(p0), p2.sub(p0)).normalize(); if (n.dot(d) < 0) n.negate(); return n;
}
/* the galleon rests on its keel; on open water it floats lower */
function shipBottom(P, pos, t) { const d = pos.clone().normalize(); return P.water && P.H(d.x, d.y, d.z) < waveJS(d.x, d.y, d.z, t) ? 3.0 : SHIP.bottom; }
function shipGround(P, pos, q, t) { let best = 0; const p = V(); for (const o of SHIP.samples) { p.copy(o).applyQuaternion(q).add(pos); const r = p.length(); const g = groundR(P, p.divideScalar(r), t, r + 1); if (g > best) best = g; } return best; }

/* start: at the helm, moored at the port */
function spawnDocked(k = 0) {
  updatePlanets(TT); updateStations(TT); const S = STATIONS[k];
  st.mode = 'fly'; st.landed = false; st.auto = null; st.descend = false; st.dock = null; st.docked = S; st.refuel = 0;
  st.frame = S.idx; st.pos.copy(S.berth.pos); st.q.copy(S.berth.q); st.vel.set(0, 0, 0);
  const dp = S.orbit.center ? S.orbit.center.pos.clone().sub(S.pos).applyQuaternion(S.qi).applyQuaternion(S.berth.q.clone().invert()) : V().set(0, 0, -1);
  st.camYaw = Math.atan2(-dp.x, -dp.z) + 0.35; st.camPitch = -0.12; st.camQ.copy(st.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(st.camPitch - 0.22, st.camYaw, 0, 'YXZ')));
}
function spawn() { spawnDocked(0); }

/* ================= post ================= */
const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: LOW ? 0 : 2 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.45, 1.3); composer.addPass(bloom);
composer.addPass(new OutputPass());
function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(PR()); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(PR()); composer.setSize(innerWidth, innerHeight); applyOffset(); }
addEventListener('resize', resize);

/* ================= input ================= */
const keys = {}; const touch = { mx: 0, my: 0, up: 0, dn: 0 };
let menuOpen = true, mdx = 0, mdy = 0, unlockAt = 0, locked = false;
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
function applyOffset() { if (menuOpen && innerWidth > 900) camera.setViewOffset(innerWidth, innerHeight, -Math.min(230, innerWidth * 0.17), 0, innerWidth, innerHeight); else camera.clearViewOffset(); }
function showMenu(v) { menuOpen = v; $('menu').hidden = !v; for (const k in keys) keys[k] = false; applyOffset(); }
function tryLock() { if (isTouch) return; try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
document.addEventListener('pointerlockchange', () => { const now = document.pointerLockElement === canvas; if (locked && !now) { showMenu(true); unlockAt = performance.now(); } locked = now; });
canvas.addEventListener('click', () => { if (menuOpen) showMenu(false); if (!document.pointerLockElement) tryLock(); });
let drag = null;
canvas.addEventListener('mousedown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
addEventListener('mouseup', () => { drag = null; });
addEventListener('mousemove', (e) => {
  if (menuOpen) return;
  if (document.pointerLockElement === canvas) { mdx += e.movementX; mdy += e.movementY; }
  else if (drag) { mdx += e.clientX - drag.x; mdy += e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; }
});
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyM') { if (performance.now() - unlockAt < 400) return; if (document.pointerLockElement) document.exitPointerLock(); else showMenu(!menuOpen); return; }
  if (menuOpen) return;
  keys[e.code] = true;
  const dg = parseInt(e.key, 10); if (dg >= 1 && dg <= 6) startAuto(dg - 1); else if (dg >= 7 || dg === 0) startAuto(100 + (dg + 3) % 10);
  if (e.code === 'KeyF') action();
  if (e.code === 'KeyL' && st.mode === 'fly' && isPlanet(st.frame) && !st.landed) { st.descend = !st.descend; toast(st.descend ? 'Автопосадка' : 'Автопосадка отменена'); }
  if (e.code === 'KeyV') st.view = st.view === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
/* touch */
let tMove = null, tLook = null;
canvas.addEventListener('touchstart', (e) => { if (menuOpen) return; for (const t of e.changedTouches) { if (t.clientX < innerWidth * 0.45 && !tMove) tMove = { id: t.identifier, x: t.clientX, y: t.clientY }; else if (!tLook) tLook = { id: t.identifier, x: t.clientX, y: t.clientY }; } e.preventDefault(); }, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (tMove && t.identifier === tMove.id) { let dx = t.clientX - tMove.x, dy = t.clientY - tMove.y; const L = Math.hypot(dx, dy), m = 55; if (L > m) { dx *= m / L; dy *= m / L; } touch.mx = dx / m; touch.my = -dy / m; $('knob').style.transform = `translate(${dx}px,${dy}px)`; }
    if (tLook && t.identifier === tLook.id) { mdx += (t.clientX - tLook.x) * 1.6; mdy += (t.clientY - tLook.y) * 1.6; tLook.x = t.clientX; tLook.y = t.clientY; }
  }
  e.preventDefault();
}, { passive: false });
const tEnd = (e) => { for (const t of e.changedTouches) { if (tMove && t.identifier === tMove.id) { tMove = null; touch.mx = touch.my = 0; $('knob').style.transform = ''; } if (tLook && t.identifier === tLook.id) tLook = null; } };
canvas.addEventListener('touchend', tEnd); canvas.addEventListener('touchcancel', tEnd);
const hold = (id, k) => { const b = $(id); b.addEventListener('touchstart', (e) => { touch[k] = 1; e.preventDefault(); }, { passive: false }); b.addEventListener('touchend', () => { touch[k] = 0; }); };
hold('tUp', 'up'); hold('tDn', 'dn');
$('tAct').addEventListener('touchstart', (e) => { action(); e.preventDefault(); }, { passive: false });
$('tLand').addEventListener('touchstart', (e) => { if (isPlanet(st.frame) && !st.landed) st.descend = !st.descend; e.preventDefault(); }, { passive: false });

/* ================= UI ================= */
$('plist').innerHTML = PLANETS.map((P, i) => `<div class="pl"><i style="background:${P.mark}"></i><div><b>${i + 1}. ${P.name}</b><p>${P.desc}</p></div><button data-i="${i}">Лететь</button></div>`).join('');
$('slist').innerHTML = STATIONS.map((S, k) => `<div class="pl"><i style="background:${S.mapMark}"></i><div><b>${(k + 7) % 10}. ${S.name}</b><p>${S.desc}</p></div><button data-i="${100 + k}">Лететь</button></div>`).join('');
$('slist').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; showMenu(false); tryLock(); startAuto(+b.dataset.i); });
$('plist').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; showMenu(false); tryLock(); startAuto(+b.dataset.i); });
$('bStart').onclick = () => { showMenu(false); tryLock(); canvas.focus(); };
$('menuBtn').onclick = () => { if (document.pointerLockElement) document.exitPointerLock(); showMenu(!menuOpen); };
const bQ = $('bQual'); const qLabel = () => { bQ.textContent = 'Качество: ' + (LOW ? 'облегчённое' : 'высокое') + ' (перезагрузка)'; }; qLabel();
bQ.onclick = () => { LOW = !LOW; try { localStorage.setItem('pasti-q', LOW ? 'low' : 'high'); } catch (e) { } qLabel(); location.reload(); };
let toastT = 0; function toast(s, dur = 2.6) { $('toast').textContent = s; $('toast').style.opacity = 1; toastT = dur; }
const marks = PLANETS.map(P => { const d = document.createElement('div'); d.className = 'mk'; d.style.color = P.mark; $('marks').appendChild(d); return d; });
const smarks = STATIONS.map(S => { const d = document.createElement('div'); d.className = 'mk'; d.style.color = S.mapMark; $('marks').appendChild(d); return d; });
const bhMark = document.createElement('div'); bhMark.className = 'mk'; bhMark.style.color = '#ffb46a'; $('marks').appendChild(bhMark);

function startAuto(i) {
  if (st.dead || st.dock) return;
  if (st.mode === 'foot' || st.mode === 'station') { toast('Сначала вернитесь на борт'); return; }
  if (st.fuel < 0.04) { toast('Мало заряда для автопилота. Паруса подзарядятся сами, но медленно'); return; }
  const T = FR(i); if (!T) return;
  if (i >= 100 && st.docked === T) { toast('Вы уже у этого причала'); return; }
  st.landed = false; st.descend = false;
  if (st.docked) { const S = st.docked; st.docked = null; st.refuel = 0; st.auto = { target: i, lift: 4, S }; }
  else { setFrame(-1); st.auto = { target: i }; }
  toast(`Автопилот: курс на ${T.name}`);
}
const smooth = (u) => u * u * (3 - 2 * u);
function dockable() { if (st.frame < 100 || st.docked || st.dock || st.auto) return null; const S = FR(st.frame); return st.pos.distanceTo(S.berth.pos) < 450 ? S : null; }
function beginDock(S) {
  st.auto = null; st.descend = false; st.landed = false; st.vel.set(0, 0, 0);
  const A = S.berth.pos.clone().addScaledVector(S.berth.toPier, -16).add(V().set(0, 4, 0));
  st.dock = { S, t: 0, p0: st.pos.clone(), q0: st.q.clone(), M: S.berth.approach.clone(), A, T: clamp(st.pos.distanceTo(S.berth.pos) / 38, 6, 13) };
  toast('Швартуемся…');
}
function undock() { const S = st.docked; st.docked = null; st.refuel = 0; st.vel.copy(S.berth.toPier).multiplyScalar(-9).add(V().set(0, 3, 0)); toast('Отдали швартовы'); }
function shipLit() { // is the galleon in planet shadow?
  const wp = toWorldPos(st.frame, st.pos, V()); for (const P of PLANETS) { const m = wp.clone().sub(P.pos); const s = P.pos.clone().negate().normalize(); const b = m.dot(s); if (b < 0 && m.lengthSq() - b * b < P.R * P.R) return 0; } return 1;
}
const TIPS = ['Справочная: «Цифры 7–0 ведут автопилот к станциям. Цифры 1–6 — к планетам»', 'Справочная: «Заряд копят паруса, но форсаж съедает его быстро. Заправки у Механоса и Талассы»', 'Справочная: «Не подлетайте к Пасти ближе диска. Буксир дорогой»', 'Справочная: «В таверне «Последний Свет» лучший вид в системе. И худший кофе»', 'Справочная: «Рейсы с вокзала уходят по табло — можно проводить их взглядом с причала»'];
const DRINKS = ['«Туманность»: светится в стакане и немного в голове', '«Горизонт событий»: после второго не возвращаются', 'Квас с Виреи. Пахнет дождём и грибами', 'Чай с Криоса. Остывает быстрее, чем вы успеете подуть', 'Огненный эль с Игниса. Бармен держит рядом огнетушитель'];
const TUNES = ['Органола крутит вальс «Три луны над Механосом»', 'Органола хрипит и выдаёт морскую песню про Талассу', 'Играет «Колыбельная для чёрной дыры». Зал притих'];
let tipN = 0;
function stationAct(S, it) {
  switch (it.id) {
    case 'toShip': if (st.docked === S) { st.mode = 'ship'; st.at = -1; WK.set(SHIP.gang.x - 0.8, 0, SHIP.gang.z, Math.PI / 2, 0); toast('На борту «Астролябии»'); } else toast('«Астролябия» стоит не у этого причала'); break;
    case 'board': { const r = boardRows()[0]; toast(r ? `Ближайший рейс: ${r.ship} — ${r.dest}, ${r.time === 'сейчас' ? 'отходит прямо сейчас' : 'через ' + r.time}` : 'Табло пустое', 4); break; }
    case 'booth0': toast('Кассир: «Билет? У вас свой галеон — вам не билет нужен, а штурман»', 4); break;
    case 'booth1': toast(TIPS[tipN++ % TIPS.length], 5); break;
    case 'booth2': toast('Багаж: «Ваш сундук уже на борту. Мы его, честно, не открывали»', 4); break;
    case 'booth3': toast('Почта: «Писем вам нет. Зато есть открытка с видом на Пасть»', 4); break;
    case 'kiosk': toast('Кот-заправщик: «Солнечный заряд — за счёт заведения. Пушистый сервис»', 4); break;
    case 'pump': if (st.docked === S) { st.refuel = 1; toast('Заправка идёт'); } else toast('Сначала пришвартуйте корабль'); break;
    case 'bar': toast('Бармен-автомат наливает ' + DRINKS[Math.floor(Math.random() * DRINKS.length)], 5); st.drunk = 14; break;
    case 'music': { const mus = S.crowd.list.find(p => p.kind === 'alien' && p.sit && p.x < -9); if (mus) { mus.sway = 4.5; setTimeout(() => { mus.sway = 1.6; }, 20000); } toast('Музыкант кивает и начинает что-то бодрое'); break; }
    case 'jukebox': toast(TUNES[Math.floor(Math.random() * TUNES.length)], 4); break;
    default: toast(it.label);
  }
}
function ladderPoint() { return SHIP.gang.clone().setX(GAL.dims.BMAX + 3.5).applyQuaternion(st.q).add(st.pos); }
function nearInter() {
  if (st.dead || st.dock) return null;
  if (st.mode === 'fly') {
    const S = dockable(); if (S) return { label: `Швартовка: ${S.name}`, act: () => beginDock(S) };
    return null;
  }
  if (st.mode === 'ship') {
    const d = Math.hypot(WK.x - SHIP.helm.x, WK.z - SHIP.helm.z);
    if (d < 1.7 && Math.abs(WK.y - SHIP.helm.y) < 1) return { label: 'Встать к штурвалу', act: () => { st.mode = 'fly'; toast('Вы за штурвалом'); } };
    if (Math.hypot(WK.x - SHIP.gang.x, WK.z - SHIP.gang.z) < 2.0 && Math.abs(WK.y) < 1) {
      if (st.docked) return { label: 'Сойти на причал', act: () => { const S = st.docked; st.mode = 'station'; st.at = S.idx - 100; const p = S.berth.pier; const yaw = Math.atan2(S.berth.toPier.x, S.berth.toPier.z); WK.set(p.x, 0, p.z, yaw, 0); toast(S.name); } };
      if (st.landed && isPlanet(st.frame)) return { label: 'Сойти по трапу', act: () => { const P = PLANETS[st.frame]; const L = ladderPoint(); const d2 = L.clone().normalize(); foot.pos.copy(d2).multiplyScalar(groundR(P, d2, TT, L.length() + 2, true)); foot.fwd.copy(V().set(1, 0, 0).applyQuaternion(st.q)); foot.pitch = 0; foot.vr = 0; st.mode = 'foot'; toast(`${P.name}. F у трапа — подняться на борт`); } };
      return { label: 'Трап (нужна посадка или швартовка)', act: () => toast('Корабль в полёте: сядьте на планету или пришвартуйтесь к станции') };
    }
    return null;
  }
  if (st.mode === 'station') {
    const S = STATIONS[st.at]; let best = null, bk = 1;
    for (const it of S.inter) { const k = Math.hypot(WK.x - it.p.x, WK.z - it.p.z) / it.r; if (k < bk && Math.abs(WK.y - it.p.y) < 2.2) { bk = k; best = it; } }
    return best ? { label: best.label, act: () => stationAct(S, best) } : null;
  }
  if (st.mode === 'foot') {
    if (foot.pos.distanceTo(ladderPoint()) < 9) return { label: 'Подняться на борт', act: () => { st.mode = 'ship'; WK.set(SHIP.gang.x - 0.6, 0, SHIP.gang.z, Math.PI / 2, 0); toast('На борту'); } };
  }
  return null;
}
function action() {
  if (st.dead || st.dock) return;
  const it = nearInter(); if (it) { it.act(); return; }
  if (st.mode === 'fly') { st.mode = 'ship'; WK.set(SHIP.helm.x, SHIP.helm.y, SHIP.helm.z + 0.4, 0, -0.05); toast(st.auto ? 'Автопилот держит курс. Можно пройтись' : 'Вы отошли от штурвала'); }
}

/* ================= simulation ================= */
let TT = T0;
const tmp = V(), tmp2 = V(), qa = new THREE.Quaternion(), AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const camWorld = V(), camWorldQ = new THREE.Quaternion();
let curAlt = 0, curSpeed = 0, nearest = 0, thrust = 0;
function lookQ(f, up) { return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), f, up)); }

function flight(dt, ctl) {
  const k = (c) => ctl && keys[c] ? 1 : 0;
  const fIn = k('KeyW') - k('KeyS') + (ctl ? touch.my : 0), sIn = k('KeyD') - k('KeyA') + (ctl ? touch.mx : 0), uIn = k('Space') - k('KeyC') - k('ControlLeft') + (ctl ? touch.up - touch.dn : 0), roll = k('KeyQ') - k('KeyE');
  let boost = ctl && (keys.ShiftLeft || keys.ShiftRight);
  const mx = ctl ? mdx : 0, my = ctl ? mdy : 0; if (ctl) mdx = mdy = 0;
  const fwd = V().set(0, 0, -1).applyQuaternion(st.q), right = V().set(1, 0, 0).applyQuaternion(st.q), up = V().set(0, 1, 0).applyQuaternion(st.q);
  const F = FR(st.frame), P = isPlanet(st.frame) ? F : null;
  const lit = shipLit(); thrust = 0;
  if (st.refuel && st.docked) { st.fuel = Math.min(1, st.fuel + dt * (st.docked.kind === 'depot' ? 0.14 : 0.07)); if (st.fuel >= 1) { st.refuel = 0; toast('Заряд полон'); } }
  else if (!boost) st.fuel = Math.min(1, st.fuel + dt * 0.0022 * lit);
  // docking manoeuvre (station frame)
  if (st.dock) {
    const D = st.dock; D.t += dt / D.T; const u = Math.min(1, D.t);
    if (u < 0.45) st.pos.lerpVectors(D.p0, D.M, smooth(u / 0.45)); else if (u < 0.78) st.pos.lerpVectors(D.M, D.A, smooth((u - 0.45) / 0.33)); else st.pos.lerpVectors(D.A, D.S.berth.pos, smooth((u - 0.78) / 0.22));
    st.q.slerpQuaternions(D.q0, D.S.berth.q, smooth(Math.min(1, u / 0.7)));
    thrust = u < 0.78 ? 0.4 : 0.1; curSpeed = 0; mdx = mdy = 0;
    if (u >= 1) { st.dock = null; st.docked = D.S; st.vel.set(0, 0, 0); st.camYaw = -1.25; st.camPitch = -0.12; toast(`Пришвартованы: ${D.S.name}. Трап — по правому борту`, 4); if (D.S.kind !== 'tavern' && st.fuel < 0.995) st.refuel = 1; }
    return;
  }
  if (st.docked) {
    const S = st.docked; if (st.frame !== S.idx) setFrame(S.idx);
    st.pos.copy(S.berth.pos); st.q.copy(S.berth.q); st.vel.set(0, 0, 0);
    st.camYaw -= mx * 0.003; st.camPitch = clamp(st.camPitch - my * 0.003, -1.2, 0.7);
    if (ctl && (fIn !== 0 || uIn > 0)) undock();
    curSpeed = 0; curAlt = 0; return;
  }
  // autopilot (world frame)
  if (st.auto) {
    const A0 = st.auto;
    if (A0.lift > 0) { // pull away from the berth first, in the station frame
      const S = A0.S; const des = S.berth.toPier.clone().multiplyScalar(-32).add(V().set(0, 14, 0));
      st.vel.lerp(des, 1 - Math.exp(-2 * dt)); st.pos.addScaledVector(st.vel, dt); A0.lift -= dt; thrust = 0.5; curSpeed = st.vel.length();
      if (A0.lift <= 0) setFrame(-1); return;
    }
    const T = FR(A0.target); const isSt = A0.target >= 100;
    let A;
    if (!isSt) { const n = T.pos.clone().negate().normalize().add(new THREE.Vector3(0, 0.55, 0)).normalize(); A = T.pos.clone().addScaledVector(n, T.R * 2.3); }
    else A = T.berth.approach.clone().applyQuaternion(T.quat).add(T.pos);
    const to = A.sub(st.pos); const dist = to.length(); const dir = to.clone().divideScalar(dist);
    const spd = Math.min(st.fuel > 0 ? 12000 : 400, 60 + dist * 0.85);
    const des = dir.clone().multiplyScalar(spd).add(T.vel);
    const rb = st.pos.length(), lim = isSt ? Math.min(45000, T.pos.length() * 0.8) : 45000; if (rb < lim) des.addScaledVector(st.pos.clone().normalize(), (lim - rb) * 0.6);
    st.vel.lerp(des, 1 - Math.exp(-1.5 * dt)); st.pos.addScaledVector(st.vel, dt);
    for (const Q of PLANETS) if (Q !== T) { const dd = st.pos.clone().sub(Q.pos); const l2 = Q.R + Q.hMax + 400; if (dd.length() < l2) st.pos.copy(Q.pos).addScaledVector(dd.normalize(), l2); }
    const look = dist > 3000 ? dir : (isSt ? dir : T.pos.clone().sub(st.pos).normalize());
    st.q.slerp(lookQ(look, new THREE.Vector3(0, 1, 0)), 1 - Math.exp(-2 * dt));
    curSpeed = st.vel.clone().sub(T.vel).length(); thrust = clamp(curSpeed / 3000, 0.2, 1);
    st.fuel = Math.max(0, st.fuel - dt * 0.006 * Math.min(1.5, curSpeed / 8000));
    if (isSt && dist < 420) { st.auto = null; setFrame(T.idx); beginDock(T); }
    else if (!isSt && dist < 300) { st.auto = null; setFrame(T.idx); st.vel.set(0, 0, 0); toast(`${T.name}. Снижайтесь сами или нажмите L — автопосадка`, 4); }
    if (ctl) mdx = mdy = 0; return;
  }
  if (st.landed && P) {
    const d = st.pos.clone().normalize(); const g = shipGround(P, st.pos, st.q, TT);
    st.pos.copy(d).multiplyScalar(g + shipBottom(P, st.pos, TT)); st.vel.set(0, 0, 0);
    const n = surfNormal(P, d, TT); const f = fwd.clone().addScaledVector(n, -fwd.dot(n)).normalize();
    if (f.lengthSq() > 0.5) st.q.slerp(lookQ(f, n), 1 - Math.exp(-4 * dt));
    st.camYaw -= mx * 0.003; st.camPitch = clamp(st.camPitch - my * 0.003, -1.2, 0.6);
    if (ctl && (uIn > 0 || fIn > 0)) { st.landed = false; st.vel.copy(n).multiplyScalar(14); toast('Взлёт'); }
    curSpeed = 0; curAlt = 0; return;
  }
  // steering
  st.q.multiply(qa.setFromAxisAngle(AX.y, -mx * 0.0016)).multiply(qa.setFromAxisAngle(AX.x, -my * 0.0016));
  if (roll) st.q.multiply(qa.setFromAxisAngle(AX.z, roll * 1.0 * dt));
  if (ctl) { st.camYaw *= Math.exp(-3 * dt); st.camPitch *= Math.exp(-3 * dt); }
  let maxV, alt = 1e9, d = null, g = 0;
  const wpos = toWorldPos(st.frame, st.pos, tmp).clone();
  if (P) {
    const r = st.pos.length(); d = st.pos.clone().divideScalar(r); g = shipGround(P, st.pos, st.q, TT); alt = r - g - shipBottom(P, st.pos, TT);
    maxV = clamp(10 + alt * 0.7, 14, 5000);
    if (!roll && alt < P.R * 2.5) { // level the wings
      const upT = d.clone().addScaledVector(fwd, -d.dot(fwd)); if (upT.lengthSq() > 0.01) { upT.normalize(); const ang = Math.atan2(V().crossVectors(up, upT).dot(fwd), up.dot(upT)); st.q.multiply(qa.setFromAxisAngle(AX.z, -ang * Math.min(1, dt * 1.2))); }
    }
  } else if (F) { // near a station: slow and gentle, keep level with the station
    const S = F; maxV = clamp(12 + (st.pos.length() - S.radius) * 0.6, 25, 2500);
    if (!roll) { const upT = V().set(0, 1, 0).addScaledVector(fwd, -fwd.y); if (upT.lengthSq() > 0.01) { upT.normalize(); const ang = Math.atan2(V().crossVectors(up, upT).dot(fwd), up.dot(upT)); st.q.multiply(qa.setFromAxisAngle(AX.z, -ang * Math.min(1, dt * 1.0))); } }
  } else {
    let ns = 1e12; for (const Q of PLANETS) ns = Math.min(ns, wpos.distanceTo(Q.pos) - Q.R - Q.hMax);
    for (const S of STATIONS) ns = Math.min(ns, wpos.distanceTo(S.pos) - S.radius);
    maxV = clamp(ns * 0.6, 120, 9000);
  }
  if (st.fuel <= 0) { boost = false; maxV = Math.min(maxV, 250); }
  if (boost) maxV = Math.min(maxV * 4, 25000);
  const rbh = wpos.length(); maxV = Math.min(maxV, Math.max(80, (rbh - RS * 1.5) * 0.45));
  const des = V().addScaledVector(fwd, fIn).addScaledVector(right, sIn).addScaledVector(up, uIn).multiplyScalar(maxV);
  if (st.descend && P) {
    if (fIn || sIn || uIn) st.descend = false;
    else { const vdown = clamp(alt * 0.45, 4, 700); des.copy(d).multiplyScalar(-vdown); const f2 = fwd.clone().addScaledVector(d, -fwd.dot(d)).normalize(); if (f2.lengthSq() > 0.5) st.q.slerp(lookQ(f2, d), 1 - Math.exp(-1.5 * dt)); }
  }
  st.vel.lerp(des, 1 - Math.exp(-(boost ? 1.2 : ctl ? 2.0 : 0.8) * dt));
  st.pos.addScaledVector(st.vel, dt);
  curSpeed = st.vel.length(); thrust = ctl ? clamp(Math.abs(fIn) * 0.6 + (boost ? 0.4 : 0) + curSpeed / 3000, 0, 1) : clamp(curSpeed / 400, 0, 0.3);
  if (ctl) st.fuel = Math.max(0, st.fuel - dt * (0.004 * Math.min(1.5, curSpeed / 3000) + (boost && fIn ? 0.012 : 0)));
  if (P) {
    const r = st.pos.length(); d = st.pos.clone().divideScalar(r); g = shipGround(P, st.pos, st.q, TT); const sb = shipBottom(P, st.pos, TT);
    if (r < g + sb) {
      st.pos.copy(d).multiplyScalar(g + sb); const vr = st.vel.dot(d); if (vr < 0) st.vel.addScaledVector(d, -vr);
      if (st.vel.length() < 30 || st.descend) { st.landed = true; st.descend = false; st.vel.set(0, 0, 0); toast(`Посадка: ${P.name}. F — отойти от штурвала, трап по правому борту`, 4); }
    }
    alt = st.pos.length() - g - sb;
  } else if (F) { // station hull contact
    const S = F, p = V(), dd = V();
    for (const o of SHIP.coll) { p.copy(o).applyQuaternion(st.q).add(st.pos); for (const c of S.colliders) { dd.copy(p).sub(c.c); const L = dd.length(), m = c.r + 6.5; if (L < m) { dd.divideScalar(L || 1); st.pos.addScaledVector(dd, m - L); p.addScaledVector(dd, m - L); const vn = st.vel.dot(dd); if (vn < 0) st.vel.addScaledVector(dd, -vn * 1.2); } } }
    alt = 1e9;
  }
  curAlt = alt;
  if (rbh < RS * 1.35 && !st.dead) die();
}
function walk(dt) {
  const P = PLANETS[st.frame]; const k = (c) => keys[c] ? 1 : 0;
  const fIn = k('KeyW') - k('KeyS') + touch.my, sIn = k('KeyD') - k('KeyA') + touch.mx;
  const up = foot.pos.clone().normalize();
  foot.fwd.applyAxisAngle(up, -mdx * 0.0024); foot.pitch = clamp(foot.pitch - mdy * 0.0024, -1.45, 1.45); mdx = mdy = 0;
  foot.fwd.addScaledVector(up, -foot.fwd.dot(up)).normalize();
  const right = V().crossVectors(foot.fwd, up);
  const sp = (keys.ShiftLeft || keys.ShiftRight) ? 10 : 4.2;
  let rf = foot.pos.length();
  const mv = V().addScaledVector(foot.fwd, fIn).addScaledVector(right, sIn); if (mv.lengthSq() > 1) mv.normalize();
  if (mv.lengthSq() > 0) {
    const np = foot.pos.clone().addScaledVector(mv, sp * dt); const nd = np.normalize();
    const gN = groundR(P, nd, TT, rf, true);
    if (gN - rf < 1.0) foot.pos.copy(nd).multiplyScalar(rf);
  }
  const d = foot.pos.clone().normalize(); const g = groundR(P, d, TT, rf, true);
  if ((keys.Space || touch.up) && foot.onG) { foot.vr = 5.5; foot.onG = false; }
  foot.vr -= 9.8 * dt; rf += foot.vr * dt;
  if (rf <= g) { rf = g; foot.vr = 0; foot.onG = true; } else if (foot.onG && foot.vr <= 0 && rf - g < 0.6) { rf = g; foot.vr = 0; } else foot.onG = false;
  foot.pos.copy(d).multiplyScalar(rf);
  curAlt = rf - P.R; curSpeed = mv.length() * sp;
}
function walkLocal(dt, place, reset) {
  const k = (c) => keys[c] ? 1 : 0;
  WK.yaw -= mdx * 0.0023; WK.pitch = clamp(WK.pitch - mdy * 0.0023, -1.45, 1.45); mdx = mdy = 0;
  const fell = WK.move(place, dt, k('KeyW') - k('KeyS') + touch.my, k('KeyD') - k('KeyA') + touch.mx, keys.ShiftLeft || keys.ShiftRight, keys.Space || touch.up);
  if (fell) { reset(); toast('Осторожнее у борта'); }
}
function die() { st.dead = 3.2; $('fade').style.opacity = 1; toast('«Астролябия» пересекла горизонт событий…', 3); }

const _sp = V(), _sq = new THREE.Quaternion(), _eu = new THREE.Euler(), _qb = new THREE.Quaternion();
function shipPose(outP, outQ) {
  outP.copy(st.pos); outQ.copy(st.q);
  if (!st.landed && !st.docked && !st.dock) { outP.add(V().set(0, Math.sin(TT * 0.45) * 0.22, 0).applyQuaternion(st.q)); outQ.multiply(_qb.setFromEuler(_eu.set(Math.sin(TT * 0.23) * 0.008, 0, Math.sin(TT * 0.31) * 0.016))); }
}
function updateCamera(dt) {
  const F = FR(st.frame), fq = F ? F.quat : null;
  shipPose(_sp, _sq);
  const drunk = st.drunk > 0 ? Math.min(1, st.drunk / 4) : 0;
  const wob = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(TT * 0.9) * 0.03 * drunk, Math.sin(TT * 0.6) * 0.04 * drunk, Math.sin(TT * 1.3) * 0.09 * drunk));
  if (st.mode === 'foot') {
    const up = foot.pos.clone().normalize(); const right = V().crossVectors(foot.fwd, up);
    const f = foot.fwd.clone().multiplyScalar(Math.cos(foot.pitch)).addScaledVector(up, Math.sin(foot.pitch));
    const back = f.clone().negate(); const camUp = V().crossVectors(back, right);
    const lq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, camUp, back));
    toWorldPos(st.frame, foot.pos.clone().addScaledVector(up, 1.7), camWorld); camWorldQ.copy(fq).multiply(lq); st.camQ.copy(lq);
    return;
  }
  if (st.mode === 'ship') {
    const lp = WK.eyePos(V()).applyQuaternion(_sq).add(_sp); const lq = _sq.clone().multiply(WK.quat(new THREE.Quaternion())).multiply(wob);
    toWorldPos(st.frame, lp, camWorld); camWorldQ.copy(fq ? fq.clone().multiply(lq) : lq); st.camQ.copy(lq); return;
  }
  if (st.mode === 'station') {
    const S = STATIONS[st.at]; camWorld.copy(WK.eyePos(V())).applyQuaternion(S.quat).add(S.pos); camWorldQ.copy(S.quat).multiply(WK.quat(new THREE.Quaternion())).multiply(wob); return;
  }
  let lp, lq;
  if (st.view === 'cockpit') { lp = V().set(0, SHIP.QD + 1.62, SHIP.helm.z + 0.4).applyQuaternion(_sq).add(_sp); lq = _sq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(st.camPitch * 0.8 - 0.04, st.camYaw, 0, 'YXZ'))); st.camQ.copy(lq); }
  else {
    const off = new THREE.Quaternion().setFromEuler(new THREE.Euler(st.camPitch - 0.22, st.camYaw, 0, 'YXZ'));
    const target = st.q.clone().multiply(off);
    st.camQ.slerp(target, 1 - Math.exp(-(st.auto ? 3 : 5) * dt));
    lq = st.camQ.clone(); lp = _sp.clone().add(new THREE.Vector3(0, 22, 78).applyQuaternion(lq));
    if (isPlanet(st.frame)) { const P = F; const r = lp.length(); const d = lp.clone().divideScalar(r); const g = groundR(P, d, TT, r) + 2; if (r < g) lp.copy(d).multiplyScalar(g); }
  }
  toWorldPos(st.frame, lp, camWorld);
  camWorldQ.copy(fq ? fq.clone().multiply(lq) : lq);
}

/* ================= traffic: sloops between the port and the planets ================= */
const makeSloop = buildSloop(ENV);
const NPC = [['«Чайка»', 2, 'ПП-104'], ['«Бриз»', 3, 'ПП-117'], ['«Комета»', 4, 'ПП-122'], ['«Сорока»', 5, 'ПП-131']].map(([name, dest, flight], k) => ({ name, dest, flight, berth: STATIONS[0].npcBerths[k], g: makeSloop(), off: k * 61 + 7 }));
for (const n of NPC) scene.add(n.g);
const CYC = 240;
const npcPh = (n) => ((TT + n.off) % CYC + CYC) % CYC;
function npcWorld(n, out, outQ) {
  const S = STATIONS[0], ph = npcPh(n), B = n.berth; const toW = (p) => p.clone().applyQuaternion(S.quat).add(S.pos);
  const D = PLANETS[n.dest]; const dst = D.pos.clone().add(S.pos.clone().sub(D.pos).normalize().multiplyScalar(D.R * 1.3));
  const upW = V().set(0, 1, 0).applyQuaternion(S.quat);
  const cruise = (u, a, b) => { const p = a.clone().lerp(b, smooth(u)).addScaledVector(upW, Math.sin(Math.PI * u) * a.distanceTo(b) * 0.06); return p; };
  let p, q = S.quat.clone().multiply(B.q), vis = true, fl = 0;
  if (ph < 45 || ph >= 222) p = toW(B.pos);
  else if (ph < 57) { p = toW(B.pos.clone().lerp(B.approach, smooth((ph - 45) / 12))); fl = 0.5; }
  else if (ph < 117 || (ph >= 150 && ph < 210)) {
    const out = ph < 117; const u = out ? (ph - 57) / 60 : (ph - 150) / 60; const a = out ? toW(B.approach) : dst, b = out ? dst : toW(B.approach);
    p = cruise(u, a, b); const p2 = cruise(Math.min(1, u + 0.01), a, b); const dir = p2.sub(p); if (dir.lengthSq() > 1e-6) q = lookQ(dir.normalize(), upW); fl = 1;
    if ((out && u > 0.97) || (!out && u < 0.03)) vis = false;
  } else if (ph < 150) vis = false;
  else { p = toW(B.approach.clone().lerp(B.pos, smooth((ph - 210) / 12))); fl = 0.5; }
  if (p) out.copy(p); outQ.copy(q); return { vis, fl };
}
function boardRows() {
  return NPC.map(n => { const ph = npcPh(n); const wait = ph < 45 ? 45 - ph : ph < 57 ? 0 : CYC - ph + 45; let status, col = '#9fe8a0';
    if (ph < 45) { status = ph > 28 ? 'ПОСАДКА' : 'ПО ГРАФИКУ'; if (ph > 28) col = '#ffcf6a'; } else if (ph < 57) { status = 'ОТХОДИТ'; col = '#ff9a6a'; } else if (ph < 117) status = 'В ПУТИ'; else if (ph < 150) status = 'НА МЕСТЕ'; else if (ph < 222) { status = 'ВОЗВРАТ'; col = '#9fd8ff'; } else status = 'ПРИБЫЛ';
    return { flight: n.flight, ship: n.name, dest: PLANETS[n.dest].name, wait, time: ph >= 45 && ph < 57 ? 'сейчас' : `${Math.floor(wait)} мин`, status, col }; }).sort((a, b) => a.wait - b.wait);
}
const gameClock = () => { const m = Math.floor(18 * 60 + TT) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
let boardT = 0;

/* ================= lights: a small pool follows the nearest lamps ================= */
const POOL = []; for (let i = 0; i < (LOW ? 3 : 6); i++) { const L = new THREE.PointLight(0xffaa55, 0, 10, 2); scene.add(L); POOL.push(L); }
const cand = [];
function updateLights() {
  cand.length = 0; const p = V();
  const shipW = GAL.group.position, shipQ = GAL.group.quaternion;
  if (shipW.length() < 400) for (const s of GAL.lightSrc) { p.copy(s.p).applyQuaternion(shipQ).add(shipW); const d = p.length(); if (d < s.dist * 2.6) cand.push({ s, x: p.x, y: p.y, z: p.z, k: d / s.dist }); }
  for (const S of STATIONS) { if (S.group.position.length() > 600 || !S.group.visible) continue; for (const s of S.lights) { p.copy(s.p).applyQuaternion(S.group.quaternion).add(S.group.position); const d = p.length(); if (d < s.dist * 2.6) cand.push({ s, x: p.x, y: p.y, z: p.z, k: d / s.dist }); } }
  cand.sort((a, b) => a.k - b.k);
  for (let i = 0; i < POOL.length; i++) {
    const L = POOL[i], c = cand[i]; if (!c) { L.intensity = 0; continue; }
    const s = c.s; L.position.set(c.x, c.y, c.z); L.color.copy(s.color); L.distance = s.dist;
    const fl = s.slow ? 0.85 + 0.15 * Math.sin(TT * 2 + s.ph) : 0.9 + 0.06 * Math.sin(TT * 9 + s.ph) + 0.04 * Math.sin(TT * 23 + s.ph * 3);
    L.intensity = s.I * fl * clamp((2.6 - c.k) / 1.0, 0, 1);
  }
}
key.castShadow = true; { const sc = key.shadow.camera; sc.left = -62; sc.right = 62; sc.top = 62; sc.bottom = -62; sc.near = 1; sc.far = 600; key.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.05; }

function frameUpdate(dt) {
  TT += dt; TIME.value = TT;
  updatePlanets(TT); updateStations(TT);
  if (st.drunk > 0) st.drunk -= dt;
  if (st.dead > 0) { st.dead -= dt; if (st.dead <= 0) { st.dead = 0; spawnDocked(0); $('fade').style.opacity = 0; toast('Буксир дотащил «Астролябию» обратно в порт. Держитесь подальше от горизонта', 4); } }
  else if (!menuOpen) {
    if (st.mode === 'fly') flight(dt, true);
    else { flight(dt, false); if (st.mode === 'foot') walk(dt); else if (st.mode === 'ship') walkLocal(dt, GAL.place, () => { const L = GAL.LOCS.deck; WK.set(L[0], L[1], L[2], L[3]); }); else { const S = STATIONS[st.at]; walkLocal(dt, S.place, () => WK.set(S.spawn[0], S.spawn[1], S.spawn[2], S.spawn[3])); } }
  } else { mdx = mdy = 0; flight(dt, false); }
  // spheres of influence: stations first, then planets
  if (!st.auto && !st.dock && !st.docked && st.mode !== 'foot') {
    const wp = toWorldPos(st.frame, st.pos, tmp2).clone();
    if (st.frame >= 100) { const S = FR(st.frame); if (wp.distanceTo(S.pos) > S.soi * 1.15) setFrame(-1); }
    if (st.frame < 100) {
      let hit = null; for (const S of STATIONS) if (wp.distanceTo(S.pos) < S.soi) { hit = S; break; }
      if (hit) setFrame(hit.idx);
      else if (st.frame < 0) { for (const P of PLANETS) if (wp.distanceTo(P.pos) < P.R * 5) { setFrame(P.idx); break; } }
      else if (st.pos.length() > PLANETS[st.frame].R * 5.5) setFrame(-1);
    }
  }
  updateCamera(dt);
  // floating origin: place everything relative to the camera
  camera.position.set(0, 0, 0); camera.quaternion.copy(camWorldQ); camera.updateMatrixWorld();
  BH.mesh.position.copy(camWorld).negate();
  BH.mat.uniforms.uCam.value.copy(camWorld).applyQuaternion(BH_Q.clone().invert()).divideScalar(RS * BH.S);
  BH.mat.uniforms.uTime.value = TT;
  let nearP = null, nearD = 1e12;
  for (const P of PLANETS) {
    P.group.position.copy(P.pos).sub(camWorld); P.group.quaternion.copy(P.quat);
    P.uni.uPC.value.copy(P.group.position); P.uni.uSunW.value.copy(P.pos).negate().normalize(); P.uni.uSunL.value.copy(P.uni.uSunW.value).applyQuaternion(P.qi);
    const dd = camWorld.distanceTo(P.pos); if (dd - P.R < nearD) { nearD = dd - P.R; nearP = P; }
  }
  ATLAS.frame++;
  for (const P of PLANETS) { const camLocal = tmp2.copy(camWorld).sub(P.pos).applyQuaternion(P.qi); P.terrain.update(camLocal, camera); if (P.scatter) P.scatter.update(camLocal); }
  nearest = nearP.idx;
  // stations
  for (const S of STATIONS) {
    S.group.position.copy(S.pos).sub(camWorld); S.group.quaternion.copy(S.quat);
    const d = S.group.position.length(); S.group.visible = d < 40000; if (d < 4000) S.anim(TT);
    const C = S.orbit.center; if (C) { S.uni.uPC.value.copy(C.group.position); S.uni.uSunW.value.copy(C.uni.uSunW.value); S.uni.uRp.value = C.R; }
    if (S.pumps) { const on = st.docked === S && st.refuel; for (const h of S.pumps) h.visible = !!on; }
  }
  if ((boardT -= dt) <= 0) { boardT = 1; STATIONS[0].board.draw(boardRows(), gameClock()); }
  // the galleon
  shipPose(_sp, _sq); const sw = toWorldPos(st.frame, _sp, tmp); GAL.group.position.copy(sw).sub(camWorld);
  const F = FR(st.frame); GAL.group.quaternion.copy(F ? F.quat.clone().multiply(_sq) : _sq);
  GAL.anim(TT); GAL.sailMat.uniforms.uSun.value.copy(sw).negate().normalize();
  for (const f of GAL.flames) f.scale.set(f.userData.base.x * (0.6 + thrust * 0.5), f.userData.base.y * (0.15 + thrust * 1.3), f.userData.base.z * (0.6 + thrust * 0.5));
  const sP = isPlanet(st.frame) ? PLANETS[st.frame] : (st.frame >= 100 && FR(st.frame).orbit.center) || PLANETS[nearest];
  shipUni.uPC.value.copy(sP.group.position); shipUni.uSunW.value.copy(sP.uni.uSunW.value); shipUni.uRp.value = sP.R;
  // traffic
  for (const n of NPC) { const r = npcWorld(n, tmp2, qa); n.g.visible = r.vis && tmp2.distanceTo(camWorld) < 25000; if (n.g.visible) { n.g.position.copy(tmp2).sub(camWorld); n.g.quaternion.copy(qa); n.g.userData.flame.visible = r.fl > 0; n.g.userData.flame.scale.set(1, 0.4 + r.fl * (0.8 + 0.2 * Math.sin(TT * 30)), 1); } }
  // key light from the black hole, shadows centred on what matters
  const focus = st.mode === 'fly' ? GAL.group.position : V();
  const ldir = tmp2.copy(focus).add(camWorld).normalize();
  key.target.position.copy(focus); key.position.copy(focus).addScaledVector(ldir, -300); key.target.updateMatrixWorld();
  updateLights();
  for (const b of beacons) b.color.setRGB(0.4 + 0.6 * (Math.sin(TT * 3) > 0.6 ? 1 : 0.15), 0.05, 0.03);
  hud(dt);
}

/* ================= HUD ================= */
const fmt = (m) => m >= 10000 ? (m / 1000).toFixed(0) + ' км' : m >= 1000 ? (m / 1000).toFixed(1) + ' км' : Math.max(0, m).toFixed(0) + ' м';
const pv = V();
let promptTxt = '';
function hud(dt) {
  const F = FR(st.frame); const P = isPlanet(st.frame) ? F : null;
  const where = st.mode === 'station' ? STATIONS[st.at].name : st.docked ? st.docked.name : F ? F.name : 'Открытый космос';
  $('loc').textContent = st.dead ? '' : where;
  if (st.mode === 'foot') $('tel').textContent = `пешком · ${(curSpeed * 3.6).toFixed(0)} км/ч`;
  else if (st.mode === 'ship' || st.mode === 'station') $('tel').textContent = `пешком · ${(WK.speed * 3.6).toFixed(0)} км/ч` + (st.mode === 'ship' && !st.docked && !st.landed ? ` · корабль: ${st.auto ? 'автопилот' : curSpeed > 2 ? 'дрейф' : 'стоит'}` : '');
  else $('tel').textContent = st.docked ? 'у причала' + (st.refuel ? ' · заправка' : '') : st.dock ? 'швартовка' : (P && curAlt < 1e8 ? `высота ${fmt(curAlt)} · ` : '') + `скорость ${curSpeed >= 1000 ? (curSpeed / 1000).toFixed(1) + ' км/с' : curSpeed.toFixed(0) + ' м/с'}` + (st.landed ? ' · на земле' : '') + (st.auto ? ' · автопилот' : '') + (st.descend ? ' · автопосадка' : '');
  const z = st.mode === 'ship' ? GAL.place.zone(WK.x, WK.y, WK.z) : st.mode === 'station' ? STATIONS[st.at].zone(WK.x, WK.y, WK.z) : '';
  $('zone').textContent = z;
  $('fuelv').textContent = Math.round(st.fuel * 100) + '%'; $('fuelb').style.width = (st.fuel * 100).toFixed(1) + '%'; $('fuelb').style.background = st.fuel < 0.15 ? '#ff5a3a' : '';
  const it = nearInter(); const pt = it ? (isTouch ? 'F · ' : 'F — ') + it.label : '';
  if (pt !== promptTxt) { promptTxt = pt; $('prompt').textContent = pt; $('prompt').style.display = pt ? 'block' : 'none'; }
  let h;
  if (st.mode === 'foot') h = 'WASD — идти · Shift — бег · Пробел — прыжок · F у трапа — на борт';
  else if (st.mode === 'ship') h = 'WASD — идти · Shift — бег · F у штурвала — встать к рулю · трап по правому борту';
  else if (st.mode === 'station') h = 'WASD — идти · Shift — бег · Пробел — прыжок · F — действие';
  else if (st.dock) h = 'Швартовка…';
  else if (st.docked) h = 'W или Пробел — отшвартоваться · F — отойти от штурвала · 1–6 планеты, 7–0 станции';
  else if (st.landed) h = 'F — отойти от штурвала · Пробел или W — взлёт · мышь — осмотреться';
  else if (st.auto) h = 'Автопилот ведёт «Астролябию». F — пройтись по палубе · цифры — сменить цель';
  else if (P && curAlt < 3000) h = 'Снижайтесь: C — вниз, у земли галеон сядет сам · L — автопосадка';
  else h = 'W — вперёд · Shift — форсаж · мышь — руль · 1–6 планеты · 7–0 станции';
  if (isTouch) h = st.mode === 'fly' ? 'Левый круг — тяга · правая половина — руль · F — действие' : 'Левый круг — идти · F — действие';
  $('hint').textContent = h;
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  const W = innerWidth, H = innerHeight; const indoors = st.mode === 'ship' || st.mode === 'station';
  PLANETS.forEach((Q, i) => {
    const el = marks[i]; pv.copy(Q.group.position); const dist = pv.length() - Q.R;
    if (st.frame === i && dist < Q.R * 1.5 || st.dead || indoors) { el.style.display = 'none'; return; }
    pv.project(camera); if (pv.z > 1 || Math.abs(pv.x) > 1.05 || Math.abs(pv.y) > 1.05) { el.style.display = 'none'; return; }
    el.style.display = 'block'; el.style.left = ((pv.x * 0.5 + 0.5) * W) + 'px'; el.style.top = ((-pv.y * 0.5 + 0.5) * H) + 'px';
    el.textContent = `${i + 1} · ${Q.name} · ${fmt(dist)}`;
  });
  STATIONS.forEach((S, i) => {
    const el = smarks[i]; pv.copy(S.group.position); const dist = pv.length();
    if (dist < 350 || st.dead || st.docked === S || indoors) { el.style.display = 'none'; return; }
    pv.project(camera); if (pv.z > 1 || Math.abs(pv.x) > 1.05 || Math.abs(pv.y) > 1.05) { el.style.display = 'none'; return; }
    el.style.display = 'block'; el.style.left = ((pv.x * 0.5 + 0.5) * W) + 'px'; el.style.top = ((-pv.y * 0.5 + 0.5) * H) + 'px';
    el.textContent = `${(i + 7) % 10} · ${S.name} · ${fmt(dist)}`;
  });
  pv.copy(BH.mesh.position); const bd = pv.length(); pv.project(camera);
  if (!indoors && pv.z < 1 && Math.abs(pv.x) < 1 && Math.abs(pv.y) < 1 && !st.dead) { bhMark.style.display = 'block'; bhMark.style.left = ((pv.x * 0.5 + 0.5) * W) + 'px'; bhMark.style.top = ((-pv.y * 0.5 + 0.5) * H + 26) + 'px'; bhMark.textContent = `Пасть Безмолвия · ${fmt(bd)}`; } else bhMark.style.display = 'none';
}

/* ================= loop ================= */
spawnDocked(0);
let last = performance.now(), running = true;
let ftAvg = 16, lastAdj = 0, fpsT = 0, fpsN = 0, startAt = Infinity;
function adapt(ms, now) {
  if (ms > 250 || now < startAt + 2500) return;
  ftAvg = ftAvg * 0.93 + ms * 0.07; fpsN++; fpsT += ms;
  if (fpsT > 500) { $('fps').textContent = Math.round(1000 * fpsN / fpsT) + ' fps' + (dynScale < 0.99 ? ` · ${Math.round(dynScale * 100)}%` : ''); fpsT = 0; fpsN = 0; }
  if (now - lastAdj < 1200) return; lastAdj = now;
  let ns = dynScale; if (ftAvg > 26) ns = Math.max(0.5, dynScale * 0.85); else if (ftAvg < 15 && dynScale < 1) ns = Math.min(1, dynScale * 1.12);
  if (Math.abs(ns - dynScale) > 0.02) { dynScale = ns; resize(); }
}
function loop(now) {
  if (!running) return;
  const ms = now - last; const dt = Math.min(0.05, ms / 1000); last = now; adapt(ms, now);
  frameUpdate(dt); composer.render();
  requestAnimationFrame(loop);
}
$('hud').hidden = false;
statusEl.textContent = 'Компилируем шейдеры…';
setTimeout(async () => {
  frameUpdate(0.016);
  // precompile every program once so approaching a new planet never stalls
  for (const P of PLANETS) P.terrain.mesh.visible = true;
  const hidden = []; scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera); } catch (e) { }
  for (const o of hidden) o.visible = false;
  frameUpdate(0.016); composer.render();
  statusEl.textContent = 'Готово. Нажмите «Начать полёт» или выберите планету.';
  applyOffset(); last = performance.now(); startAt = last; requestAnimationFrame(loop);
}, 30);

window.__sys = {
  stop() { running = false; }, scene, camera, renderer, composer, bloom, PLANETS, st, foot, keys, THREE,
  frame(dt = 0.016) { frameUpdate(dt); composer.render(); },
  sim(dt = 0.016) { frameUpdate(dt); },
  settle(n = 80) { for (let i = 0; i < n; i++) { frameUpdate(0.0005); if (PLANETS.every(P => P.terrain.queue.size === 0) && i > 3) break; } for (const P of PLANETS) if (P.scatter && P.scatter.job) { while (!P.scatter.job.next().done); P.scatter.job = null; } },
  stats() { renderer.info.autoReset = false; renderer.info.reset(); frameUpdate(0.0005); composer.render(); const r = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; renderer.info.autoReset = true; return r; },
  spawn, setFrame, startAuto, menu: showMenu,
  place(pi, lat, lon, alt, yaw = 0, pitch = 0, landed = false) {
    updatePlanets(TT); updateStations(TT); st.auto = null; st.descend = false; st.mode = 'fly'; st.docked = null; st.dock = null; st.frame = pi; const P = PLANETS[pi];
    const d = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
    const g = groundR(P, d, TT, 1e9); st.pos.copy(d).multiplyScalar(g + SHIP.bottom + alt); st.vel.set(0, 0, 0);
    const e = new THREE.Vector3(0, 1, 0); const t1 = V().crossVectors(e, d).normalize(); const t2 = V().crossVectors(d, t1);
    const f = t2.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(t1, Math.sin(yaw)).multiplyScalar(Math.cos(pitch)).addScaledVector(d, Math.sin(pitch)).normalize();
    st.q.copy(lookQ(f, d)); st.camQ.copy(st.q); st.landed = landed; st.camYaw = 0; st.camPitch = 0;
  },
  sunDirLocal(pi) { const P = PLANETS[pi]; updatePlanets(TT); return P.pos.clone().negate().normalize().applyQuaternion(P.qi); },
  setT(t) { TT = t; },
  flush() { for (const P of PLANETS) if (P.scatter && P.scatter.job) { while (!P.scatter.job.next().done); P.scatter.job = null; } },
  walkOut() { action(); },
  info() { return { baked: PLANETS.map(P => P.terrain.baked), queue: PLANETS.map(P => P.terrain.queue.size), leaves: PLANETS.map(P => P.terrain.leafCount), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, frame: st.frame, alt: curAlt, mode: st.mode, landed: st.landed }; },
  groundR, STATIONS, GAL, WK, NPC, boardRows,
  dock(k = 0) { spawnDocked(k); },
  walkShip(x, y, z, yaw = 0, pitch = 0) { st.mode = 'ship'; WK.set(x, y, z, yaw, pitch); },
  walkStation(k, x, y, z, yaw = 0, pitch = 0) { const S = STATIONS[k]; if (st.docked !== S) spawnDocked(k); st.mode = 'station'; st.at = k; WK.set(x, y, z, yaw, pitch); },
  near() { const it = nearInter(); return it ? it.label : null; },
  act() { action(); },
  stState() { return { mode: st.mode, frame: st.frame, docked: st.docked ? st.docked.name : null, dock: !!st.dock, auto: st.auto ? st.auto.target : null, fuel: +st.fuel.toFixed(3), landed: st.landed, speed: +curSpeed.toFixed(1), alt: +curAlt.toFixed(1), wk: [WK.x, WK.y, WK.z].map(v => +v.toFixed(2)) }; },
};
