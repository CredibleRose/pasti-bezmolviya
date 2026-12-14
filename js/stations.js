import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeKit, M, V3, rng, ctex, planks, Crowd, clamp } from './kit.js';
import { shadowify } from './props.js';

/* Stations of the system: a port with a passenger terminal, solar fuel depots and a tavern on an asteroid.
   Station-local space: y is up, the decks are at y = 0. Ships moor along piers with the deck 1.7 m below the pier. */
const DS = THREE.DoubleSide;
let TX = null;
function textures() {
  if (TX) return TX;
  TX = {};
  TX.deck = ctex(512, 512, (g, w, h) => planks(g, w, h, { n: 8, base: [168, 120, 76], seed: 3 }), [1, 1]);
  TX.wood = ctex(512, 512, (g, w, h) => planks(g, w, h, { n: 4, base: [150, 104, 68], seam: 'rgba(40,20,8,.25)', grain: 22, seed: 5 }), [0.5, 0.5]);
  TX.plate = ctex(512, 512, (g, w, h) => {
    g.fillStyle = '#5b5a60'; g.fillRect(0, 0, w, h); const r = rng(9);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 80 + r() * 25; g.fillStyle = `rgb(${v},${v},${v + 6})`; g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122); g.fillStyle = 'rgba(0,0,0,.45)'; for (const [a, b] of [[10, 10], [114, 10], [10, 114], [114, 114]]) { g.beginPath(); g.arc(x * 128 + a, y * 128 + b, 4, 0, 7); g.fill(); } }
  }, [0.5, 0.5]);
  TX.stone = ctex(512, 512, (g, w, h) => {
    g.fillStyle = '#6b625a'; g.fillRect(0, 0, w, h); const r = rng(11);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) { const o = (y % 2) * 42, v = 95 + r() * 40; g.fillStyle = `rgb(${v},${v * 0.92},${v * 0.82})`; g.fillRect(x * 86 + o + 3, y * 64 + 3, 80, 58); }
  }, [0.5, 0.5]);
  return TX;
}
function signTex(text, sub, col = '#ffd890') {
  return ctex(1024, 192, (g, w, h) => {
    g.fillStyle = '#2a170c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d8a54e'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 74px Georgia, serif'; g.fillText(text, w / 2, sub ? 78 : h / 2);
    if (sub) { g.font = 'italic 40px Georgia, serif'; g.fillStyle = '#e8c9a2'; g.fillText(sub, w / 2, 148); }
  });
}
function mats(env, uni) {
  const T = textures();
  const s = (o) => shadowify(new THREE.MeshStandardMaterial(Object.assign({ envMap: env, envMapIntensity: 0.5 }, o)), uni, 1);
  return {
    deck: s({ map: T.deck, roughness: 0.85 }), wood: s({ map: T.wood, color: 0xd2a27a, roughness: 0.7 }), dark: s({ map: T.wood, color: 0x6a4630, roughness: 0.65 }),
    darkDS: s({ map: T.wood, color: 0x6a4630, roughness: 0.65, side: DS }), pale: s({ map: T.wood, color: 0xe8c9a2, roughness: 0.8 }),
    brass: s({ color: 0xd8a54e, metalness: 1, roughness: 0.3, envMapIntensity: 1.2 }), copper: s({ color: 0xc0683c, metalness: 1, roughness: 0.38, envMapIntensity: 1.1 }),
    iron: s({ color: 0x34333a, metalness: 0.8, roughness: 0.45, envMapIntensity: 0.8 }), plate: s({ map: T.plate, metalness: 0.6, roughness: 0.5 }),
    stone: s({ map: T.stone, roughness: 0.95 }), rock: s({ vertexColors: true, roughness: 0.95, flatShading: true }),
    glass: s({ color: 0xa8c8ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: DS, envMapIntensity: 1.5 }),
    lamp: s({ color: 0xffdcaa, emissive: 0xffa14a, emissiveIntensity: 2.6 }), cyan: s({ color: 0x7ffff0, emissive: 0x22e0d0, emissiveIntensity: 2.6, roughness: 0.2 }), bulb: s({ color: 0x9ffff4, emissive: 0x22d8c8, emissiveIntensity: 0.9, roughness: 0.3 }),
    fuel: s({ color: 0xc8741a, emissive: 0xff7a10, emissiveIntensity: 0.9, roughness: 0.25, transparent: true, opacity: 0.94 }),
    cloth: s({ color: 0xe0a050, emissive: 0xff8a2a, emissiveIntensity: 0.28, side: DS, transparent: true, opacity: 0.62, depthWrite: false }),
    red: s({ color: 0x7c1b22, roughness: 0.9 }), redDS: s({ color: 0x6a2018, roughness: 0.85, side: DS }), green: s({ color: 0x1f4a32, roughness: 0.9 }), linen: s({ color: 0xe6dcc6, roughness: 0.95 }),
    sigG: s({ color: 0x80ff9a, emissive: 0x30ff60, emissiveIntensity: 4 }), sigR: s({ color: 0xff8070, emissive: 0xff3020, emissiveIntensity: 4 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }), people: s({ vertexColors: true, roughness: 0.8 }),
  };
}
const NOSH = new Set(['glass', 'lamp', 'cyan', 'fuel', 'cloth', 'glow', 'sigG', 'sigR']);

/* ---------- shared pieces ---------- */
function colorize(g, fn) { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const c = fn(p.getX(i), p.getY(i), p.getZ(i)); a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function hash3(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz; const u = (t) => t * t * (3 - 2 * t);
  let v = 0; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) v += hash3(ix + a, iy + b, iz + c) * (a ? u(fx) : 1 - u(fx)) * (b ? u(fy) : 1 - u(fy)) * (c ? u(fz) : 1 - u(fz));
  return v;
}
/* a rock mass with a flat top at y = top; crystals scattered on it */
function rockMass(K, rx, ry, rz, cy, top, seed) {
  let g = new THREE.IcosahedronGeometry(1, 5); const p = g.attributes.position; const r = rng(seed);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = vnoise(x * 2.1 + seed, y * 2.1, z * 2.1) * 0.5 + vnoise(x * 5 + seed, y * 5, z * 5) * 0.22 + vnoise(x * 11, y * 11 + seed, z * 11) * 0.08;
    const k = 0.78 + n * 0.5; let X = x * rx * k, Y = cy + y * ry * k * (y < 0 ? 1.15 : 1), Z = z * rz * k;
    if (Y > top) Y = top - 0.15 - vnoise(X * 0.2, 0, Z * 0.2) * 0.4;
    p.setXYZ(i, X, Y, Z);
  }
  g = colorize(g, (x, y, z) => { const n = vnoise(x * 0.15, y * 0.15, z * 0.15); const d = 0.09 + n * 0.11; return [d * 1.15, d * 0.95, d * 0.8]; });
  g.computeVertexNormals(); K.put('rock', g);
  const crystals = [];
  for (let i = 0; i < 26; i++) {
    const th = r() * 6.283, ph = 0.35 + r() * 1.1; const d = V3(Math.cos(th) * Math.sin(ph), -Math.cos(ph), Math.sin(th) * Math.sin(ph));
    const pos = V3(d.x * rx * 0.8, cy + d.y * ry * 0.95, d.z * rz * 0.8); if (pos.y > top - 2) continue;
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().add(V3((r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6)).normalize());
    const s = 1.5 + r() * 3.5; const cg = new THREE.ConeGeometry(0.5 * s, 3 * s, 5); cg.translate(0, 1.2 * s, 0);
    K.put('cyan', cg, new THREE.Matrix4().compose(pos, q, V3(1, 1, 1))); crystals.push(pos);
  }
  return crystals;
}
/* pier along a direction: u runs outward, v across; returns mapping */
function pierMap(dir) {
  return {
    xz: (u, v) => dir === 'x+' ? [u, v] : dir === 'x-' ? [-u, -v] : dir === 'z+' ? [-v, u] : [v, -u],
    along: dir[0] === 'x',
  };
}
function buildPier(K, S, dir, u0, u1, hw, gaps, lamps = true) {
  const P = pierMap(dir); const y = 0;
  const bx = (key, lu, h, lv, u, yy, v, o) => { const [x, z] = P.xz(u, v); return P.along ? K.box(key, lu, h, lv, x, yy, z, 0, o) : K.box(key, lv, h, lu, x, yy, z, 0, o); };
  const [ax, az] = P.xz(u0, -hw), [bx2, bz] = P.xz(u1, hw);
  K.floorRect(ax, bx2, az, bz, y, null);
  bx('deck', u1 - u0, 0.35, hw * 2, (u0 + u1) / 2, y - 0.175, 0, { us: 2 });
  for (const sv of [-1, 1]) bx('dark', u1 - u0, 0.5, 0.3, (u0 + u1) / 2, y - 0.4, sv * (hw - 0.15));
  for (let u = u0 + 1.5; u < u1; u += 3.2) bx('dark', 0.35, 0.5, hw * 2 + 0.4, u, y - 0.6, 0);
  // rails with gaps
  for (const sv of [-1, 1]) {
    const gs = (gaps || []).filter(g => g[2] === sv).map(g => [g[0], g[1]]).sort((a, b) => a[0] - b[0]);
    let a = u0 + 0.3;
    for (const [g0, g1] of [...gs, [u1 - 0.3, u1 - 0.3]]) {
      if (g0 - a > 0.5) { const [x0, z0] = P.xz(a, sv * (hw - 0.1)), [x1, z1] = P.xz(g0, sv * (hw - 0.1)); K.rail('wood', 'dark', V3(x0, 0, z0), V3(x1, 0, z1), y, 1.05, 1.8); }
      a = g1;
    }
  }
  { const [x0, z0] = P.xz(u1 - 0.1, -hw), [x1, z1] = P.xz(u1 - 0.1, hw); K.rail('wood', 'dark', V3(x0, 0, z0), V3(x1, 0, z1), y, 1.05, 1.8); }
  if (lamps) {
    let k = 0;
    for (let u = u0 + 7; u < u1 - 3; u += 13, k++) {
      const sv = k % 2 ? 1 : -1; const [x, z] = P.xz(u, sv * (hw - 0.3));
      K.cyl('iron', 0.09, 0.13, 4.2, x, y + 2.1, z, 0, 0, 0, 8); K.cyl('brass', 0.2, 0.2, 0.12, x, y + 0.06, z, 0, 0, 0, 10);
      K.cyl('lamp', 0.22, 0.22, 0.55, x, y + 4.5, z, 0, 0, 0, 10); K.put('brass', new THREE.ConeGeometry(0.34, 0.3, 10), M(x, y + 4.92, z)); K.cyl('brass', 0.27, 0.22, 0.08, x, y + 4.2, z, 0, 0, 0, 10);
      K.addSolid(x - 0.2, x + 0.2, y, y + 4.6, z - 0.2, z + 0.2);
      if (k % 2 === 0) S.lights.push({ p: V3(x, y + 4.4, z), color: new THREE.Color(0xffb068), I: 14, dist: 16, ph: u });
    }
    const [ex, ez] = P.xz(u1 + 0.4, 0); K.cyl('iron', 0.12, 0.16, 6, ex, y + 3, ez, 0, 0, 0, 8); K.put('sigG', new THREE.SphereGeometry(0.35, 12, 8), M(ex, y + 6.2, ez)); K.addSolid(ex - 0.2, ex + 0.2, y, y + 6, ez - 0.2, ez + 0.2);
  }
  return P;
}
/* berth: the ship lies along a pier on side sv, its deck 1.7 m below the pier, bow pointing outward */
function makeBerth(S, dir, uC, hw, sv, K) {
  const P = pierMap(dir); const off = hw + 0.8 + 5.6;
  const o = P.xz(0, 0), U = P.xz(1, 0), Vv = P.xz(0, 1);
  const fwd = V3(U[0] - o[0], 0, U[1] - o[1]), vax = V3(Vv[0] - o[0], 0, Vv[1] - o[1]);
  const toPier = vax.clone().multiplyScalar(-sv);
  const [x, z] = P.xz(uC, sv * off);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(toPier, V3(0, 1, 0), fwd.clone().negate()));
  const pos = V3(x, -1.7, z);
  const gangShip = V3(5.0, 0, 2.0); // on the galleon's starboard main deck
  const gw = gangShip.clone().applyQuaternion(q).add(pos);
  const ug = gw.x * fwd.x + gw.z * fwd.z;
  const [px, pz] = P.xz(ug, sv * (hw - 1.0)); const pier = V3(px, 0, pz);
  if (K) {
    const [tx, tz] = P.xz(ug, sv * (hw - 0.2)); const top = V3(tx, 0.04, tz);
    const bot = V3(5.45, 1.2, 2.0).applyQuaternion(q).add(pos); const d = top.clone().sub(bot); const L = d.length();
    const g = new THREE.BoxGeometry(1.2, 0.08, L); const qq = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), d.normalize());
    K.put('wood', g, new THREE.Matrix4().compose(top.clone().add(bot).multiplyScalar(0.5), qq, V3(1, 1, 1)));
  }
  const approach = pos.clone().addScaledVector(toPier, -70).add(V3(0, 30, 0));
  return { pos, q, gangShip, pier, approach, toPier, fwd };
}
function lampSrc(S, x, y, z, I = 10, dist = 12, color = 0xffb068) { S.lights.push({ p: V3(x, y, z), color: new THREE.Color(color), I, dist, ph: x + z }); }
function hangLamp(K, S, x, y, z, light = true) {
  K.cyl('iron', 0.01, 0.01, 0.6, x, y + 0.5, z, 0, 0, 0, 4); K.cyl('brass', 0.13, 0.17, 0.07, x, y + 0.22, z); K.cyl('lamp', 0.12, 0.12, 0.36, x, y, z, 0, 0, 0, 10); K.cyl('brass', 0.16, 0.13, 0.06, x, y - 0.21, z);
  if (light) lampSrc(S, x, y - 0.1, z, 7, 10);
}
function bench(K, x, z, ry, y = 0) {
  const c = Math.cos(ry), s = Math.sin(ry); const at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  K.put('dark', K.boxG(2.2, 0.08, 0.55), M(x, y + 0.45, z, 0, ry)); const [bx, bz] = at(0, 0.3); K.put('dark', K.boxG(2.2, 0.55, 0.07), M(bx, y + 0.78, bz, 0.12, ry));
  for (const u of [-0.95, 0.95]) { const [lx, lz] = at(u, 0); K.put('iron', K.boxG(0.07, 0.45, 0.5), M(lx, y + 0.22, lz, 0, ry)); }
  const ex = Math.abs(c) * 1.1 + Math.abs(s) * 0.3, ez = Math.abs(s) * 1.1 + Math.abs(c) * 0.3; K.addSolid(x - ex, x + ex, y, y + 0.49, z - ez, z + ez);
}
function crate(K, x, y, z, s = 0.9, ry = 0) { const g = K.boxG(s, s, s); K.put('pale', g, M(x, y + s / 2, z, 0, ry)); K.addSolid(x - s * 0.6, x + s * 0.6, y, y + s, z - s * 0.6, z + s * 0.6); }
function barrel(K, x, y, z, s = 1) { K.lathe('dark', Array.from({ length: 7 }, (_, i) => [0.36 * s + 0.06 * s * Math.sin(Math.PI * i / 6), (i / 6) * s]), 14, M(x, y, z)); K.cyl('iron', 0.4 * s, 0.4 * s, 0.05, x, y + 0.2 * s, z); K.cyl('iron', 0.4 * s, 0.4 * s, 0.05, x, y + 0.8 * s, z); K.addSolid(x - 0.42 * s, x + 0.42 * s, y, y + s, z - 0.42 * s, z + 0.42 * s); }
function stool(K, x, z, y = 0) { K.cyl('red', 0.22, 0.22, 0.08, x, y + 0.74, z, 0, 0, 0, 12); K.cyl('brass', 0.03, 0.05, 0.74, x, y + 0.37, z, 0, 0, 0, 6); K.cyl('brass', 0.2, 0.2, 0.03, x, y + 0.02, z, 0, 0, 0, 12); }
function roundTable(K, x, z, r = 0.6, y = 0) { K.cyl('wood', r, r, 0.06, x, y + 0.76, z, 0, 0, 0, 20); K.cyl('dark', 0.05, 0.06, 0.74, x, y + 0.38, z, 0, 0, 0, 8); K.cyl('dark', 0.3, 0.34, 0.04, x, y + 0.02, z, 0, 0, 0, 14); K.addSolid(x - r * 0.75, x + r * 0.75, y, y + 0.79, z - r * 0.75, z + r * 0.75); }
function chair(K, x, z, ry, y = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  K.put('dark', K.boxG(0.46, 0.05, 0.46), M(x, y + 0.46, z, 0, ry)); K.put('red', K.boxG(0.4, 0.05, 0.4), M(x, y + 0.5, z, 0, ry));
  K.put('dark', K.boxG(0.46, 0.55, 0.05), M(x + s * 0.21, y + 0.74, z + c * 0.21, 0, ry));
  for (const [u, v] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) K.cyl('dark', 0.025, 0.025, 0.46, x + u * c + v * s, y + 0.23, z - u * s + v * c, 0, 0, 0, 5);
}
function arcWall(K, key, cx, cz, r, y0, y1, a0, a1, th = 0.3, step = 0.9) {
  const n = Math.max(1, Math.ceil((a1 - a0) * r / step));
  for (let i = 0; i < n; i++) {
    const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n, tm = (t0 + t1) / 2; const L = 2 * r * Math.sin((t1 - t0) / 2) + 0.02;
    const x = cx + Math.cos(tm) * r, z = cz + Math.sin(tm) * r;
    if (key) K.put(key, K.boxG(th, y1 - y0, L, 2), M(x, (y0 + y1) / 2, z, 0, -tm));
    const e = Math.max(Math.abs(Math.sin(tm)) * L / 2, th / 2), f = Math.max(Math.abs(Math.cos(tm)) * L / 2, th / 2);
    K.addSolid(x - e * 0.8, x + e * 0.8, y0, y1, z - f * 0.8, z + f * 0.8);
  }
}

/* ---------- departure board ---------- */
function makeBoard() {
  const tex = ctex(1024, 560, () => { });
  const c = tex.userData.canvas, g = c.getContext('2d');
  function draw(rows, clock) {
    g.fillStyle = '#0d0b08'; g.fillRect(0, 0, 1024, 560); g.strokeStyle = '#b8873e'; g.lineWidth = 8; g.strokeRect(4, 4, 1016, 552);
    g.fillStyle = '#ffcf6a'; g.font = 'bold 44px "PT Mono", "Courier New", monospace'; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillText('ОТПРАВЛЕНИЯ', 30, 46); g.textAlign = 'right'; g.fillText(clock, 994, 46); g.textAlign = 'left';
    g.fillStyle = '#8a6a3a'; g.font = 'bold 26px "PT Mono", "Courier New", monospace'; const cols = [30, 168, 400, 610, 770];
    ['РЕЙС', 'СУДНО', 'КУДА', 'ВРЕМЯ', 'СТАТУС'].forEach((t, i) => g.fillText(t, cols[i], 100));
    g.fillRect(24, 118, 976, 3);
    rows.slice(0, 7).forEach((r, k) => {
      const y = 152 + k * 56; g.fillStyle = k % 2 ? '#15120d' : '#1b1710'; g.fillRect(24, y - 25, 976, 50);
      g.font = 'bold 29px "PT Mono", "Courier New", monospace';
      g.fillStyle = '#ffd890'; g.fillText(r.flight, cols[0], y); g.fillText(r.ship, cols[1], y); g.fillText(r.dest, cols[2], y); g.fillText(r.time, cols[3], y);
      g.fillStyle = r.col || '#9fe8a0'; g.fillText(r.status, cols[4], y);
    });
    tex.needsUpdate = true;
  }
  return { tex, draw };
}

/* ---------- NPC sloop (about 20 m) ---------- */
export function buildSloop(env) {
  const parts = [];
  const add = (g, c, m) => { if (m) g.applyMatrix4(m); g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), col = new THREE.Color(c); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); };
  const prof = [[0, -10], [0.8, -9.2], [1.8, -7], [2.5, -3.5], [2.7, 0], [2.6, 4], [2.2, 7.5], [1.6, 9.5], [0, 9.8]].map(([r, z]) => new THREE.Vector2(r, z));
  const hull = new THREE.LatheGeometry(prof, 20); hull.rotateX(Math.PI / 2); hull.scale(1, 0.8, 1); add(hull, 0x8a4a2a);
  add(new THREE.BoxGeometry(3.8, 0.2, 15), 0x6a4630, M(0, 0.9, 0.8));
  for (const z of [-6, -1, 4, 8]) add(new THREE.TorusGeometry(z < -5 ? 1.9 : z > 7 ? 1.7 : 2.65, 0.1, 6, 24), 0xd8a54e, M(0, 0, z, 0, 0, 0, 1, 0.8, 1));
  add(new THREE.CylinderGeometry(0.14, 0.24, 16, 8), 0x4a2c1c, M(0, 8.5, -1)); add(new THREE.CylinderGeometry(0.1, 0.1, 9, 6), 0x4a2c1c, M(0, 10, -1.3, 0, 0, Math.PI / 2));
  add(new THREE.BoxGeometry(2.2, 1.4, 3), 0x5a3a24, M(0, 1.7, 6.5)); add(new THREE.CylinderGeometry(0.5, 0.7, 1.6, 12), 0x3a3a40, M(0, 0, 10.2, Math.PI / 2));
  const body = mergeGeometries(parts, false); body.computeVertexNormals();
  const sail = new THREE.BufferGeometry(); const sp = [];
  const quad = (a, b, c, d) => sp.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([-4.3, 4, -1.6], [4.3, 4, -1.6], [4, 9.8, -1.7], [-4, 9.8, -1.7]); quad([-3.5, 10.4, -1.7], [3.5, 10.4, -1.7], [2.5, 15, -1.6], [-2.5, 15, -1.6]);
  sail.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sail.computeVertexNormals();
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15, envMap: env, envMapIntensity: 0.6 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xffb04a, emissive: 0xff8a2a, emissiveIntensity: 1.1, side: DS, transparent: true, opacity: 0.8, depthWrite: false });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x6fb4ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
  const flame = new THREE.ConeGeometry(0.55, 5, 12, 1, true); flame.rotateX(Math.PI / 2); flame.translate(0, 0, 13.4);
  return () => { const g = new THREE.Group(); g.add(new THREE.Mesh(body, bodyMat)); const s = new THREE.Mesh(sail, sailMat); s.renderOrder = 2; g.add(s); const f = new THREE.Mesh(flame, flameMat); f.renderOrder = 3; g.add(f); g.userData.flame = f; return g; };
}

function station(kind, name, env) {
  const uni = { uPC: { value: V3(0, 1e9, 0) }, uSunW: { value: V3(0, 1, 0) }, uRp: { value: 1 } };
  const S = { kind, name, group: new THREE.Group(), uni, lights: [], inter: [], colliders: [], anims: [], npcBerths: [] };
  S.mats = mats(env, uni); S.crowd = new Crowd(S.group, S.mats.people);
  return S;
}
function finalize(S, K, spawn) {
  K.finish(S.group, S.mats, NOSH); S.crowd.build();
  S.place = { solids: K.solids, floors: K.floors, minY: -25, zone: S.zone };
  S.spawn = spawn;
  S.anim = (t) => { S.crowd.update(t); for (const f of S.anims) f(t); };
  S.group.traverse(o => { if (o.isMesh) o.frustumCulled = true; });
  return S;
}

/* ================= PORT «Перекрёсток» with the passenger terminal ================= */
export function buildPort(env) {
  const S = station('port', 'Порт «Перекрёсток»', env); const K = makeKit(); const m = S.mats;
  const RP = 34, RT = 16, HW = 3.5;
  rockMass(K, 33, 36, 33, -12, -1.1, 21);
  K.floorDisc(0, 0, RP, 0, 'deck', 1.2, 64);
  K.put('brass', new THREE.TorusGeometry(RP, 0.16, 8, 96), M(0, -0.1, 0, Math.PI / 2));
  // plaza rail with openings toward the four piers
  const open = 0.115;
  for (let k = 0; k < 4; k++) {
    const a0 = k * Math.PI / 2 + open, a1 = (k + 1) * Math.PI / 2 - open, n = 14;
    for (let i = 0; i < n; i++) { const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n; K.rail('wood', 'dark', V3(Math.cos(t0) * (RP - 0.4), 0, Math.sin(t0) * (RP - 0.4)), V3(Math.cos(t1) * (RP - 0.4), 0, Math.sin(t1) * (RP - 0.4)), 0, 1.05, 1.8); }
  }
  // terminal: wainscot, glass panes, top band, four doors
  const doorHalf = 0.16;
  for (let k = 0; k < 4; k++) {
    const a0 = k * Math.PI / 2 + doorHalf, a1 = (k + 1) * Math.PI / 2 - doorHalf;
    arcWall(K, 'dark', 0, 0, RT, 0, 1.1, a0, a1, 0.35, 1.1);
    arcWall(K, 'glass', 0, 0, RT, 1.1, 6.2, a0, a1, 0.06, 2.2);
    const n = Math.round((a1 - a0) * RT / 2.2); for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; K.cyl('brass', 0.07, 0.07, 5.1, Math.cos(t) * RT, 3.65, Math.sin(t) * RT, 0, 0, 0, 6); }
    // lintel over the door
    const ad0 = k * Math.PI / 2 - doorHalf, ad1 = k * Math.PI / 2 + doorHalf; arcWall(K, 'dark', 0, 0, RT, 3.8, 6.2, ad0, ad1, 0.35, 1.1);
    for (const t of [ad0, ad1]) K.cyl('brass', 0.14, 0.14, 3.8, Math.cos(t) * RT, 1.9, Math.sin(t) * RT, 0, 0, 0, 8);
  }
  K.put('dark', new THREE.CylinderGeometry(RT + 0.25, RT + 0.25, 0.8, 64, 1, true), M(0, 6.6, 0)); K.put('brass', new THREE.TorusGeometry(RT + 0.3, 0.12, 6, 96), M(0, 7.0, 0, Math.PI / 2));
  // glass dome with brass ribs
  { const dg = new THREE.SphereGeometry(RT + 0.2, 48, 14, 0, Math.PI * 2, 0, Math.PI / 2); dg.scale(1, 0.55, 1); K.put('glass', dg, M(0, 7, 0));
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const pts = []; for (let j = 0; j <= 12; j++) { const t = j / 12 * Math.PI / 2; pts.push(V3(Math.cos(a) * Math.cos(t) * (RT + 0.25), 7 + Math.sin(t) * (RT + 0.25) * 0.55, Math.sin(a) * Math.cos(t) * (RT + 0.25))); } K.tube('brass', pts, 0.09, 16, 5); }
    K.put('brass', new THREE.TorusGeometry(RT * 0.6, 0.1, 6, 64), M(0, 7 + (RT + 0.2) * 0.55 * Math.sin(Math.acos(0.6)), 0, Math.PI / 2)); }
  // central column, board and spire
  K.cyl('dark', 1.4, 1.6, 16.2, 0, 8.1, 0, 0, 0, 0, 20); K.addSolid(-1.6, 1.6, 0, 16, -1.6, 1.6);
  for (const y of [0.3, 3.3, 7.0, 10]) K.put('brass', new THREE.TorusGeometry(1.55, 0.1, 6, 32), M(0, y, 0, Math.PI / 2));
  // ring bench around the column
  K.put('dark', new THREE.CylinderGeometry(2.6, 2.6, 0.45, 32), M(0, 0.225, 0)); K.put('red', new THREE.CylinderGeometry(2.55, 2.55, 0.06, 32), M(0, 0.48, 0)); K.addSolid(-2.4, 2.4, 0, 0.47, -2.4, 2.4);
  S.board = makeBoard();
  m.board = new THREE.MeshStandardMaterial({ map: S.board.tex, emissive: 0xffffff, emissiveMap: S.board.tex, emissiveIntensity: 0.9, roughness: 0.6 });
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2; const g = new THREE.PlaneGeometry(5.0, 2.73); K.put('board', g, M(Math.sin(a) * 2.62, 5.0, Math.cos(a) * 2.62, 0, a));
    K.put('brass', K.boxG(5.3, 0.14, 0.2), M(Math.sin(a) * 2.6, 6.43, Math.cos(a) * 2.6, 0, a)); K.put('brass', K.boxG(5.3, 0.14, 0.2), M(Math.sin(a) * 2.6, 3.57, Math.cos(a) * 2.6, 0, a));
  }
  K.put('dark', K.boxG(5.2, 3.1, 5.2), M(0, 5.0, 0));
  // spire with a lighthouse
  K.cyl('dark', 0.9, 1.4, 24, 0, 28, 0, 0, 0, 0, 16); for (let y = 18; y < 40; y += 4) K.put('brass', new THREE.TorusGeometry(1.25 - (y - 16) * 0.018, 0.08, 6, 24), M(0, y, 0, Math.PI / 2));
  K.cyl('brass', 2.6, 2.6, 0.3, 0, 40, 0, 0, 0, 0, 20); K.cyl('glass', 2.1, 2.1, 3.2, 0, 41.7, 0, 0, 0, 0, 20, { open: true }); K.put('lamp', new THREE.SphereGeometry(1.1, 18, 12), M(0, 41.7, 0)); K.put('brass', new THREE.ConeGeometry(2.6, 2.4, 20), M(0, 44.5, 0)); K.put('sigR', new THREE.SphereGeometry(0.3, 10, 8), M(0, 46, 0));
  lampSrc(S, 0, 41.7, 0, 60, 60, 0xffc070);
  { const beamMat = new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: DS,
      vertexShader: 'varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT = uv.y; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.5); float a = pow(vT, 3.0)*0.55*f; gl_FragColor = vec4(vec3(1.0,0.82,0.55)*a, 1.0); }' });
    const bg = new THREE.ConeGeometry(5, 150, 24, 1, true); bg.translate(0, -75, 0); bg.rotateZ(Math.PI / 2);
    const beam = new THREE.Group(); beam.position.set(0, 41.7, 0); const b1 = new THREE.Mesh(bg, beamMat), b2 = new THREE.Mesh(bg, beamMat); b2.rotation.y = Math.PI; beam.add(b1, b2); b1.renderOrder = b2.renderOrder = 4; S.group.add(beam);
    S.anims.push((t) => { beam.rotation.y = t * 0.6; }); }
  // booths between the doors
  const booths = [['КАССА', 'crew'], ['СПРАВКИ', 'robot'], ['БАГАЖ', 'cat'], ['ПОЧТА', 'alien']];
  booths.forEach(([label, who], i) => {
    const a = Math.PI / 4 + i * Math.PI / 2, r = 13.2; const x = Math.cos(a) * r, z = Math.sin(a) * r, ry = Math.PI / 2 - a; // facing the centre
    const c = Math.cos(ry), s = Math.sin(ry); const at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
    K.put('dark', K.boxG(3.4, 1.1, 0.25), M(...(() => { const [px, pz] = at(0, -0.9); return [px, 0.55, pz]; })(), 0, ry));
    K.put('wood', K.boxG(3.6, 0.08, 0.6), M(...(() => { const [px, pz] = at(0, -0.9); return [px, 1.14, pz]; })(), 0, ry));
    for (const u of [-1.75, 1.75]) { const [px, pz] = at(u, 0.3); K.put('dark', K.boxG(0.2, 2.9, 2.6), M(px, 1.45, pz, 0, ry)); }
    { const [px, pz] = at(0, 0.3); K.put('dark', K.boxG(3.7, 0.25, 2.8), M(px, 2.95, pz, 0, ry)); }
    { const [px, pz] = at(0, -0.95); const tg = signTex(label); const sm = new THREE.MeshStandardMaterial({ map: tg, emissive: 0xffffff, emissiveMap: tg, emissiveIntensity: 0.5 }); m['sign' + i] = sm; K.put('sign' + i, new THREE.PlaneGeometry(3.4, 0.64), M(px, 2.95, pz, 0, ry + Math.PI)); }
    { const [px, pz] = at(0, -0.6); hangLamp(K, S, px, 2.45, pz, i % 2 === 0); }
    { const [px, pz] = at(0, -0.9); const e = 1.9; K.addSolid(px - e, px + e, 0, 1.2, pz - e, pz + e); }
    { const [px, pz] = at(0, 0.25); S.crowd.add(who, px, 0, pz, ry + Math.PI, { sway: 0.6 }); }
    const [ix, iz] = at(0, -2.1); S.inter.push({ id: 'booth' + i, p: V3(ix, 0, iz), r: 2.2, label: label === 'КАССА' ? 'Поговорить с кассиром' : label === 'СПРАВКИ' ? 'Спросить в справочной' : label === 'БАГАЖ' ? 'Окно багажа' : 'Почтовое окно' });
  });
  // benches and waiting passengers
  const R = rng(77); const kinds = ['crew', 'alien', 'cat', 'robot'];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8, r = 8.2; const x = Math.cos(a) * r, z = Math.sin(a) * r, ry = -a + Math.PI / 2;
    bench(K, x, z, ry);
    if (R() < 0.75) { const u = (R() - 0.5) * 1.2; S.crowd.add(kinds[i % 4], x + Math.cos(ry) * u - Math.sin(ry) * 0.05, 0, z - Math.sin(ry) * u - Math.cos(ry) * 0.05, ry, { sit: true, sway: 0.5, tint: new THREE.Color().setHSL(R(), 0.3, 0.75) }); }
    if (R() < 0.6) crate(K, x * 1.12, 0, z * 1.12, 0.55, R());
  }
  // strollers and pier workers
  S.crowd.add('crew', 0, 0, 0, 0, { walk: { a: [-11, 4], b: [11, 5], s: 0.12 } });
  S.crowd.add('alien', 0, 0, 0, 0, { walk: { a: [5, -11], b: [4, 11], s: 0.1 } });
  S.crowd.add('cat', 0, 0, 0, 0, { walk: { a: [-40, 0.5], b: [-84, 0.5], s: 0.07 } });
  // potted glowing plants
  for (let i = 0; i < 8; i++) { const a = Math.floor(i / 2) * Math.PI / 2 + (i % 2 ? 0.27 : -0.27), r = 14.6; const x = Math.cos(a) * r, z = Math.sin(a) * r; K.cyl('copper', 0.42, 0.32, 0.6, x, 0.3, z, 0, 0, 0, 12); K.addSolid(x - 0.45, x + 0.45, 0, 0.6, z - 0.45, z + 0.45); for (let k = 0; k < 5; k++) { const b = k * 1.25; K.put('bulb', new THREE.SphereGeometry(0.09, 8, 6), M(x + Math.cos(b) * 0.2, 1.1 + k * 0.12, z + Math.sin(b) * 0.2)); K.rod('green', 0.025, V3(x, 0.5, z), V3(x + Math.cos(b) * 0.2, 1.05 + k * 0.12, z + Math.sin(b) * 0.2), 4); } }
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; lampSrc(S, Math.cos(a) * 7, 5.5, Math.sin(a) * 7, 10, 14); }
  // sign over the east door
  { const tg = signTex('ПОРТ «ПЕРЕКРЁСТОК»', 'вокзал · причалы · заправка'); m.signP = new THREE.MeshStandardMaterial({ map: tg, emissive: 0xffffff, emissiveMap: tg, emissiveIntensity: 0.6 }); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; K.put('signP', new THREE.PlaneGeometry(6, 1.12), M(Math.cos(a) * (RT + 0.45), 6.6, Math.sin(a) * (RT + 0.45), 0, Math.PI / 2 - a)); } }
  // plaza lamps and cargo
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8, r = 24; const x = Math.cos(a) * r, z = Math.sin(a) * r; K.cyl('iron', 0.1, 0.14, 4, x, 2, z, 0, 0, 0, 8); K.cyl('lamp', 0.24, 0.24, 0.6, x, 4.3, z, 0, 0, 0, 10); K.put('brass', new THREE.ConeGeometry(0.36, 0.32, 10), M(x, 4.75, z)); K.addSolid(x - 0.2, x + 0.2, 0, 4.4, z - 0.2, z + 0.2); if (i % 2) lampSrc(S, x, 4.2, z, 10, 14); }
  for (const [x, z] of [[22, 12], [-24, 9], [-12, -24], [13, 25]]) { crate(K, x, 0, z, 1.1, 0.3); crate(K, x + 1.2, 0, z + 0.2, 0.9, -0.2); crate(K, x + 0.5, 1.1, z + 0.1, 0.8, 0.5); barrel(K, x - 1.1, 0, z + 1.0); }
  // four piers
  const pierLen = 58;
  buildPier(K, S, 'x+', RP - 1.5, RP + pierLen, HW, [[58, 66, -1]]);
  buildPier(K, S, 'x-', RP - 1.5, RP + pierLen, HW, [[52, 60, 1], [52, 60, -1]]);
  buildPier(K, S, 'z+', RP - 1.5, RP + pierLen, HW, [[52, 60, 1]]);
  buildPier(K, S, 'z-', RP - 1.5, RP + pierLen, HW, [[52, 60, -1]]);
  S.berth = makeBerth(S, 'x+', 64, HW, -1, K);
  S.npcBerths = [makeBerth(S, 'x-', 60, HW, 1, null), makeBerth(S, 'x-', 60, HW, -1, null), makeBerth(S, 'z+', 60, HW, 1, null), makeBerth(S, 'z-', 60, HW, -1, null)];
  for (const b of S.npcBerths) { b.pos.y = -0.6; }
  S.inter.push({ id: 'board', p: V3(0, 0, 0), r: 4.4, label: 'Посмотреть табло' });
  S.inter.push({ id: 'toShip', p: S.berth.pier, r: 2.6, label: 'Подняться на борт «Астролябии»' });
  // colliders for flight
  S.colliders.push({ c: V3(0, -14, 0), r: 36 }); for (let y = 22; y <= 46; y += 4) S.colliders.push({ c: V3(0, y, 0), r: 4 });
  for (const d of ['x+', 'x-', 'z+', 'z-']) { const P = pierMap(d); for (let u = 40; u <= 92; u += 7) { const [x, z] = P.xz(u, 0); S.colliders.push({ c: V3(x, -0.5, z), r: 4.5 }); } }
  S.zone = (x, y, z) => { const r = Math.hypot(x, z); return r < RT ? 'Вокзал' : r < RP ? 'Площадь порта' : 'Причал'; };
  S.radius = 100; S.mapMark = '#ffcf6a';
  return finalize(S, K, [S.berth.pier.x, 0, S.berth.pier.z, 0]);
}

/* ================= FUEL DEPOT «Солнечный колодец» ================= */
export function buildDepot(env, title = 'Заправка «Солнечный колодец»') {
  const S = station('depot', title, env); const K = makeKit(); const m = S.mats; const RP = 16, HW = 3;
  K.floorDisc(0, 0, RP, 0, 'plate', 0.8, 48);
  K.put('brass', new THREE.TorusGeometry(RP, 0.14, 8, 80), M(0, -0.05, 0, Math.PI / 2));
  for (let i = 0; i < 24; i++) { const a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a0 + 0.13), Math.cos(a0 + 0.13))) < 0.2) continue; K.rail('brass', 'iron', V3(Math.cos(a0) * (RP - 0.3), 0, Math.sin(a0) * (RP - 0.3)), V3(Math.cos(a1) * (RP - 0.3), 0, Math.sin(a1) * (RP - 0.3)), 0, 1.05, 1.6); }
  // big glass tank of sunfuel on four legs
  const TY = 16;
  K.put('glass', new THREE.SphereGeometry(11, 40, 24), M(0, TY, 0));
  const fuelSph = new THREE.Mesh(new THREE.SphereGeometry(10.3, 40, 24), m.fuel); fuelSph.position.y = TY; S.group.add(fuelSph);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI; K.put('brass', new THREE.TorusGeometry(11.1, 0.12, 6, 64), M(0, TY, 0, 0, a, 0)); }
  K.put('brass', new THREE.TorusGeometry(11.2, 0.22, 8, 64), M(0, TY, 0, Math.PI / 2));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const fx = Math.cos(a), fz = Math.sin(a); K.rod('iron', 0.35, V3(fx * 9, 0, fz * 9), V3(fx * 8, TY - 6, fz * 8), 10, 0.25); K.addSolid(fx * 9 - 0.5, fx * 9 + 0.5, 0, 6, fz * 9 - 0.5, fz * 9 + 0.5); }
  K.cyl('copper', 1.2, 1.6, TY - 10, 0, (TY - 10) / 2, 0, 0, 0, 0, 16); K.addSolid(-1.6, 1.6, 0, TY - 10, -1.6, 1.6);
  for (let y = 1; y < TY - 10; y += 1.5) K.put('brass', new THREE.TorusGeometry(1.45 - y * 0.04, 0.07, 6, 24), M(0, y, 0, Math.PI / 2));
  lampSrc(S, 0, TY - 9.5, 0, 26, 30, 0xffa040);
  S.anims.push((t) => { m.fuel.emissiveIntensity = 0.8 + 0.22 * Math.sin(t * 1.3) + 0.08 * Math.sin(t * 3.7); fuelSph.rotation.y = t * 0.05; });
  // satellite tanks on arms
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + Math.PI; const x = Math.cos(a) * 28, z = Math.sin(a) * 28;
    K.put('glass', new THREE.SphereGeometry(4.2, 24, 16), M(x, 6, z)); K.put('fuel', new THREE.SphereGeometry(3.8, 24, 16), M(x, 6, z)); K.put('brass', new THREE.TorusGeometry(4.3, 0.12, 6, 40), M(x, 6, z, Math.PI / 2));
    K.rod('iron', 0.4, V3(Math.cos(a) * 14, 1, Math.sin(a) * 14), V3(x * 0.88, 5, z * 0.88), 8); K.rod('copper', 0.18, V3(Math.cos(a) * 12, 3, Math.sin(a) * 12), V3(x * 0.85, 7.5, z * 0.85), 6);
  }
  // solar collector sails
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + Math.PI / 3; const d = V3(Math.cos(a), 0, Math.sin(a));
    const base = d.clone().multiplyScalar(13); K.rod('dark', 0.25, base.clone().setY(-2), d.clone().multiplyScalar(30).setY(34), 8, 0.12);
    const A = d.clone().multiplyScalar(17).setY(8), B = d.clone().multiplyScalar(29).setY(32), C = d.clone().multiplyScalar(40).setY(10).add(V3(-d.z, 0, d.x).multiplyScalar(9));
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([...A.toArray(), ...B.toArray(), ...C.toArray()], 3)); sg.computeVertexNormals(); K.put('cloth', sg);
    K.rod('brass', 0.08, A, C, 5); K.rod('brass', 0.08, B, C, 5);
  }
  // kiosk «касса»
  { const x0 = -12, x1 = -4, z0 = 2, z1 = 9, H = 3.2;
    K.floorRect(x0, x1, z0, z1, 0.02, 'deck', 0.04);
    K.box('wood', x1 - x0, H, 0.25, (x0 + x1) / 2, H / 2, z1, 0, { solid: true }); K.box('wood', 0.25, H, z1 - z0, x0, H / 2, (z0 + z1) / 2, 0, { solid: true });
    K.box('wood', x1 - x0, 1.0, 0.25, (x0 + x1) / 2, 0.5, z0, 0, { solid: true }); K.box('glass', x1 - x0, H - 1.0, 0.05, (x0 + x1) / 2, 1.0 + (H - 1) / 2, z0);
    K.box('wood', 0.25, H, 2.2, x1, H / 2, z0 + 1.1, 0, { solid: true }); K.box('wood', 0.25, H, 2.4, x1, H / 2, z1 - 1.2, 0, { solid: true }); K.box('wood', 0.25, 0.8, 2.6, x1, H - 0.4, (z0 + z1) / 2);
    const rf = new THREE.ConeGeometry(Math.hypot(x1 - x0, z1 - z0) * 0.56, 2.2, 4); K.put('copper', rf, M((x0 + x1) / 2, H + 1.1, (z0 + z1) / 2, 0, Math.PI / 4, 0, 1, 1, (z1 - z0) / (x1 - x0)));
    K.box('dark', 4.5, 1.05, 0.6, -9, 0.52, 6.6, 0, { solid: true }); K.box('brass', 4.6, 0.06, 0.66, -9, 1.06, 6.6);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const c = new THREE.Color().setHSL((i * 0.23 + j * 0.11) % 1, 0.6, 0.5); const g = new THREE.CylinderGeometry(0.1, 0.1, 0.28, 8); colorize(g, () => [c.r, c.g, c.b]); K.put('glow', colorize(g, () => [c.r * 1.6, c.g * 1.6, c.b * 1.6]), M(-11 + i * 0.5, 1.3 + j * 0.45, 8.6)); }
    K.box('dark', 2.4, 0.05, 0.4, -10.2, 1.1, 8.6); K.box('dark', 2.4, 0.05, 0.4, -10.2, 1.55, 8.6); K.box('dark', 2.4, 0.05, 0.4, -10.2, 2.0, 8.6);
    S.crowd.add('cat', -9, 0, 7.6, 0, { sway: 0.7 });
    hangLamp(K, S, -8, 2.7, 5.2);
    const tg = signTex('ЗАРЯД · ЧАЙ · КАРТЫ'); m.signK = new THREE.MeshStandardMaterial({ map: tg, emissive: 0xffffff, emissiveMap: tg, emissiveIntensity: 0.55 }); K.put('signK', new THREE.PlaneGeometry(5, 0.94), M(-8, H - 0.4, z0 - 0.16, 0, Math.PI));
    S.inter.push({ id: 'kiosk', p: V3(-9, 0, 5.3), r: 1.8, label: 'Поговорить с заправщиком' }); }
  // pier with pumps
  buildPier(K, S, 'x+', RP - 1.2, RP + 52, HW, [[49, 57, -1]]);
  S.berth = makeBerth(S, 'x+', 55, HW, -1, K);
  const pumps = [];
  for (const u of [44, 64]) {
    const x = u, z = -1.9; K.box('copper', 1.0, 1.8, 0.9, x, 0.9, z, 0, { solid: true }); K.box('brass', 1.1, 0.1, 1.0, x, 1.85, z); K.cyl('lamp', 0.18, 0.18, 0.3, x, 2.1, z);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(x, 1.2, z - 0.4), V3(x, 0.6, -3.3), V3(x + (55 - x) * 0.25, -1.2, -4.4), V3(x + (55 - x) * 0.3, -2.4, -4.9)]), 24, 0.12, 6), m.fuel);
    hose.visible = false; S.group.add(hose); pumps.push(hose);
  }
  S.pumps = pumps;
  S.inter.push({ id: 'pump', p: V3(44, 0, -1.2), r: 2.0, label: 'Заправить корабль' }, { id: 'pump', p: V3(64, 0, -1.2), r: 2.0, label: 'Заправить корабль' });
  S.inter.push({ id: 'toShip', p: S.berth.pier, r: 2.6, label: 'Подняться на борт «Астролябии»' });
  S.crowd.add('robot', 0, 0, 0, 0, { walk: { a: [20, -1], b: [66, -1], s: 0.08 } });
  { const tg = signTex('СОЛНЕЧНЫЙ КОЛОДЕЦ', 'заправка солнечным зарядом'); m.signD = new THREE.MeshStandardMaterial({ map: tg, emissive: 0xffffff, emissiveMap: tg, emissiveIntensity: 0.6, side: DS }); K.put('signD', new THREE.PlaneGeometry(9, 1.7), M(RP - 1.5, 5.2, 0, 0, Math.PI / 2)); for (const zz of [-4.4, 4.4]) { K.cyl('iron', 0.1, 0.1, 5, RP - 1.5, 2.5, zz, 0, 0, 0, 6); K.addSolid(RP - 1.7, RP - 1.3, 0, 5, zz - 0.2, zz + 0.2); } }
  S.colliders.push({ c: V3(0, TY, 0), r: 12 }, { c: V3(0, 3, 0), r: 16 });
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + Math.PI; S.colliders.push({ c: V3(Math.cos(a) * 28, 6, Math.sin(a) * 28), r: 5 }); }
  for (let u = 20; u <= 68; u += 6) S.colliders.push({ c: V3(u, -0.5, 0), r: 3.8 });
  S.zone = (x, y, z) => x > -12 && x < -4 && z > 2 && z < 9 ? 'Касса заправки' : Math.hypot(x, z) < RP ? 'Площадка заправки' : 'Причал';
  S.radius = 60; S.mapMark = '#ffa84a';
  return finalize(S, K, [S.berth.pier.x, 0, S.berth.pier.z, 0]);
}

/* ================= TAVERN «Последний Свет» on a drifting rock ================= */
export function buildTavern(env) {
  const S = station('tavern', 'Таверна «Последний Свет»', env); const K = makeKit(); const m = S.mats; const HW = 3;
  rockMass(K, 31, 22, 31, -12, -0.3, 5);
  K.floorDisc(0, 0, 25, 0, 'stone', 0.6, 56);
  for (let i = 0; i < 36; i++) { const a0 = i / 36 * Math.PI * 2, a1 = (i + 1) / 36 * Math.PI * 2; if (Math.cos((a0 + a1) / 2) > 0.985) continue; K.rail('wood', 'dark', V3(Math.cos(a0) * 24.6, 0, Math.sin(a0) * 24.6), V3(Math.cos(a1) * 24.6, 0, Math.sin(a1) * 24.6), 0, 1.05, 1.8); }
  // building: x -11..11, z -7..7; the BH-facing wall is z = -7 with round windows
  const X0 = -11, X1 = 11, Z0 = -7, Z1 = 7, H = 5;
  K.floorRect(X0, X1, Z0, Z1, 0.05, 'deck', 0.06);
  const wall = (x0, z0, x1, z1, y0, y1, key = 'stone') => { const w = Math.abs(x1 - x0) || 0.45, d = Math.abs(z1 - z0) || 0.45; K.box(key, w, y1 - y0, d, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, { solid: true }); };
  // north wall (z = 7)
  wall(X0, Z1, X1, Z1, 0, 2.2); wall(X0, Z1, X1, Z1, 2.2, H, 'darkDS');
  // west wall (x = -11)
  wall(X0, Z0, X0, Z1, 0, 2.2); wall(X0, Z0, X0, Z1, 2.2, H, 'darkDS');
  // east wall (x = 11) with door z -1.1..1.1
  wall(X1, Z0, X1, -1.1, 0, H); wall(X1, 1.1, X1, Z1, 0, H); K.box('darkDS', 0.45, H - 2.5, 2.2, X1, 2.5 + (H - 2.5) / 2, 0);
  // south wall (z = -7): round windows facing the black hole, terrace door at x 6..7.8
  { const pts = [[X0, 0], [X1, 0], [X1, H], [X0, H]].map(([x, y]) => new THREE.Vector2(x, y)); const sh = new THREE.Shape(pts);
    const wins = [-8, -4, 0, 3.6]; for (const xc of wins) { const p = new THREE.Path(); p.absarc(xc, 2.6, 1.35, 0, Math.PI * 2, true); sh.holes.push(p); }
    const dp = new THREE.Path(); dp.moveTo(6.0, 0); dp.lineTo(6.0, 2.4); dp.lineTo(7.8, 2.4); dp.lineTo(7.8, 0); dp.closePath(); sh.holes.push(dp);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.45, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, Z0 - 0.225); K.put('stone', g);
    for (const xc of wins) { K.put('glass', new THREE.CircleGeometry(1.35, 32), M(xc, 2.6, Z0)); K.put('brass', new THREE.TorusGeometry(1.38, 0.09, 8, 40), M(xc, 2.6, Z0 - 0.25)); K.put('brass', new THREE.TorusGeometry(1.38, 0.09, 8, 40), M(xc, 2.6, Z0 + 0.25)); K.box('brass', 2.7, 0.06, 0.06, xc, 2.6, Z0); K.box('brass', 0.06, 2.7, 0.06, xc, 2.6, Z0); }
    K.addSolid(X0, 6.0, 0, H, Z0 - 0.25, Z0 + 0.25); K.addSolid(7.8, X1, 0, H, Z0 - 0.25, Z0 + 0.25); K.box('dark', 1.9, 0.2, 0.5, 6.9, 2.5, Z0); }
  // timber frame, ceiling and roof
  for (let x = X0 + 2; x < X1; x += 3) { K.box('dark', 0.25, 0.3, Z1 - Z0, x, H - 0.15, 0); }
  K.box('pale', X1 - X0 + 0.6, 0.12, Z1 - Z0 + 0.6, 0, H + 0.06, 0);
  { const rg = new THREE.BufferGeometry(); const a = [X0 - 1, H, Z0 - 1.2], b = [X1 + 1, H, Z0 - 1.2], c = [X1 + 1, H + 3.6, 0], d = [X0 - 1, H + 3.6, 0], e = [X1 + 1, H, Z1 + 1.2], f = [X0 - 1, H, Z1 + 1.2];
    rg.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d, ...f, ...d, ...c, ...f, ...c, ...e, ...a, ...d, ...f, ...b, ...e, ...c], 3)); rg.computeVertexNormals(); K.put('redDS', rg);
    K.box('stone', 1.2, 3.5, 1.2, -7, H + 2.6, 3); K.cyl('iron', 0.45, 0.45, 0.4, -7, H + 4.5, 3, 0, 0, 0, 10); }
  // bar counter along the north wall with shelves of glowing bottles
  K.box('dark', 12, 1.1, 0.7, -2, 0.55, 4.4, 0, { solid: true }); K.box('wood', 12.2, 0.08, 0.85, -2, 1.12, 4.4); K.box('brass', 12, 0.05, 0.05, -2, 0.18, 3.98);
  for (let k = 0; k < 3; k++) K.box('dark', 11, 0.06, 0.4, -2, 1.5 + k * 0.7, 6.55);
  { const R = rng(31); for (let k = 0; k < 3; k++) for (let i = 0; i < 26; i++) { const c = new THREE.Color().setHSL(R(), 0.8, 0.55); const h = 0.25 + R() * 0.15; const g = colorize(new THREE.CylinderGeometry(0.06, 0.07, h, 7), () => [c.r * 2, c.g * 2, c.b * 2]); K.put('glow', g, M(-7.3 + i * 0.41 + R() * 0.1, 1.53 + k * 0.7 + h / 2, 6.55 + (R() - 0.5) * 0.2)); } }
  for (let i = 0; i < 7; i++) stool(K, -7 + i * 1.65, 3.4);
  S.crowd.add('robot', 0, 0, 0, 0, { walk: { a: [-6.5, 5.5], b: [2.5, 5.5], s: 0.22 }, sway: 0.4 });
  // tables
  const R = rng(41);
  for (const [x, z] of [[-6.5, -2.5], [-1.5, -3.2], [3.5, -2.8], [-4, 1], [5.5, 1.2]]) {
    roundTable(K, x, z); const nC = 3; for (let i = 0; i < nC; i++) { const a = i / nC * Math.PI * 2 + R(); const cx = x + Math.cos(a) * 1.05, cz = z + Math.sin(a) * 1.05; const ry = Math.atan2(cx - x, cz - z); chair(K, cx, cz, ry); if (R() < 0.62) S.crowd.add(['crew', 'alien', 'cat', 'robot'][Math.floor(R() * 4)], cx, 0, cz, ry, { sit: true, tint: new THREE.Color().setHSL(R(), 0.35, 0.75) }); }
    K.cyl('candle' in m ? 'candle' : 'linen', 0.03, 0.03, 0.14, x, 0.86, z, 0, 0, 0, 6); K.put('lamp', new THREE.SphereGeometry(0.03, 6, 4), M(x, 0.96, z));
  }
  // stage with a pipe organ at the west end
  K.box('dark', 3, 0.4, 9, -9.5, 0.2, -1, 0, { solid: true }); K.floorRect(-11, -8, -5.5, 3.5, 0.4, null);
  for (let i = 0; i < 9; i++) { const h = 1.4 + Math.sin(i / 8 * Math.PI) * 1.6; K.cyl('brass', 0.12, 0.12, h, -10.6, 0.4 + h / 2, -4.6 + i * 0.5, 0, 0, 0, 10); }
  K.box('dark', 0.8, 1.0, 2.2, -10.2, 0.9, -0.8, 0, { solid: true }); K.box('linen', 0.3, 0.05, 1.8, -9.75, 1.42, -0.8);
  S.crowd.add('alien', -9.4, 0.4, -0.8, Math.PI / 2, { sit: true, sway: 1.6 });
  // jukebox
  K.box('dark', 1, 1.7, 0.7, 9.8, 0.85, 5.6, 0, { solid: true }); K.put('glow', colorize(new THREE.TorusGeometry(0.38, 0.05, 6, 24, Math.PI), () => [3, 1.2, 0.4]), M(9.8, 1.25, 5.22)); K.put('glow', colorize(new THREE.TorusGeometry(0.28, 0.04, 6, 24, Math.PI), () => [0.4, 2.2, 3]), M(9.8, 1.25, 5.22));
  // chandeliers
  for (const x of [-4.5, 3.5]) { K.put('brass', new THREE.TorusGeometry(0.9, 0.05, 6, 24), M(x, 3.9, 0, Math.PI / 2)); K.cyl('iron', 0.015, 0.015, 1.0, x, 4.45, 0, 0, 0, 0, 4); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; K.cyl('linen', 0.03, 0.03, 0.14, x + Math.cos(a) * 0.9, 4.0, Math.sin(a) * 0.9, 0, 0, 0, 5); K.put('lamp', new THREE.SphereGeometry(0.04, 6, 4), M(x + Math.cos(a) * 0.9, 4.12, Math.sin(a) * 0.9)); } lampSrc(S, x, 3.6, 0, 24, 14, 0xffa860); }
  lampSrc(S, -2, 2.5, 5.6, 12, 10, 0xff8a50); lampSrc(S, -7, 2.4, -3, 9, 10, 0xffb070); lampSrc(S, 5, 2.4, -3, 9, 10, 0xffb070); lampSrc(S, -9.5, 2.6, -0.8, 5, 8, 0x9fd8ff);
  // terrace facing the black hole
  for (const [x, z] of [[-7, -12], [-1, -14], [5, -12.5]]) { roundTable(K, x, z, 0.55); chair(K, x + 1, z, Math.PI / 2); chair(K, x - 1, z, -Math.PI / 2); }
  S.crowd.add('cat', -6, 0, -12, Math.PI / 2, { sit: true }); S.crowd.add('crew', 0, 0, -14, Math.PI / 2, { sit: true });
  for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.4; const x = Math.cos(a) * 22, z = Math.sin(a) * 22; K.cyl('iron', 0.08, 0.12, 3, x, 1.5, z, 0, 0, 0, 8); K.cyl('lamp', 0.2, 0.2, 0.45, x, 3.2, z, 0, 0, 0, 10); K.put('brass', new THREE.ConeGeometry(0.3, 0.26, 10), M(x, 3.55, z)); K.addSolid(x - 0.2, x + 0.2, 0, 3.4, z - 0.2, z + 0.2); }
  // sign
  { const tg = signTex('«ПОСЛЕДНИЙ СВЕТ»', 'таверна у самого края'); m.signT = new THREE.MeshStandardMaterial({ map: tg, emissive: 0xffffff, emissiveMap: tg, emissiveIntensity: 0.6 }); K.put('signT', new THREE.PlaneGeometry(6.4, 1.2), M(X1 + 0.26, 3.4, 0, 0, Math.PI / 2)); lampSrc(S, X1 + 2, 4, 0, 8, 10); }
  S.inter.push({ id: 'bar', p: V3(-2, 0, 3.0), r: 2.4, label: 'Заказать у бармена' }, { id: 'music', p: V3(-7.6, 0, -0.8), r: 1.8, label: 'Попросить сыграть' }, { id: 'jukebox', p: V3(9.8, 0, 4.6), r: 1.6, label: 'Покрутить органолу' });
  // pier
  buildPier(K, S, 'x+', 24, 24 + 50, HW, [[56, 64, -1]]);
  S.berth = makeBerth(S, 'x+', 62, HW, -1, K);
  S.inter.push({ id: 'toShip', p: S.berth.pier, r: 2.6, label: 'Подняться на борт «Астролябии»' });
  S.colliders.push({ c: V3(0, -12, 0), r: 31 }, { c: V3(0, 4, 0), r: 14 });
  for (let u = 28; u <= 74; u += 6) S.colliders.push({ c: V3(u, -0.5, 0), r: 3.8 });
  S.zone = (x, y, z) => x > X0 && x < X1 && z > Z0 && z < Z1 ? 'Таверна «Последний Свет»' : z < Z0 && Math.hypot(x, z) < 25 ? 'Терраса над бездной' : Math.hypot(x, z) < 25 ? 'Двор таверны' : 'Причал';
  S.radius = 80; S.mapMark = '#ff9a5a';
  return finalize(S, K, [S.berth.pier.x, 0, S.berth.pier.z, 0]);
}
