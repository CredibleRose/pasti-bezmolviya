import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PLANETS, waveJS } from './planets.js';
import { Terrain, Atlas } from './terrain.js';
import { makeSky, makeBlackHole, makeAtmosphere, makeClouds, makeAurora } from './space.js';
import { buildVireya, buildKryos, buildKristalis, buildMechanos, shadowify } from './props.js';
import { buildShip } from './ship.js';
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

/* ================= ship & player state ================= */
const SHIP = buildShip(ENV);
const shipUni = { uPC: { value: V() }, uSunW: { value: V() }, uRp: { value: 1 } };
for (const m of SHIP.mats) shadowify(m, shipUni, 1);
scene.add(SHIP.group);
const st = { frame: 0, pos: V(), vel: V(), q: new THREE.Quaternion(), landed: false, mode: 'fly', auto: null, descend: false, view: 'chase', camQ: new THREE.Quaternion(), camYaw: 0, camPitch: 0, dead: 0 };
const foot = { pos: V(), fwd: V(), pitch: 0, vr: 0, onG: true };
const omegaV = (P) => new THREE.Vector3(0, P.omega, 0);

function toWorldPos(frame, p, out) { if (frame < 0) return out.copy(p); const P = PLANETS[frame]; return out.copy(p).applyQuaternion(P.quat).add(P.pos); }
function setFrame(nf) {
  if (nf === st.frame) return;
  const wp = V(), wv = V(), wq = new THREE.Quaternion();
  if (st.frame >= 0) { const P = PLANETS[st.frame]; wp.copy(st.pos).applyQuaternion(P.quat).add(P.pos); wv.copy(omegaV(P).cross(st.pos)).add(st.vel).applyQuaternion(P.quat).add(P.vel); wq.copy(P.quat).multiply(st.q); }
  else { wp.copy(st.pos); wv.copy(st.vel); wq.copy(st.q); }
  const cq = st.frame >= 0 ? PLANETS[st.frame].quat.clone().multiply(st.camQ) : st.camQ.clone();
  if (nf >= 0) { const P = PLANETS[nf]; st.pos.copy(wp).sub(P.pos).applyQuaternion(P.qi); st.vel.copy(wv).sub(P.vel).applyQuaternion(P.qi).sub(omegaV(P).cross(st.pos)); st.q.copy(P.qi).multiply(wq); st.camQ.copy(P.qi).multiply(cq); }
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

/* spawn: above Vireya, near the terminator, black hole rising ahead */
function spawn(pi = 0, alt = 520) {
  st.mode = 'fly'; st.landed = false; st.auto = null; st.descend = false; st.frame = -1; st.camYaw = 0; st.camPitch = 0;
  const P = PLANETS[pi]; updatePlanets(TT);
  const { L, dip, d } = spawnGeom(P, alt);
  st.frame = pi; st.pos.copy(d).multiplyScalar(P.R + Math.max(0, P.H(d.x, d.y, d.z)) + alt); st.vel.set(0, 0, 0);
  const t = L.clone().addScaledVector(d, -L.dot(d)).normalize();
  const f = t.multiplyScalar(Math.cos(0.1)).addScaledVector(d, -Math.sin(0.1)).normalize();
  const upv = V().crossVectors(V().crossVectors(f, d), f).normalize();
  st.q.setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), f, upv)); st.camQ.copy(st.q);
}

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
  const dg = parseInt(e.key, 10); if (dg >= 1 && dg <= 6) startAuto(dg - 1);
  if (e.code === 'KeyF') action();
  if (e.code === 'KeyL' && st.mode === 'fly' && st.frame >= 0 && !st.landed) { st.descend = !st.descend; toast(st.descend ? 'Автопосадка' : 'Автопосадка отменена'); }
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
$('tLand').addEventListener('touchstart', (e) => { if (st.frame >= 0 && !st.landed) st.descend = !st.descend; e.preventDefault(); }, { passive: false });

/* ================= UI ================= */
$('plist').innerHTML = PLANETS.map((P, i) => `<div class="pl"><i style="background:${P.mark}"></i><div><b>${i + 1}. ${P.name}</b><p>${P.desc}</p></div><button data-i="${i}">Лететь</button></div>`).join('');
$('plist').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; showMenu(false); tryLock(); startAuto(+b.dataset.i); });
$('bStart').onclick = () => { showMenu(false); tryLock(); canvas.focus(); };
$('menuBtn').onclick = () => { if (document.pointerLockElement) document.exitPointerLock(); showMenu(!menuOpen); };
const bQ = $('bQual'); const qLabel = () => { bQ.textContent = 'Качество: ' + (LOW ? 'облегчённое' : 'высокое') + ' (перезагрузка)'; }; qLabel();
bQ.onclick = () => { LOW = !LOW; try { localStorage.setItem('pasti-q', LOW ? 'low' : 'high'); } catch (e) { } qLabel(); location.reload(); };
let toastT = 0; function toast(s, dur = 2.6) { $('toast').textContent = s; $('toast').style.opacity = 1; toastT = dur; }
const marks = PLANETS.map(P => { const d = document.createElement('div'); d.className = 'mk'; d.style.color = P.mark; $('marks').appendChild(d); return d; });
const bhMark = document.createElement('div'); bhMark.className = 'mk'; bhMark.style.color = '#ffb46a'; $('marks').appendChild(bhMark);

function startAuto(i) {
  if (st.dead) return;
  if (st.mode === 'foot') { st.mode = 'fly'; }
  st.landed = false; st.descend = false; setFrame(-1); st.auto = { target: i };
  toast(`Автопилот: курс на ${PLANETS[i].name}`);
}
function action() {
  if (st.mode === 'fly' && st.landed && st.frame >= 0) {
    const P = PLANETS[st.frame]; const right = new THREE.Vector3(1, 0, 0).applyQuaternion(st.q); const p = st.pos.clone().addScaledVector(right, 6);
    const d = p.clone().normalize(); foot.pos.copy(d).multiplyScalar(groundR(P, d, TT, p.length() + 2, true));
    foot.fwd.copy(new THREE.Vector3(0, 0, -1).applyQuaternion(st.q)); foot.pitch = 0; foot.vr = 0; st.mode = 'foot';
    toast('Вы вышли из ялика. F рядом с ним — вернуться');
  } else if (st.mode === 'foot') {
    if (foot.pos.distanceTo(st.pos) < 16) { st.mode = 'fly'; toast('На борту'); } else toast('Подойдите к ялику ближе');
  } else if (st.mode === 'fly' && !st.landed) toast('Сначала сядьте: снижайтесь или нажмите L');
}

/* ================= simulation ================= */
let TT = T0;
const tmp = V(), tmp2 = V(), qa = new THREE.Quaternion(), AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const camWorld = V(), camWorldQ = new THREE.Quaternion();
let curAlt = 0, curSpeed = 0, nearest = 0;
function lookQ(f, up) { return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), f, up)); }

function flight(dt) {
  const k = (c) => keys[c] ? 1 : 0;
  const fIn = k('KeyW') - k('KeyS') + touch.my, sIn = k('KeyD') - k('KeyA') + touch.mx, uIn = k('Space') - k('KeyC') - k('ControlLeft') + touch.up - touch.dn, roll = k('KeyQ') - k('KeyE');
  const boost = keys.ShiftLeft || keys.ShiftRight;
  const fwd = V().set(0, 0, -1).applyQuaternion(st.q), right = V().set(1, 0, 0).applyQuaternion(st.q), up = V().set(0, 1, 0).applyQuaternion(st.q);
  const P = st.frame >= 0 ? PLANETS[st.frame] : null;
  // autopilot (world frame)
  if (st.auto) {
    const T = PLANETS[st.auto.target];
    const n = T.pos.clone().negate().normalize().add(new THREE.Vector3(0, 0.55, 0)).normalize();
    const A = T.pos.clone().addScaledVector(n, T.R * 2.3);
    const to = A.sub(st.pos); const dist = to.length(); const dir = to.clone().divideScalar(dist);
    const spd = Math.min(12000, 60 + dist * 0.85);
    const des = dir.clone().multiplyScalar(spd).add(T.vel);
    const rb = st.pos.length(); if (rb < 45000) des.addScaledVector(st.pos.clone().normalize(), (45000 - rb) * 0.6);
    st.vel.lerp(des, 1 - Math.exp(-1.5 * dt)); st.pos.addScaledVector(st.vel, dt);
    for (const Q of PLANETS) if (Q !== T) { const dd = st.pos.clone().sub(Q.pos); const lim = Q.R + Q.hMax + 400; if (dd.length() < lim) st.pos.copy(Q.pos).addScaledVector(dd.normalize(), lim); }
    const look = dist > 3000 ? dir : T.pos.clone().sub(st.pos).normalize();
    st.q.slerp(lookQ(look, new THREE.Vector3(0, 1, 0)), 1 - Math.exp(-2 * dt));
    if (dist < 300) { st.auto = null; setFrame(T.idx); st.vel.set(0, 0, 0); toast(`${T.name}. Снижайтесь сами или нажмите L — автопосадка`, 4); }
    curSpeed = st.vel.length(); mdx = mdy = 0; return;
  }
  if (st.landed && P) {
    const d = st.pos.clone().normalize(); const g = groundR(P, d, TT, st.pos.length() + 1);
    st.pos.copy(d).multiplyScalar(g + SHIP.bottom); st.vel.set(0, 0, 0);
    const n = surfNormal(P, d, TT); const f = fwd.clone().addScaledVector(n, -fwd.dot(n)).normalize();
    if (f.lengthSq() > 0.5) st.q.slerp(lookQ(f, n), 1 - Math.exp(-4 * dt));
    st.camYaw -= mdx * 0.003; st.camPitch = clamp(st.camPitch - mdy * 0.003, -1.2, 0.6); mdx = mdy = 0;
    if (uIn > 0 || fIn > 0) { st.landed = false; st.vel.copy(n).multiplyScalar(12); toast('Взлёт'); }
    curSpeed = 0; curAlt = 0; return;
  }
  // steering
  st.q.multiply(qa.setFromAxisAngle(AX.y, -mdx * 0.0022)).multiply(qa.setFromAxisAngle(AX.x, -mdy * 0.0022)); mdx = mdy = 0;
  if (roll) st.q.multiply(qa.setFromAxisAngle(AX.z, roll * 1.4 * dt));
  st.camYaw *= Math.exp(-3 * dt); st.camPitch *= Math.exp(-3 * dt);
  let maxV, alt = 1e9, d = null, g = 0;
  if (P) {
    const r = st.pos.length(); d = st.pos.clone().divideScalar(r); g = groundR(P, d, TT, r); alt = r - g - SHIP.bottom;
    maxV = clamp(10 + alt * 0.7, 14, 5000);
    if (!roll && alt < P.R * 2.5) { // level the wings
      const upT = d.clone().addScaledVector(fwd, -d.dot(fwd)); if (upT.lengthSq() > 0.01) { upT.normalize(); const ang = Math.atan2(V().crossVectors(up, upT).dot(fwd), up.dot(upT)); st.q.multiply(qa.setFromAxisAngle(AX.z, -ang * Math.min(1, dt * 1.2))); }
    }
  } else {
    let ns = 1e12; for (const Q of PLANETS) ns = Math.min(ns, st.pos.distanceTo(Q.pos) - Q.R - Q.hMax);
    maxV = clamp(ns * 0.6, 300, 9000);
  }
  if (boost) maxV = Math.min(maxV * 4, 25000);
  const wpos = toWorldPos(st.frame, st.pos, tmp); const rbh = wpos.length(); maxV = Math.min(maxV, Math.max(80, (rbh - RS * 1.5) * 0.45));
  const des = V().addScaledVector(fwd, fIn).addScaledVector(right, sIn).addScaledVector(up, uIn).multiplyScalar(maxV);
  if (st.descend && P) {
    if (fIn || sIn || uIn) st.descend = false;
    else { const vdown = clamp(alt * 0.45, 4, 700); des.copy(d).multiplyScalar(-vdown); const f2 = fwd.clone().addScaledVector(d, -fwd.dot(d)).normalize(); if (f2.lengthSq() > 0.5) st.q.slerp(lookQ(f2, d), 1 - Math.exp(-1.5 * dt)); }
  }
  st.vel.lerp(des, 1 - Math.exp(-(boost ? 1.2 : 2.2) * dt));
  st.pos.addScaledVector(st.vel, dt);
  if (P) {
    const r = st.pos.length(); d = st.pos.clone().divideScalar(r); g = groundR(P, d, TT, r + 1);
    if (r < g + SHIP.bottom) {
      st.pos.copy(d).multiplyScalar(g + SHIP.bottom); const vr = st.vel.dot(d); if (vr < 0) st.vel.addScaledVector(d, -vr);
      if (st.vel.length() < 30 || st.descend) { st.landed = true; st.descend = false; st.vel.set(0, 0, 0); toast(`Посадка: ${P.name}. F — выйти`); }
    }
    alt = st.pos.length() - g - SHIP.bottom;
  }
  curAlt = alt; curSpeed = st.vel.length();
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
function die() {
  st.dead = 3.2; $('fade').style.opacity = 1; toast('Ялик пересёк горизонт событий…', 3);
}

function updateCamera(dt) {
  const fq = st.frame >= 0 ? PLANETS[st.frame].quat : null;
  if (st.mode === 'foot') {
    const up = foot.pos.clone().normalize(); const right = V().crossVectors(foot.fwd, up);
    const f = foot.fwd.clone().multiplyScalar(Math.cos(foot.pitch)).addScaledVector(up, Math.sin(foot.pitch));
    const back = f.clone().negate(); const camUp = V().crossVectors(back, right);
    const lq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, camUp, back));
    const lp = foot.pos.clone().addScaledVector(up, 1.7);
    toWorldPos(st.frame, lp, camWorld); camWorldQ.copy(fq).multiply(lq); st.camQ.copy(lq);
    return;
  }
  let lp, lq;
  if (st.view === 'cockpit') { lp = st.pos.clone().add(new THREE.Vector3(0, 1.25, -1.5).applyQuaternion(st.q)); lq = st.q.clone(); st.camQ.copy(lq); }
  else {
    const off = new THREE.Quaternion().setFromEuler(new THREE.Euler(st.camPitch - 0.2, st.camYaw, 0, 'YXZ'));
    const target = st.q.clone().multiply(off);
    st.camQ.slerp(target, 1 - Math.exp(-(st.auto ? 3 : 6) * dt));
    lq = st.camQ.clone(); lp = st.pos.clone().add(new THREE.Vector3(0, 6.2, 17).applyQuaternion(lq));
    if (st.frame >= 0) { const P = PLANETS[st.frame]; const r = lp.length(); const d = lp.clone().divideScalar(r); const g = groundR(P, d, TT, r) + 1.2; if (r < g) lp.copy(d).multiplyScalar(g); }
  }
  toWorldPos(st.frame, lp, camWorld);
  camWorldQ.copy(fq ? fq.clone().multiply(lq) : lq);
}

function frameUpdate(dt) {
  TT += dt; TIME.value = TT;
  updatePlanets(TT);
  if (st.dead > 0) { st.dead -= dt; if (st.dead <= 0) { st.dead = 0; spawn(0); $('fade').style.opacity = 0; toast('Вас выбросило у Виреи. Держитесь подальше от горизонта'); } }
  else if (!menuOpen) { if (st.mode === 'fly') flight(dt); else walk(dt); }
  else { mdx = mdy = 0; if (st.mode === 'fly' && !st.landed && !st.auto) { st.vel.multiplyScalar(Math.exp(-2 * dt)); st.pos.addScaledVector(st.vel, dt); } else if (st.auto) flight(dt); }
  // sphere of influence
  if (!st.auto && st.mode === 'fly') {
    if (st.frame < 0) { for (const P of PLANETS) if (st.pos.distanceTo(P.pos) < P.R * 5) { setFrame(P.idx); break; } }
    else if (st.pos.length() > PLANETS[st.frame].R * 5.5) setFrame(-1);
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
  // ship
  const sw = toWorldPos(st.frame, st.pos, tmp); SHIP.group.position.copy(sw).sub(camWorld);
  SHIP.group.quaternion.copy(st.frame >= 0 ? PLANETS[st.frame].quat.clone().multiply(st.q) : st.q);
  SHIP.group.visible = !(st.view === 'cockpit' && st.mode === 'fly');
  const thr = st.mode === 'fly' && !st.landed ? clamp(curSpeed / 400, 0.15, 1) : 0;
  SHIP.flame.scale.set(1, 0.3 + thr * 1.6, 1); SHIP.flameMat.opacity = thr > 0 ? 0.35 + thr * 0.5 : 0;
  SHIP.legs.visible = st.landed || (curAlt < 60 && st.frame >= 0);
  const sP = PLANETS[st.frame >= 0 ? st.frame : nearest]; shipUni.uPC.value.copy(sP.group.position); shipUni.uSunW.value.copy(sP.uni.uSunW.value); shipUni.uRp.value = sP.R;
  key.position.copy(camWorld).negate().normalize().multiplyScalar(1000); key.target.position.set(0, 0, 0);
  for (const b of beacons) b.color.setRGB(0.4 + 0.6 * (Math.sin(TT * 3) > 0.6 ? 1 : 0.15), 0.05, 0.03);
  hud(dt);
}

/* ================= HUD ================= */
const fmt = (m) => m >= 10000 ? (m / 1000).toFixed(0) + ' км' : m >= 1000 ? (m / 1000).toFixed(1) + ' км' : Math.max(0, m).toFixed(0) + ' м';
const pv = V();
function hud(dt) {
  const P = st.frame >= 0 ? PLANETS[st.frame] : null;
  $('loc').textContent = st.dead ? '' : P ? P.name : 'Открытый космос';
  if (st.mode === 'foot') $('tel').textContent = `пешком · ${(curSpeed * 3.6).toFixed(0)} км/ч`;
  else $('tel').textContent = (P && curAlt < 1e8 ? `высота ${fmt(curAlt)} · ` : '') + `скорость ${curSpeed >= 1000 ? (curSpeed / 1000).toFixed(1) + ' км/с' : curSpeed.toFixed(0) + ' м/с'}` + (st.landed ? ' · на земле' : '') + (st.auto ? ' · автопилот' : '') + (st.descend ? ' · автопосадка' : '');
  let h;
  if (st.mode === 'foot') h = 'WASD — идти · Shift — бег · Пробел — прыжок · F у ялика — сесть';
  else if (st.landed) h = 'F — выйти пешком · Пробел или W — взлёт · мышь — осмотреться';
  else if (st.auto) h = 'Автопилот ведёт ялик. Любая цифра 1–6 — сменить цель';
  else if (P && curAlt < 3000) h = 'Снижайтесь: C — вниз, у земли ялик сядет сам · L — автопосадка';
  else h = 'W — вперёд · Shift — форсаж · мышь — руль · 1–6 — автопилот к планете';
  if (isTouch) h = st.mode === 'foot' ? 'Левый круг — идти · F у ялика — сесть' : 'Левый круг — тяга · правая половина — руль · L — посадка';
  $('hint').textContent = h;
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  const W = innerWidth, H = innerHeight;
  PLANETS.forEach((Q, i) => {
    const el = marks[i]; pv.copy(Q.group.position); const dist = pv.length() - Q.R;
    if (st.frame === i && dist < Q.R * 1.5 || st.dead) { el.style.display = 'none'; return; }
    pv.project(camera); if (pv.z > 1 || Math.abs(pv.x) > 1.05 || Math.abs(pv.y) > 1.05) { el.style.display = 'none'; return; }
    el.style.display = 'block'; el.style.left = ((pv.x * 0.5 + 0.5) * W) + 'px'; el.style.top = ((-pv.y * 0.5 + 0.5) * H) + 'px';
    el.textContent = `${i + 1} · ${Q.name} · ${fmt(dist)}`;
  });
  pv.copy(BH.mesh.position); const bd = pv.length(); pv.project(camera);
  if (pv.z < 1 && Math.abs(pv.x) < 1 && Math.abs(pv.y) < 1 && !st.dead) { bhMark.style.display = 'block'; bhMark.style.left = ((pv.x * 0.5 + 0.5) * W) + 'px'; bhMark.style.top = ((-pv.y * 0.5 + 0.5) * H + 26) + 'px'; bhMark.textContent = `Пасть Безмолвия · ${fmt(bd)}`; } else bhMark.style.display = 'none';
}

/* ================= loop ================= */
spawn(0);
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
    updatePlanets(TT); st.auto = null; st.descend = false; st.mode = 'fly'; st.frame = pi; const P = PLANETS[pi];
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
  groundR,
};
