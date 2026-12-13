import * as THREE from 'three';
import { hcell, fuv } from './noise.js';

const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _d = new THREE.Vector3();
function faceDir(face, u, v, out) {
  switch (face) {
    case 0: return out.set(1, u, v).normalize(); case 1: return out.set(-1, u, v).normalize();
    case 2: return out.set(u, 1, v).normalize(); case 3: return out.set(u, -1, v).normalize();
    case 4: return out.set(u, v, 1).normalize(); default: return out.set(u, v, -1).normalize();
  }
}

/* Dense props around the camera on a fixed global grid: stable placement, rebuilt in the background. */
export class LocalScatter {
  constructor(P, group, types) {
    this.P = P; this.types = types.map((t, ti) => {
      const mk = () => { const im = new THREE.InstancedMesh(t.geo, t.mat, t.max); im.count = 0; if (t.colors) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(t.max * 3).fill(1), 3); im.frustumCulled = false; im.visible = false; group.add(im); return im; };
      return Object.assign({ ti, a: mk(), b: mk(), salt: 101 + ti * 37 }, t);
    });
    this.center = null; this.job = null; this.face = -1; this.active = false;
  }
  update(camLocal) {
    const P = this.P, r = camLocal.length(); const alt = r - P.R;
    const want = alt < 4000;
    if (!want) { if (this.active) { for (const t of this.types) t.a.visible = t.b.visible = false; this.active = false; this.center = null; } return; }
    this.active = true;
    _d.copy(camLocal).divideScalar(r); const f = fuv(_d.x, _d.y, _d.z);
    const moved = !this.center || this.face !== f[2] || Math.hypot(f[0] - this.center[0], f[1] - this.center[1]) * P.R > 260;
    if (moved && !this.job) { this.center = [f[0], f[1]]; this.face = f[2]; this.job = this.build(f[2], f[0], f[1]); }
    if (this.job) { const t0 = performance.now(); while (performance.now() - t0 < 3) { if (this.job.next().done) { this.job = null; break; } } }
  }
  *build(face, cu, cv) {
    const P = this.P;
    for (const t of this.types) {
      const tgt = t.a.visible ? t.b : t.a; let n = 0;
      const cs = t.cell / P.R, rad = t.radius / P.R;
      const i0 = Math.floor((cu - rad) / cs), i1 = Math.floor((cu + rad) / cs), j0 = Math.floor((cv - rad) / cs), j1 = Math.floor((cv + rad) / cs);
      let k = 0;
      for (let j = j0; j <= j1 && n < t.max; j++) {
        for (let i = i0; i <= i1 && n < t.max; i++) {
          if (++k % 300 === 0) yield;
          const h0 = hcell(i, j, face * 1000 + t.salt); if (h0 > t.prob) continue;
          const u = (i + hcell(i, j, face * 1000 + t.salt + 1)) * cs, v = (j + hcell(i, j, face * 1000 + t.salt + 2)) * cs;
          if ((u - cu) ** 2 + (v - cv) ** 2 > rad * rad || Math.abs(u) > 1 || Math.abs(v) > 1) continue;
          faceDir(face, u, v, _d);
          const h = P.H(_d.x, _d.y, _d.z);
          const r3 = hcell(i, j, face * 1000 + t.salt + 3);
          if (t.filter && !t.filter(h, _d, r3)) continue;
          const sc = t.scale[0] + (t.scale[1] - t.scale[0]) * Math.pow(r3, t.pow || 1);
          _q.setFromUnitVectors(UP, _d); _q.multiply(_q2.setFromAxisAngle(UP, h0 * 40));
          if (t.tilt) _q.multiply(_q2.setFromAxisAngle(_p.set(1, 0, 0), (r3 - 0.5) * t.tilt));
          _p.copy(_d).multiplyScalar(P.R + h - (t.sink || 0) * sc);
          _s.set(sc * (t.sx || 1), sc * (t.sy || 1), sc * (t.sx || 1));
          tgt.setMatrixAt(n, _m.compose(_p, _q, _s));
          if (t.colors) { const c = t.colors[Math.floor(r3 * 997) % t.colors.length]; tgt.setColorAt(n, c); }
          n++;
        }
      }
      tgt.count = n; tgt.instanceMatrix.needsUpdate = true; if (tgt.instanceColor) tgt.instanceColor.needsUpdate = true;
      t.pending = tgt;
    }
    for (const t of this.types) { const other = t.pending === t.a ? t.b : t.a; t.pending.visible = true; other.visible = false; }
  }
}

/* ---------- geometry helpers ---------- */
function mergePos(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3); let o = 0; for (const g of list) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
export function jungleTreeGeo() {
  const tr = new THREE.CylinderGeometry(0.06, 0.12, 1, 6, 1).toNonIndexed(); tr.translate(0, 0.5, 0); tr.computeVertexNormals();
  const parts = [tr];
  for (const [x, y, z, s] of [[0, 1.0, 0, 0.42], [0.22, 0.88, 0.1, 0.3], [-0.2, 0.9, -0.14, 0.32], [0.05, 1.12, -0.12, 0.26]]) { const c = new THREE.IcosahedronGeometry(1, 0); const nr = c.attributes.position.array.slice(); c.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); c.scale(s, s * 0.6, s); c.translate(x, y, z); parts.push(c); }
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
}
export function plantGeo() {
  const parts = [];
  for (let k = 0; k < 5; k++) { const a = k * 1.256, tl = 0.35, rz = Math.cos(a) * tl, rx = Math.sin(a) * tl; const st = new THREE.CylinderGeometry(0.03, 0.05, 1, 4).toNonIndexed(); st.translate(0, 0.5, 0); st.rotateZ(rz); st.rotateX(rx); parts.push(st); const tip = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), rz).applyAxisAngle(new THREE.Vector3(1, 0, 0), rx); const b = new THREE.IcosahedronGeometry(0.13, 0); b.translate(tip.x, tip.y, tip.z); parts.push(b); }
  return mergePos(parts);
}
export function shardGeo() {
  const parts = [];
  for (let k = 0; k < 3; k++) { const c = new THREE.ConeGeometry(0.25 - k * 0.05, 1 - k * 0.25, 5).toNonIndexed(); c.translate(0, (1 - k * 0.25) / 2, 0); c.rotateZ((k - 1) * 0.35); c.translate((k - 1) * 0.15, 0, 0); parts.push(c); }
  return mergePos(parts);
}
export function rockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const s = 1 + 0.25 * Math.sin(x * 4.1 + z * 2.3) * Math.cos(y * 3.7); p.setXYZ(i, x * s, y * s * 0.6 + 0.25, z * s); }
  g.computeVertexNormals(); return g;
}
export function greebleGeo() {
  const parts = [];
  const b1 = new THREE.BoxGeometry(1, 0.5, 0.7).toNonIndexed(); b1.translate(0, 0.25, 0); parts.push(b1);
  const b2 = new THREE.CylinderGeometry(0.18, 0.18, 0.9, 8).toNonIndexed(); b2.translate(0.3, 0.45, 0.2); parts.push(b2);
  const b3 = new THREE.BoxGeometry(0.3, 0.3, 0.3).toNonIndexed(); b3.translate(-0.3, 0.65, -0.1); parts.push(b3);
  const ant = new THREE.CylinderGeometry(0.02, 0.02, 1.6, 4).toNonIndexed(); ant.translate(-0.35, 1.3, 0.2); parts.push(ant);
  return mergePos(parts);
}
export function crystalGeo() {
  const parts = [];
  for (let k = 0; k < 4; k++) { const r = k === 0 ? 0.14 : 0.08, h = k === 0 ? 1 : 0.55; const c = new THREE.CylinderGeometry(r, r, h, 6).toNonIndexed(); c.translate(0, h / 2, 0); const t = new THREE.ConeGeometry(r, r * 2.4, 6).toNonIndexed(); t.translate(0, h + r * 1.2, 0); for (const g of [c, t]) { g.rotateZ(k ? (k - 2) * 0.45 : 0); g.rotateX(k ? 0.3 * (k % 2 ? 1 : -1) : 0); parts.push(g); } }
  return mergePos(parts);
}
