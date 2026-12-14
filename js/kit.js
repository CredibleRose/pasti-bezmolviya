import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* Shared building kit: batched geometry by material key, box colliders, walkable floors, a walker. */
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
export function rng(seed) { let a = seed | 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- canvas textures ---------- */
export function ctex(w, h, draw, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 8; t.userData.canvas = c; return t;
}
export function planks(g, W, H, { n = 16, base = [150, 100, 60], seam = 'rgba(25,12,5,.7)', grain = 14, spread = 18, seed = 7 }) {
  const r = rng(seed); const ph = H / n;
  for (let i = 0; i < n; i++) {
    const v = (r() - 0.5) * spread; g.fillStyle = `rgb(${base.map(c => clamp(Math.round(c + v), 0, 255)).join(',')})`; g.fillRect(0, i * ph, W, ph);
    for (let k = 0; k < grain; k++) { g.strokeStyle = `rgba(40,20,8,${0.04 + r() * 0.1})`; g.lineWidth = 1 + r() * 1.5; g.beginPath(); const y = i * ph + r() * ph; g.moveTo(0, y); for (let x = 0; x <= W; x += 24) g.lineTo(x, y + Math.sin(x * 0.015 + k) * 2.5); g.stroke(); }
    g.fillStyle = seam; g.fillRect(0, i * ph, W, 2);
    const jx = r() * W; g.fillRect(jx, i * ph, 2, ph);
  }
}

/* ---------- builder ---------- */
const _up = V3(0, 1, 0);
export function makeKit() {
  const parts = {}, solids = [], floors = [];
  function put(key, geo, m) {
    if (m) geo.applyMatrix4(m);
    if (geo.index) geo = geo.toNonIndexed();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') geo.deleteAttribute(k);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geo.morphAttributes = {};
    (parts[key] || (parts[key] = [])).push(geo); return geo;
  }
  function addSolid(x0, x1, y0, y1, z0, z1) { solids.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }); }
  function solidOf(g, pad = 0) { g.computeBoundingBox(); const b = g.boundingBox; addSolid(b.min.x - pad, b.max.x + pad, b.min.y, b.max.y, b.min.z - pad, b.max.z + pad); }
  function boxG(w, h, d, us = 1) {
    const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv; const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / us, uv.getY(i) * dims[f][1] / us); }
    return g;
  }
  function box(key, w, h, d, x, y, z, ry = 0, o = {}) { const g = boxG(w, h, d, o.us || 1); put(key, g, M(x, y, z, o.rx || 0, ry, o.rz || 0)); if (o.solid) solidOf(g, o.pad || 0); return g; }
  function cyl(key, rt, rb, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 14, o = {}) { const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, !!o.open); put(key, g, M(x, y, z, rx, ry, rz)); if (o.solid) solidOf(g, o.pad || 0); return g; }
  function rod(key, r, a, b, seg = 6, r2) {
    const d = new THREE.Vector3().subVectors(b, a); const L = d.length();
    const g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, L, seg, 1, true);
    const q = new THREE.Quaternion().setFromUnitVectors(_up, d.normalize());
    return put(key, g, new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, V3(1, 1, 1)));
  }
  function tube(key, pts, r, seg = 64, rs = 6, closed = false) { return put(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, rs, closed)); }
  function lathe(key, prof, seg, m) { return put(key, new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), seg), m); }
  /* horizontal rectangle floor + optional thin slab visual */
  function floorRect(x0, x1, z0, z1, y, key, th = 0.3) {
    const a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(z0, z1), d = Math.max(z0, z1);
    floors.push({ y, inside: (x, z) => x > a && x < b && z > c && z < d });
    if (key) { const g = boxG(b - a, th, d - c, 2); put(key, g, M((a + b) / 2, y - th / 2, (c + d) / 2)); }
  }
  function floorDisc(cx, cz, r, y, key, th = 0.4, seg = 48, rIn = 0) {
    floors.push({ y, inside: (x, z) => { const q = (x - cx) ** 2 + (z - cz) ** 2; return q < r * r && q >= rIn * rIn; } });
    if (key) {
      const top = new THREE.RingGeometry(rIn, r, seg, 1); top.rotateX(-Math.PI / 2); top.translate(cx, y, cz); const uv = top.attributes.uv, p = top.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2);
      put(key, top);
      const side = new THREE.CylinderGeometry(r, r, th, seg, 1, true); put(key, side, M(cx, y - th / 2, cz));
    }
  }
  /* rail as posts + two bars, solid */
  function rail(key, postKey, a, b, y, h = 1.05, posts = 1.6, solid = true) {
    rod(key, 0.05, V3(a.x, y + h, a.z), V3(b.x, y + h, b.z), 6); rod(key, 0.03, V3(a.x, y + h * 0.5, a.z), V3(b.x, y + h * 0.5, b.z), 5);
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(L / posts));
    for (let i = 0; i <= n; i++) { const t = i / n; cyl(postKey, 0.05, 0.06, h, a.x + (b.x - a.x) * t, y + h / 2, a.z + (b.z - a.z) * t, 0, 0, 0, 6); }
    if (solid) {
      const segs = Math.max(1, Math.ceil(L / 3));
      for (let i = 0; i < segs; i++) { const t0 = i / segs, t1 = (i + 1) / segs; const x0 = a.x + (b.x - a.x) * t0, x1 = a.x + (b.x - a.x) * t1, z0 = a.z + (b.z - a.z) * t0, z1 = a.z + (b.z - a.z) * t1; addSolid(Math.min(x0, x1) - 0.08, Math.max(x0, x1) + 0.08, y, y + h + 0.05, Math.min(z0, z1) - 0.08, Math.max(z0, z1) + 0.08); }
    }
  }
  function finish(group, mats, noShadow = new Set()) {
    const meshes = [];
    for (const [key, list] of Object.entries(parts)) {
      const hasColor = list.some(g => g.attributes.color);
      for (const g of list) if (hasColor && !g.attributes.color) { const c = new Float32Array(g.attributes.position.count * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
      const g = mergeGeometries(list, false); if (!g) { console.warn('merge failed', key); continue; }
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mats[key]); mesh.userData.key = key; mesh.castShadow = !noShadow.has(key); mesh.receiveShadow = true;
      if (mats[key] && mats[key].transparent) mesh.renderOrder = 1;
      group.add(mesh); meshes.push(mesh);
    }
    return meshes;
  }
  return { parts, solids, floors, put, addSolid, solidOf, boxG, box, cyl, rod, tube, lathe, floorRect, floorDisc, rail, finish };
}

/* ---------- walker: first-person movement in a rigid local frame (ship or station) ---------- */
export class Walker {
  constructor() { this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.pitch = 0; this.vy = 0; this.onG = true; this.r = 0.3; this.h = 1.72; this.eye = 1.62; this.step = 0.45; this.camY = 1.62; this.speed = 0; }
  set(x, y, z, yaw = 0, pitch = 0) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.pitch = pitch; this.vy = 0; this.onG = true; this.camY = y + this.eye; }
  blocked(P, x, z, y) {
    const r = this.r;
    for (const s of P.solids) { if (s.y1 <= y + this.step || s.y0 >= y + this.h) continue; if (x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1) return true; }
    return false;
  }
  ground(P, x, z, maxY) {
    let g = -1e9;
    for (const f of P.floors) if (f.y <= maxY && f.y > g && f.inside(x, z)) g = f.y;
    for (const s of P.solids) if (s.y1 <= maxY && s.y1 > g && x > s.x0 - 0.12 && x < s.x1 + 0.12 && z > s.z0 - 0.12 && z < s.z1 + 0.12) g = s.y1;
    return g;
  }
  move(P, dt, fIn, sIn, run, jump) {
    const len = Math.hypot(fIn, sIn); if (len > 1) { fIn /= len; sIn /= len; }
    const sp = run ? 6.4 : 3.3; this.speed = Math.min(1, len) * sp;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const dx = (-sy * fIn + cy * sIn) * sp * dt, dz = (-cy * fIn - sy * sIn) * sp * dt;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.08));
    for (let i = 0; i < n; i++) {
      const nx = this.x + dx / n; if (!this.blocked(P, nx, this.z, this.y)) this.x = nx;
      const nz = this.z + dz / n; if (!this.blocked(P, this.x, nz, this.y) && (!P.okZ || P.okZ(nz, this.y, this.r))) this.z = nz;
      if (P.limitX) { const lim = P.limitX(this.z, this.y, this.r); if (lim > 0) this.x = clamp(this.x, -lim, lim); }
    }
    if (jump && this.onG) { this.vy = 5.6; this.onG = false; }
    this.vy -= 20 * dt; let ny = this.y + this.vy * dt;
    const g = this.ground(P, this.x, this.z, this.y + this.step);
    if (ny <= g) { ny = g; this.vy = 0; this.onG = true; }
    else if (this.onG && this.vy <= 0 && this.y - g < 0.5) { ny = g; this.vy = 0; }
    else this.onG = false;
    this.y = ny;
    this.camY += (this.y + this.eye - this.camY) * Math.min(1, dt * 14);
    return this.y < (P.minY ?? -40);
  }
  /* local eye position & orientation */
  eyePos(out) { return out.set(this.x, this.camY, this.z); }
  quat(out) { return out.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')); }
  fwd(out) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
}

/* ---------- people: low-poly crew, robots and aliens (vertex-coloured, one geometry per pose) ---------- */
function colored(g, c) { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), col = new THREE.Color(c); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k); return g; }
export function figureGeo(kind, sitting = false) {
  const parts = []; const add = (g, c, m) => { if (m) g.applyMatrix4(m); parts.push(colored(g, c)); };
  const hip = sitting ? 0.62 : 0.95;
  if (kind === 'robot') {
    add(new THREE.CylinderGeometry(0.26, 0.3, 0.7, 10), 0xb08a52, M(0, hip + 0.38, 0));
    add(new THREE.SphereGeometry(0.22, 12, 8), 0x8f7a5a, M(0, hip + 0.92, 0, 0, 0, 0, 1, 0.85, 1));
    add(new THREE.SphereGeometry(0.06, 8, 6), 0xffd27a, M(-0.08, hip + 0.95, -0.19)); add(new THREE.SphereGeometry(0.06, 8, 6), 0xffd27a, M(0.08, hip + 0.95, -0.19));
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 4), 0x333333, M(0, hip + 1.2, 0)); add(new THREE.SphereGeometry(0.04, 6, 4), 0xff5a3a, M(0, hip + 1.34, 0));
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.06, 0.05, 0.6, 6), 0x6e5a40, M(s * 0.34, hip + 0.32, -0.05, 0.2, 0, s * 0.12));
    if (!sitting) add(new THREE.CylinderGeometry(0.22, 0.3, hip, 10), 0x4a3c2c, M(0, hip / 2, 0));
    else add(new THREE.BoxGeometry(0.5, 0.18, 0.55), 0x4a3c2c, M(0, hip - 0.06, -0.2));
  } else if (kind === 'alien') {
    add(new THREE.ConeGeometry(0.34, 1.25, 10), 0x5a7fd0, M(0, hip + 0.3, 0)); // robe
    add(new THREE.SphereGeometry(0.24, 12, 10), 0x7fd0a8, M(0, hip + 1.05, 0, 0, 0, 0, 1, 1.25, 1));
    add(new THREE.SphereGeometry(0.075, 8, 6), 0x111111, M(-0.1, hip + 1.1, -0.19)); add(new THREE.SphereGeometry(0.075, 8, 6), 0x111111, M(0.1, hip + 1.1, -0.19));
    for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.05, 0.3, 5), 0x7fd0a8, M(s * 0.16, hip + 1.38, 0, 0, 0, s * 0.5));
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.04, 0.55, 6), 0x5a7fd0, M(s * 0.3, hip + 0.48, -0.06, 0.35, 0, s * 0.2));
  } else if (kind === 'cat') {
    add(new THREE.CylinderGeometry(0.2, 0.26, 0.65, 10), 0x8a3a2a, M(0, hip + 0.36, 0)); // coat
    add(new THREE.SphereGeometry(0.21, 12, 10), 0xd89a52, M(0, hip + 0.88, 0));
    add(new THREE.ConeGeometry(0.1, 0.16, 4), 0xd89a52, M(-0.12, hip + 1.08, 0, 0, 0.785, 0.25)); add(new THREE.ConeGeometry(0.1, 0.16, 4), 0xd89a52, M(0.12, hip + 1.08, 0, 0, 0.785, -0.25));
    add(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 12), 0x222018, M(0, hip + 1.06, 0)); add(new THREE.CylinderGeometry(0.13, 0.15, 0.2, 12), 0x222018, M(0, hip + 1.17, 0)); // hat
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.045, 0.55, 6), 0x8a3a2a, M(s * 0.27, hip + 0.36, -0.04, 0.2, 0, s * 0.15));
    if (!sitting) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.07, 0.06, hip, 6), 0x2c2a30, M(s * 0.11, hip / 2, 0));
    else for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.07, 0.06, 0.5, 6), 0x2c2a30, M(s * 0.11, hip - 0.05, -0.22, Math.PI / 2));
  } else { // crew: stout spacer with a cap
    add(new THREE.CylinderGeometry(0.27, 0.32, 0.7, 10), 0x3a5a7a, M(0, hip + 0.36, 0));
    add(new THREE.SphereGeometry(0.2, 12, 10), 0xc8906a, M(0, hip + 0.86, 0));
    add(new THREE.CylinderGeometry(0.21, 0.22, 0.12, 12), 0x2a2a3a, M(0, hip + 1.02, 0)); add(new THREE.BoxGeometry(0.2, 0.03, 0.14), 0x2a2a3a, M(0, hip + 0.97, -0.2));
    add(new THREE.SphereGeometry(0.16, 8, 6), 0x8a6a4a, M(0, hip + 0.76, -0.12, 0, 0, 0, 1.1, 0.8, 0.7)); // beard
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.07, 0.06, 0.6, 6), 0x3a5a7a, M(s * 0.34, hip + 0.34, -0.04, 0.25, 0, s * 0.12));
    if (!sitting) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.09, 0.08, hip, 6), 0x3a2c22, M(s * 0.12, hip / 2, 0));
    else for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.09, 0.08, 0.5, 6), 0x3a2c22, M(s * 0.12, hip - 0.05, -0.22, Math.PI / 2));
  }
  return mergeGeometries(parts, false);
}
/* Crowd: one InstancedMesh per (kind,sitting); each member idles a little. */
export class Crowd {
  constructor(group, mat) { this.group = group; this.mat = mat; this.list = []; this.meshes = new Map(); }
  add(kind, x, y, z, yaw, o = {}) { this.list.push({ kind, sit: !!o.sit, x, y, z, yaw, ph: Math.random() * 6.28, sway: o.sway ?? 1, tint: new THREE.Color(o.tint ?? 0xffffff), walk: o.walk || null }); }
  build() {
    const groups = new Map();
    for (const p of this.list) { const k = p.kind + (p.sit ? 'S' : ''); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
    for (const [k, arr] of groups) {
      const m = new THREE.InstancedMesh(figureGeo(arr[0].kind, arr[0].sit), this.mat, arr.length); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      arr.forEach((p, i) => { p.mesh = m; p.i = i; m.setColorAt(i, p.tint); }); this.group.add(m); this.meshes.set(k, m);
    }
    this.update(0);
  }
  update(t) {
    const mm = new THREE.Matrix4();
    for (const p of this.list) {
      let x = p.x, z = p.z, yaw = p.yaw;
      if (p.walk) { const u = (Math.sin(t * p.walk.s + p.ph) * 0.5 + 0.5); x = p.walk.a[0] + (p.walk.b[0] - p.walk.a[0]) * u; z = p.walk.a[1] + (p.walk.b[1] - p.walk.a[1]) * u; yaw = Math.atan2(-(p.walk.b[0] - p.walk.a[0]), -(p.walk.b[1] - p.walk.a[1])) + (Math.cos(t * p.walk.s + p.ph) < 0 ? Math.PI : 0); }
      const b = Math.sin(t * 1.7 + p.ph) * 0.02 * p.sway, r = Math.sin(t * 0.9 + p.ph) * 0.12 * p.sway;
      mm.compose(_p.set(x, p.y + b, z), _q.setFromEuler(_e.set(0, yaw + r, Math.sin(t * 1.3 + p.ph) * 0.03 * p.sway, 'YXZ')), _s.set(1, 1 + b, 1));
      p.mesh.setMatrixAt(p.i, mm);
    }
    for (const m of this.meshes.values()) m.instanceMatrix.needsUpdate = true;
  }
}
