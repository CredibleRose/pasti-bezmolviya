import * as THREE from 'three';
import { umbrellaTree, willowTree } from './trees.js';

let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const R = (a, b) => a + (b - a) * rnd();
const UP = new THREE.Vector3(0, 1, 0);
function randDir(v) { const z = R(-1, 1), a = R(0, Math.PI * 2), s = Math.sqrt(1 - z * z); return v.set(Math.cos(a) * s, z, Math.sin(a) * s); }

/* Props are lit by the global key light; this hides direct light on the planet's night side. */
export function shadowify(mat, uni, rPlanet, opts = {}) {
  const glow = opts.glow || 0;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev(sh, r);
    sh.uniforms.uPC = uni.uPC; sh.uniforms.uSunW = uni.uSunW; sh.uniforms.uRp = uni.uRp || { value: rPlanet };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPx;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wpx = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wpx = instanceMatrix*wpx;
      #endif
      vWPx = (modelMatrix*wpx).xyz;`);
    if (glow) { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <project_vertex>', '#include <project_vertex>\n vGlow = aGlow;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb*vGlow*' + glow.toFixed(2) + ';'); }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPx; uniform vec3 uPC; uniform vec3 uSunW; uniform float uRp;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 m = vWPx - uPC; float b = dot(m, uSunW); float sh = 1.0;
        if(b < 0.0){ float d2 = dot(m,m) - b*b; sh = smoothstep(uRp*uRp*0.97, uRp*uRp*1.01, d2); }
        reflectedLight.directDiffuse *= sh; reflectedLight.directSpecular *= sh; }`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(30.0));');
  };
  mat.customProgramCacheKey = () => 'shadowify' + glow + (mat.userData.sk || '');
  return mat;
}

function placeOnSurface(m, dir, radial, spin, sx, sy, sz, tilt = 0) {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
  const qs = new THREE.Quaternion().setFromAxisAngle(UP, spin); q.multiply(qs);
  if (tilt) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt));
  return m.compose(dir.clone().multiplyScalar(radial), q, new THREE.Vector3(sx, sy, sz));
}
function slopeAt(P, d, eps = 4) {
  const t1 = new THREE.Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
  const t2 = new THREE.Vector3().crossVectors(d, t1);
  const h0 = P.H(d.x, d.y, d.z); const a = eps / P.R;
  const d1 = d.clone().addScaledVector(t1, a).normalize(), d2 = d.clone().addScaledVector(t2, a).normalize();
  const g1 = (P.H(d1.x, d1.y, d1.z) - h0) / eps, g2 = (P.H(d2.x, d2.y, d2.z) - h0) / eps;
  return { h: h0, s: Math.hypot(g1, g2) };
}

/* ---------------- Vireya: giant glowing trees, floating mountains ---------------- */
function treeGeos() {
  const trunk = new THREE.CylinderGeometry(0.35, 1, 1, 7, 3); trunk.translate(0, 0.5, 0);
  const pa = trunk.attributes.position; for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); pa.setX(i, pa.getX(i) * (1 + 0.4 * Math.max(0, 0.15 - y) * 6)); pa.setZ(i, pa.getZ(i) * (1 + 0.4 * Math.max(0, 0.15 - y) * 6)); }
  trunk.computeVertexNormals();
  const parts = [];
  for (const [x, y, z, s] of [[0, 0, 0, 1], [0.55, -0.15, 0.2, 0.7], [-0.5, -0.1, -0.3, 0.75], [0.1, 0.35, -0.4, 0.6]]) { const g = new THREE.IcosahedronGeometry(1, 1); g.scale(s, s * 0.55, s); g.translate(x, y, z); parts.push(g.toNonIndexed ? g : g); }
  const crown = mergeNonIndexed(parts); crown.computeVertexNormals();
  return { trunk, crown };
}
function mergeNonIndexed(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3); let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return g;
}
function islandGeo() {
  const g = new THREE.IcosahedronGeometry(1, 4); const p = g.attributes.position; const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 0.12 * Math.sin(x * 5.1 + z * 3.3) + 0.08 * Math.sin(z * 7.7 - y * 4.1) + 0.05 * Math.sin(x * 13 + y * 9);
    if (y > 0.18) { y = 0.22 + n * 0.12; x *= 1.02; z *= 1.02; }
    else { const k = (0.18 - y); y = 0.18 - k * 2.2 * (1 + n); const sh = 1 - Math.min(0.85, k * 0.55); x *= sh * (1 + n); z *= sh * (1 + n); }
    p.setXYZ(i, x, y, z);
    const top = y > 0.2; const c = top ? [0.08, 0.32, 0.22] : (y > -0.4 ? [0.3, 0.29, 0.27] : [0.22, 0.21, 0.2]);
    const m = top ? 1 : 0.85 + 0.15 * Math.sin(y * 20 + x * 6);
    col.set([c[0] * m, c[1] * m, c[2] * m], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
export function buildVireya(P, group, uni, focus = []) {
  const vMat = shadowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), uni, P.R, { glow: 2.2 });
  const giant = umbrellaTree(), small = willowTree();
  const trees = []; const d = new THREE.Vector3();
  for (let i = 0; i < 9000 && trees.length < 1000; i++) {
    randDir(d); const { h, s } = slopeAt(P, d);
    if (h < -30 || h > 420 || s > 0.35) continue;
    const ht = R(55, 95); trees.push({ d: d.clone(), h, ht, cr: ht * R(0.32, 0.45), sp: R(0, 6) });
  }
  // floating mountains
  const islands = []; P.islands = islands;
  const iGeo = islandGeo(); const iMat = shadowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, emissive: 0x0c3a32, emissiveIntensity: 0.55 }), uni, P.R);
  const centers = [...focus, randDir(new THREE.Vector3()).clone(), randDir(new THREE.Vector3()).clone(), randDir(new THREE.Vector3()).clone(), new THREE.Vector3(0.3, 0.2, 0.93).normalize()];
  for (let i = 0; i < 54; i++) {
    const c = centers[i % centers.length];
    const t1 = new THREE.Vector3().crossVectors(c, UP).normalize(), t2 = new THREE.Vector3().crossVectors(c, t1);
    const dd = c.clone().addScaledVector(t1, R(-0.09, 0.09)).addScaledVector(t2, R(-0.09, 0.09)).normalize();
    const hg = P.H(dd.x, dd.y, dd.z); const s = R(30, 105); const alt = Math.max(hg, 0) + R(260, 700);
    const radial = P.R + alt;
    islands.push({ d: dd, radial, s, top: radial + 0.22 * s, rad: s * 0.85, sp: R(0, 6) });
  }
  const im = new THREE.InstancedMesh(iGeo, iMat, islands.length); const m = new THREE.Matrix4();
  islands.forEach((it, i) => im.setMatrixAt(i, placeOnSurface(m, it.d, it.radial, it.sp, it.s, it.s, it.s)));
  im.frustumCulled = false; group.add(im);
  // trees on island tops
  const islandTrees = [];
  for (const it of islands) {
    const t1 = new THREE.Vector3().crossVectors(it.d, UP).normalize(), t2 = new THREE.Vector3().crossVectors(it.d, t1);
    const n = 3 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) { const a = R(0, 6.28), r = R(0, 0.55) * it.s; const dd = it.d.clone().multiplyScalar(it.top).addScaledVector(t1, Math.cos(a) * r).addScaledVector(t2, Math.sin(a) * r).normalize(); const ht = R(14, 30); islandTrees.push({ d: dd, h: it.top - P.R - 0.5, ht, sp: R(0, 6) }); }
  }
  const tI = new THREE.InstancedMesh(giant, vMat, trees.length), sI = new THREE.InstancedMesh(small, vMat, islandTrees.length);
  trees.forEach((t, i) => tI.setMatrixAt(i, placeOnSurface(m, t.d, P.R + t.h - 1, t.sp, t.ht, t.ht, t.ht)));
  islandTrees.forEach((t, i) => sI.setMatrixAt(i, placeOnSurface(m, t.d, P.R + t.h, t.sp, t.ht, t.ht, t.ht)));
  tI.frustumCulled = sI.frustumCulled = false; group.add(tI, sI);
  // hanging vines
  const v = [];
  for (const it of islands) {
    const t1 = new THREE.Vector3().crossVectors(it.d, UP).normalize(), t2 = new THREE.Vector3().crossVectors(it.d, t1);
    for (let k = 0; k < 14; k++) { const a = R(0, 6.28), r = R(0.3, 0.75) * it.s; const top = it.d.clone().multiplyScalar(it.radial + R(-0.1, 0.1) * it.s).addScaledVector(t1, Math.cos(a) * r).addScaledVector(t2, Math.sin(a) * r); const bot = top.clone().addScaledVector(it.d, -R(60, 230)); v.push(top.x, top.y, top.z, bot.x, bot.y, bot.z); }
  }
  const vg = new THREE.BufferGeometry(); vg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  const vines = new THREE.LineSegments(vg, new THREE.LineBasicMaterial({ color: 0x2bbfa8, transparent: true, opacity: 0.55 })); vines.frustumCulled = false; group.add(vines);
  return { mats: [vMat, iMat] };
}

/* ---------------- Kryos: ice spires ---------------- */
export function buildKryos(P, group, uni) {
  const g = new THREE.ConeGeometry(1, 1, 6, 5); g.translate(0, 0.5, 0);
  const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); const n = 1 + 0.25 * Math.sin(i * 1.7) * (1 - y); pa.setX(i, pa.getX(i) * n); pa.setZ(i, pa.getZ(i) * n); }
  g.computeVertexNormals();
  const mat = shadowify(new THREE.MeshStandardMaterial({ color: 0xcfeeff, roughness: 0.12, metalness: 0.1, emissive: 0x2a7ad0, emissiveIntensity: 0.22, flatShading: true }), uni, P.R);
  const list = []; const d = new THREE.Vector3();
  for (let i = 0; i < 6000 && list.length < 900; i++) { randDir(d); const { h, s } = slopeAt(P, d, 6); if (s > 0.3 || h > 300) continue; list.push({ d: d.clone(), h, ht: Math.pow(rnd(), 1.6) * 120 + 20, w: R(5, 16), sp: R(0, 6), tl: R(-0.15, 0.15) }); }
  const im = new THREE.InstancedMesh(g, mat, list.length); const m = new THREE.Matrix4();
  list.forEach((t, i) => im.setMatrixAt(i, placeOnSurface(m, t.d, P.R + t.h - 3, t.sp, t.w, t.ht, t.w, t.tl)));
  im.frustumCulled = false; group.add(im);
  return { mats: [mat] };
}

/* ---------------- Kristalis: crystal clusters ---------------- */
export function buildKristalis(P, group, uni) {
  const parts = [];
  for (let k = 0; k < 6; k++) {
    const h = k === 0 ? 1 : R(0.4, 0.8), r = k === 0 ? 0.16 : R(0.07, 0.12);
    const c = new THREE.CylinderGeometry(r, r, h, 6); c.translate(0, h / 2, 0);
    const tip = new THREE.ConeGeometry(r, r * 2.2, 6); tip.translate(0, h + r * 1.1, 0);
    for (const g of [c, tip]) { const ng = g.toNonIndexed(); ng.rotateZ(k === 0 ? 0 : R(-0.6, 0.6)); ng.rotateX(k === 0 ? 0 : R(-0.6, 0.6)); ng.translate(R(-0.1, 0.1), 0, R(-0.1, 0.1)); parts.push(ng); }
  }
  const geo = mergeNonIndexed(parts); geo.computeVertexNormals();
  const mat = shadowify(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0.25, emissive: 0xa24dff, emissiveIntensity: 0.55, flatShading: true }), uni, P.R);
  const list = []; const d = new THREE.Vector3();
  for (let i = 0; i < 5000 && list.length < 650; i++) { randDir(d); const { h, s } = slopeAt(P, d, 6); if (s > 0.35) continue; list.push({ d: d.clone(), h, sc: Math.pow(rnd(), 2.2) * 70 + 8, sp: R(0, 6), tl: R(-0.25, 0.25) }); }
  const im = new THREE.InstancedMesh(geo, mat, list.length); const m = new THREE.Matrix4(); const col = new THREE.Color();
  list.forEach((t, i) => { im.setMatrixAt(i, placeOnSurface(m, t.d, P.R + t.h - t.sc * 0.08, t.sp, t.sc, t.sc, t.sc, t.tl)); col.setHSL([0.78, 0.86, 0.52, 0.92][i % 4], 0.7, 0.72); im.setColorAt(i, col); });
  im.frustumCulled = false; group.add(im);
  return { mats: [mat] };
}

/* ---------------- Mechanos: orbital ring, spokes, tower beacons ---------------- */
function ringTex() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 64);
  for (let x = 0; x < 2048; x += 8) for (let y = 8; y < 56; y += 10) if (Math.random() < 0.45) { g.fillStyle = Math.random() < 0.8 ? '#ffd28a' : '#7fe6ff'; g.fillRect(x + 1, y, 5, 5); }
  g.fillStyle = '#5fdcff'; g.fillRect(0, 2, 2048, 2); g.fillRect(0, 60, 2048, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(24, 1); return t;
}
export function buildMechanos(P, group, uni) {
  const rr = P.R * 1.55;
  const tex = ringTex();
  const band = shadowify(new THREE.MeshStandardMaterial({ color: 0x5a5c66, metalness: 0.8, roughness: 0.35, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.6, side: THREE.DoubleSide }), uni, P.R);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 240, 360, 1, true), band); ring.frustumCulled = false; group.add(ring);
  const deck = shadowify(new THREE.MeshStandardMaterial({ color: 0x3a3c44, metalness: 0.85, roughness: 0.4, side: THREE.DoubleSide }), uni, P.R);
  const deckG = new THREE.RingGeometry(rr - 160, rr + 10, 360, 1); deckG.rotateX(-Math.PI / 2);
  for (const y of [-120, 120]) { const m = new THREE.Mesh(deckG, deck); m.position.y = y; m.frustumCulled = false; group.add(m); }
  for (const r of [rr + 12, rr - 160]) for (const y of [-120, 120]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 9, 6, 360), deck); t.rotation.x = Math.PI / 2; t.position.y = y; t.frustumCulled = false; group.add(t); }
  const spokes = new THREE.Group();
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2, dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const len = rr - (P.R - 250); const s = new THREE.Mesh(new THREE.CylinderGeometry(38, 60, len, 12), deck);
    s.position.copy(dir).multiplyScalar((rr + P.R - 250) / 2); s.quaternion.setFromUnitVectors(UP, dir); s.frustumCulled = false; spokes.add(s);
    for (let j = 1; j < 6; j++) { const l = new THREE.Mesh(new THREE.TorusGeometry(64, 6, 6, 20), band); l.position.copy(dir).multiplyScalar(P.R - 250 + len * j / 6); l.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir); spokes.add(l); }
  }
  group.add(spokes);
  // beacons on tall towers
  const bGeo = new THREE.SphereGeometry(2.6, 10, 8); const bMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a });
  const list = []; const d = new THREE.Vector3();
  for (let i = 0; i < 20000 && list.length < 500; i++) { randDir(d); const h = P.H(d.x, d.y, d.z); if (h > 120) list.push({ d: d.clone(), h }); }
  const bi = new THREE.InstancedMesh(bGeo, bMat, list.length); const m = new THREE.Matrix4();
  list.forEach((t, i) => bi.setMatrixAt(i, placeOnSurface(m, t.d, P.R + t.h + 4, 0, 1, 1, 1)));
  bi.frustumCulled = false; group.add(bi);
  return { mats: [band, deck], beacon: bMat };
}
