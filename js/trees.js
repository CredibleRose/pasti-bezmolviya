import * as THREE from 'three';

/* Vegetation for Vireya: three species, unit height, vertex colours + per-vertex glow (aGlow). */
let sd = 11; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
const UP = new THREE.Vector3(0, 1, 0);
function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
}
class GB {
  constructor() { this.P = []; this.N = []; this.C = []; this.G = []; }
  add(geo, m, col, glow = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(m);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      this.P.push(x, y, z); this.N.push(n.getX(i), n.getY(i), n.getZ(i));
      const c = typeof col === 'function' ? col(x, y, z, i) : col; this.C.push(c[0], c[1], c[2]);
      this.G.push(typeof glow === 'function' ? glow(x, y, z, i) : glow);
    }
  }
  quad(a, b, c, d, col, glow = 0) { this.tri(a, b, c, col, glow); this.tri(a, c, d, col, glow); }
  tri(a, b, c, col, glow = 0) {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    for (const v of [a, b, c]) { this.P.push(v.x, v.y, v.z); this.N.push(n.x, n.y, n.z); const cc = typeof col === 'function' ? col(v) : col; this.C.push(cc[0], cc[1], cc[2]); this.G.push(typeof glow === 'function' ? glow(v) : glow); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.G, 1));
    g.computeBoundingSphere(); return g;
  }
}
function trunkGeo(r0, r1, h, seg = 8, rings = 6, bend = 0.04) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, rings); g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + bend * Math.sin(y / h * 3.2)); p.setZ(i, p.getZ(i) + bend * 0.6 * Math.sin(y / h * 2.1 + 1)); const fl = 1 + 0.9 * Math.max(0, 0.12 - y / h) / 0.12; p.setX(i, p.getX(i) * (y < h * 0.12 ? fl : 1)); p.setZ(i, p.getZ(i) * (y < h * 0.12 ? fl : 1)); }
  g.computeVertexNormals(); return g;
}
function blob(detail = 1, amp = 0.14, seed = 0) {
  const g = new THREE.IcosahedronGeometry(1, detail); const p = g.attributes.position; const n = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + amp * (Math.sin(x * 5.1 + seed) * Math.sin(z * 4.3 + seed * 2) + 0.5 * Math.sin(y * 7 + x * 3 + seed));
    p.setXYZ(i, x * k, y * k, z * k); n.set([x, y, z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/* 1. umbrella giant: buttress roots, forked branches, flat canopy pads glowing underneath */
export function umbrellaTree() {
  const b = new GB(); const bark = [0.075, 0.05, 0.06], bark2 = [0.11, 0.075, 0.08];
  b.add(trunkGeo(0.06, 0.032, 0.72, 9, 6, 0.035), M(), (x, y) => lerp3(bark, bark2, Math.sin(y * 60) * 0.5 + 0.5));
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.3; const c = new THREE.ConeGeometry(0.045, 0.24, 4, 1); c.scale(0.35, 1, 1); b.add(c, M(Math.cos(a) * 0.05, 0.09, Math.sin(a) * 0.05, 0, -a, 0.55).multiply(M(0, 0, 0, 0, 0, 0)), bark); }
  const pads = [[0, 0.9, 0, 0.22]];
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.5; const ex = Math.cos(a) * 0.24, ez = Math.sin(a) * 0.24, ey = 0.78 + (k % 2) * 0.05;
    const A = new THREE.Vector3(0, 0.6, 0), B = new THREE.Vector3(ex, ey, ez); const L = A.distanceTo(B);
    const br = new THREE.CylinderGeometry(0.012, 0.022, L, 6); br.translate(0, L / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize());
    b.add(br, new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1)), bark);
    pads.push([ex, ey + 0.03, ez, 0.17]);
  }
  pads.forEach(([x, y, z, r], i) => {
    b.add(blob(1, 0.16, i * 1.7), M(x, y, z, 0, i, 0, r, r * 0.32, r),
      (px, py) => { const t = Math.min(1, Math.max(0, (py - (y - r * 0.32)) / (r * 0.64))); return lerp3([0.018, 0.05, 0.06], [0.05, 0.22, 0.15], t); },
      (px, py) => py < y - r * 0.12 ? 1 : 0);
  });
  return b.build();
}

/* 2. fan palm: curved ringed trunk, arching V-folded fronds with glowing tips */
export function palmTree() {
  const b = new GB(); const pts = []; const lean = 0.12 + rnd() * 0.06;
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(lean * t * t, t * 0.82, lean * 0.3 * t * t)); }
  for (let i = 0; i < 8; i++) {
    const A = pts[i], B = pts[i + 1], L = A.distanceTo(B), r = 0.026 - i * 0.0012;
    const c = new THREE.CylinderGeometry(r * 0.92, r, L, 7); c.translate(0, L / 2, 0);
    b.add(c, new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize()), new THREE.Vector3(1, 1, 1)), i % 2 ? [0.09, 0.07, 0.05] : [0.13, 0.1, 0.07]);
  }
  const top = pts[8];
  const green = [0.03, 0.17, 0.09], teal = [0.02, 0.2, 0.18];
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2 + rnd() * 0.3; const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); const side = new THREE.Vector3().crossVectors(UP, dir);
    const len = 0.36 + rnd() * 0.12, rise = 0.1 + rnd() * 0.06; const S = 7; let prev = null;
    for (let s = 0; s <= S; s++) {
      const t = s / S; const c = top.clone().addScaledVector(dir, t * len).addScaledVector(UP, rise * Math.sin(t * Math.PI * 0.75) - 0.22 * t * t);
      const w = 0.075 * Math.sin(Math.PI * (t * 0.85 + 0.12)); const m = c.clone().addScaledVector(UP, 0.018 * (1 - t));
      const cur = { l: c.clone().addScaledVector(side, -w), m, r: c.clone().addScaledVector(side, w), t };
      if (prev) {
        const col = (v) => lerp3(green, teal, t), gl = t > 0.78 ? (t - 0.78) * 4 : 0;
        b.quad(prev.l, prev.m, cur.m, cur.l, col, gl); b.quad(prev.m, prev.r, cur.r, cur.m, col, gl);
      }
      prev = cur;
    }
  }
  for (let k = 0; k < 3; k++) { const a = k * 2.1; const o = new THREE.OctahedronGeometry(0.03); b.add(o, M(top.x + Math.cos(a) * 0.04, top.y - 0.04, top.z + Math.sin(a) * 0.04), [0.9, 0.35, 0.08], 1); }
  return b.build();
}

/* 3. lantern willow: dark dome with hanging glowing strands and bulbs */
export function willowTree() {
  const b = new GB(); const bark = [0.08, 0.06, 0.07];
  b.add(trunkGeo(0.05, 0.03, 0.62, 8, 5, 0.05), M(), bark);
  b.add(blob(1, 0.12, 3), M(0, 0.66, 0, 0, 0, 0, 0.32, 0.2, 0.32), (x, y) => lerp3([0.04, 0.02, 0.07], [0.12, 0.05, 0.18], Math.max(0, Math.min(1, (y - 0.5) / 0.3))), (x, y) => y < 0.56 ? 0.35 : 0);
  for (let k = 0; k < 30; k++) {
    const a = k / 30 * Math.PI * 2 + rnd() * 0.2, r = 0.22 + rnd() * 0.08; const x = Math.cos(a) * r, z = Math.sin(a) * r; const y0 = 0.6, y1 = 0.12 + rnd() * 0.25;
    const t = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.007);
    const A = new THREE.Vector3(x, y0, z), B = new THREE.Vector3(x * 1.08, y1, z * 1.08);
    b.quad(A.clone().sub(t), A.clone().add(t), B.clone().add(t), B.clone().sub(t), (v) => lerp3([0.02, 0.12, 0.1], [0.05, 0.5, 0.45], (y0 - v.y) / (y0 - y1)), (v) => 0.15 + 0.85 * (y0 - v.y) / (y0 - y1));
    b.add(new THREE.OctahedronGeometry(0.018), M(B.x, B.y - 0.01, B.z), k % 3 ? [0.2, 0.95, 0.8] : [0.7, 0.4, 1.0], 1);
  }
  return b.build();
}
