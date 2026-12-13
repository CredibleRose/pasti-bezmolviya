import * as THREE from 'three';
import { GLSL_NOISE, sphJS } from './noise.js';
import { GLSL_HEIGHT, GLSL_SHADE } from './planets.js';

/*
  Terrain = cube-sphere quadtree.
  Each node's heights, normals and masks are computed ONCE on the GPU into a shared float atlas (bake),
  then every visible node of a planet is drawn in a single instanced draw call that only reads the atlas.
  Children replace their parent only after all four are baked, so detail streams in without holes.
*/
export const FACES = [
  { n: [1, 0, 0], a: [0, 0, -1], b: [0, 1, 0] }, { n: [-1, 0, 0], a: [0, 0, 1], b: [0, 1, 0] },
  { n: [0, 1, 0], a: [1, 0, 0], b: [0, 0, -1] }, { n: [0, -1, 0], a: [1, 0, 0], b: [0, 0, 1] },
  { n: [0, 0, 1], a: [1, 0, 0], b: [0, 1, 0] }, { n: [0, 0, -1], a: [-1, 0, 0], b: [0, 1, 0] },
].map(f => ({ n: new THREE.Vector3(...f.n), a: new THREE.Vector3(...f.a), b: new THREE.Vector3(...f.b) }));
const v3 = (v) => `vec3(${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)})`;
const GLSL_FACES = `
const vec3 FN[6] = vec3[6](${FACES.map(f => v3(f.n)).join(',')});
const vec3 FA[6] = vec3[6](${FACES.map(f => v3(f.a)).join(',')});
const vec3 FB[6] = vec3[6](${FACES.map(f => v3(f.b)).join(',')});`;

/* ---------- shared atlas of baked nodes ---------- */
export class Atlas {
  constructor(renderer, seg, size) {
    this.r = renderer; this.seg = seg; this.n = seg + 1; this.size = size;
    this.per = Math.floor(size / this.n); this.cap = this.per * this.per;
    const fl = renderer.extensions.has('EXT_color_buffer_float');
    const opt = { format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
    this.A = new THREE.WebGLRenderTarget(size, size, { ...opt, type: fl ? THREE.FloatType : THREE.HalfFloatType });
    this.B = new THREE.WebGLRenderTarget(size, size, { ...opt, type: THREE.HalfFloatType });
    for (const t of [this.A, this.B]) t.scissorTest = true;
    this.free = []; for (let i = this.cap - 1; i >= 0; i--) this.free.push(i);
    this.owner = new Array(this.cap).fill(null);
    this.scene = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.frame = 0;
  }
  origin(slot) { return [(slot % this.per) * this.n, Math.floor(slot / this.per) * this.n]; }
  alloc(node) {
    let s = this.free.pop();
    if (s === undefined) { // evict the least recently visited unpinned node
      let best = -1;
      for (let k = 0; k < this.cap; k++) { this.hand = ((this.hand || 0) + 1) % this.cap; const o = this.owner[this.hand]; if (o && !o.pin && o.seen < this.frame - 20) { best = this.hand; break; } }
      if (best < 0) return -1;
      this.owner[best].slot = -1; s = best;
    }
    this.owner[s] = node; node.slot = s; return s;
  }
  bake(mats, node) {
    if (this.alloc(node) < 0) return false;
    const [sx, sy] = this.origin(node.slot), F = FACES[node.face], r = this.r;
    const ac = r.autoClear; r.autoClear = false;
    for (const [rt, m] of [[this.A, mats.a], [this.B, mats.b]]) {
      const u = m.uniforms; u.uN.value.copy(F.n); u.uA.value.copy(F.a); u.uB.value.copy(F.b); u.uPatch.value.set(node.u0, node.v0, node.size, 0); u.uSlot.value.set(sx, sy);
      this.quad.material = m; rt.viewport.set(sx, sy, this.n, this.n); rt.scissor.set(sx, sy, this.n, this.n);
      r.setRenderTarget(rt); r.render(this.scene, this.cam);
    }
    r.setRenderTarget(null); r.autoClear = ac;
    return true;
  }
}

function bakeMat(pt, seg, R, mask) {
  return new THREE.ShaderMaterial({
    defines: { PT: pt, SEG: seg.toFixed(1), LOCT: 4, ...(mask ? { MASK: 1 } : {}) },
    uniforms: { uN: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uPatch: { value: new THREE.Vector4() }, uSlot: { value: new THREE.Vector2() }, uR: { value: R } },
    depthTest: false, depthWrite: false,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform vec3 uN; uniform vec3 uA; uniform vec3 uB; uniform vec4 uPatch; uniform vec2 uSlot; uniform float uR;
      ${GLSL_NOISE}
      ${GLSL_HEIGHT}
      vec3 cp(vec2 fc){ return uN + uA*fc.x + uB*fc.y; }
      void main(){
        vec2 ij = floor(gl_FragCoord.xy) - uSlot;
        vec2 fc = uPatch.xy + ij/SEG*uPatch.z;
        gFW = uR*0.7854*uPatch.z/SEG;
        vec3 d = sph(cp(fc)); float h = HT(d); if(h != h) h = 0.0;
        #ifdef MASK
          gl_FragColor = gM;
        #else
          float e = uPatch.z/SEG;
          vec3 d1 = sph(cp(fc+vec2(e,0.0))), d2 = sph(cp(fc+vec2(0.0,e)));
          vec3 p = d*(uR+h), p1 = d1*(uR+HT(d1)), p2 = d2*(uR+HT(d2));
          vec3 cr = cross(p1-p, p2-p); vec3 n = dot(cr,cr) > 1e-12 ? normalize(cr) : d; if(dot(n,d) < 0.0) n = -n;
          gl_FragColor = vec4(h, n);
        #endif
      }`
  });
}

const VS = (water) => /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aPatch; attribute vec2 aSlot;
uniform sampler2D uAtA; uniform sampler2D uAtB; uniform float uR; uniform float uTime;
varying vec3 vDir; varying float vH; varying vec3 vNW; varying vec3 vDW; varying vec4 vM; varying vec3 vW; varying float vSea;
${GLSL_FACES}
vec3 sph(vec3 c){ vec3 q = c*c;
  return normalize(vec3(c.x*sqrt(max(0.0,1.0-q.y*0.5-q.z*0.5+q.y*q.z/3.0)), c.y*sqrt(max(0.0,1.0-q.z*0.5-q.x*0.5+q.z*q.x/3.0)), c.z*sqrt(max(0.0,1.0-q.x*0.5-q.y*0.5+q.x*q.y/3.0)))); }
${water ? `float WV(vec3 d, float t){
  vec3 p = d*4200.0;
  float w = sin(dot(p,vec3(0.6,0.0,0.8))/70.0 - t*0.9)*3.5 + sin(dot(p,vec3(-0.3,0.2,0.93))/38.0 - t*1.3)*1.6 + sin(dot(p,vec3(0.8,0.5,-0.33))/17.0 - t*2.1)*0.5;
  float ph = dot(p,vec3(0.0,0.6,0.8))/1300.0 - t*0.06; ph = mod(ph + 3.14159265, 6.2831853) - 3.14159265;
  float k = ph < 0.0 ? ph/0.05 : ph/0.11;
  return w + exp(-k*k)*42.0; }` : ''}
void main(){
  int f = int(aPatch.w + 0.5);
  vec3 N0 = FN[f], A0 = FA[f], B0 = FB[f];
  vec2 ij = floor(position.xy*SEG + 0.5);
  vec2 fc = aPatch.xy + ij/SEG*aPatch.z;
  vec3 d = sph(N0 + A0*fc.x + B0*fc.y);
  vec4 ta = texelFetch(uAtA, ivec2(aSlot + ij), 0);
  float h = ta.x; vec3 n = ta.yzw;
${water ? `
  vSea = ta.x;
  h = WV(d, uTime);
  float e = aPatch.z/SEG;
  vec3 d1 = sph(N0 + A0*(fc.x+e) + B0*fc.y), d2 = sph(N0 + A0*fc.x + B0*(fc.y+e));
  vec3 q0 = d*(uR+h), q1 = d1*(uR+WV(d1,uTime)), q2 = d2*(uR+WV(d2,uTime));
  n = normalize(cross(q1-q0, q2-q0)); if(dot(n,d) < 0.0) n = -n;
  vM = vec4(h, 0.0, 0.0, 0.0);
` : `
  vSea = 0.0; vM = texelFetch(uAtB, ivec2(aSlot + ij), 0);
`}
  vDir = d; vH = h;
  vec3 p = d*(uR + h);
  if(position.z > 0.5) p -= d*(uR*0.7854*aPatch.z*0.04 + 3.0);
  vec4 wp = modelMatrix*vec4(p, 1.0);
  vW = wp.xyz; vNW = normalize(mat3(modelMatrix)*n); vDW = normalize(mat3(modelMatrix)*d);
  gl_Position = projectionMatrix*viewMatrix*wp;
  #include <logdepthbuf_vertex>
}`;

const FOG = /* glsl */`
  { vec3 rd = normalize(vW); float tf = length(vW);
    vec3 oc = -uPC; float b = dot(oc, rd); float cc = dot(oc,oc) - uRa*uRa; float hh = b*b - cc; float t0 = 0.0;
    if(hh > 0.0) t0 = max(-b - sqrt(hh), 0.0);
    float seg = max(tf - t0, 0.0);
    float camAlt = min(length(uPC) - uR, uRa - uR);
    float dens = exp(-max(0.5*(camAlt + max(vH,0.0)), 0.0)/uH);
    float fogT = 1.0 - exp(-seg*uFogK*dens);
    float fd = smoothstep(-0.25, 0.3, dot(D, L));
    vec3 fc = uFog*(0.04 + 0.9*fd);
    col = mix(col, fc, fogT); }
`;

const FS = (water, low) => /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSunW; uniform vec3 uSunCol; uniform float uR; uniform float uRa; uniform vec3 uPC; uniform vec3 uFog; uniform float uFogK; uniform float uH; uniform float uTime;
varying vec3 vDir; varying float vH; varying vec3 vNW; varying vec3 vDW; varying vec4 vM; varying vec3 vW; varying float vSea;
${GLSL_NOISE}
void main(){
  #include <logdepthbuf_fragment>
  vec3 N = normalize(vNW); vec3 D = normalize(vDW); vec3 L = uSunW; vec3 V = normalize(-vW);
  float slope = clamp(1.0 - dot(N, D), 0.0, 1.0);
  float day = smoothstep(-0.12, 0.18, dot(D, L));
  vec3 p = normalize(vDir)*uR;
  float dist = length(vW);
  vec3 col;
${water ? `
  float depth = max(-vSea, 0.0);
  float near = 1.0 - smoothstep(60.0, 900.0, dist);
  if(near > 0.0){ vec3 q = p/6.0 + vec3(uTime*0.35, 0.0, uTime*0.2);
    vec3 pn = vec3(gn(q), gn(q+7.1), gn(q+13.7))*0.24*near; N = normalize(N + pn - D*dot(pn, D)); }
  float ndl = max(dot(N, L), 0.0);
  vec3 wc = mix(vec3(0.04,0.34,0.38), vec3(0.008,0.045,0.09), smoothstep(0.0, 70.0, depth));
  float fr = 0.02 + 0.98*pow(clamp(1.0-max(dot(N,V),0.0),0.0,1.0), 5.0);
  vec3 sky = uFog*(0.06 + 0.95*day);
  vec3 Rv = reflect(-V, N);
  float sp = pow(max(dot(Rv, L), 0.0), 220.0)*day;
  col = wc*(uSunCol*ndl*day*0.35 + uFog*0.12*day + 0.01);
  col = mix(col, sky, fr*0.85) + uSunCol*sp*3.0;
  float foam = (1.0-smoothstep(0.0,2.2, depth)) + smoothstep(26.0, 40.0, vM.x)*0.9 + smoothstep(4.2, 5.6, vM.x)*0.35;
  foam *= smoothstep(0.1, 0.6, gn(p/2.5 + uTime*0.2)*0.5+0.5);
  col = mix(col, vec3(0.85,0.9,0.95)*(0.08 + 0.9*day*ndl + 0.05), clamp(foam,0.0,0.9));
` : `
  vec3 alb = vec3(0.5); vec3 emi = vec3(0.0); float spec = 0.0; float shin = 16.0;
  ${GLSL_SHADE}
  ${low ? '' : `{ float bs = PT == 1 ? 0.0 : (PT == 4 ? 0.3 : (PT == 0 ? 0.24 : 0.13));
    bs *= 1.0 - smoothstep(20.0, 220.0, dist);
    if(bs > 0.0){ vec3 bq = p/2.3; vec3 bmp = vec3(gn(bq), gn(bq+11.0), gn(bq+23.0))*bs; N = normalize(N + bmp - D*dot(bmp, D)); } }`}
  float ndl = max(dot(N, L), 0.0);
  vec3 amb = uFog*(0.05 + 0.2*day) + vec3(0.01,0.012,0.018);
  col = alb*(uSunCol*ndl*day + amb);
  if(spec > 0.0){ vec3 Hh = normalize(L+V); col += uSunCol*spec*pow(max(dot(N,Hh),0.0), shin)*day*0.5; }
  col += emi;
`}
  ${FOG}
  gl_FragColor = vec4(min(col, vec3(30.0)), 1.0);
}`;

const gridCache = {};
function gridGeo(seg) {
  if (gridCache[seg]) return gridCache[seg];
  const n = seg + 3, pos = new Float32Array(n * n * 3), idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = (j * n + i) * 3;
    pos[k] = Math.min(1, Math.max(0, (i - 1) / seg)); pos[k + 1] = Math.min(1, Math.max(0, (j - 1) / seg)); pos[k + 2] = (i === 0 || j === 0 || i === n - 1 || j === n - 1) ? 1 : 0;
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  return (gridCache[seg] = g);
}

export class Terrain {
  constructor(planet, group, shared, opts) {
    this.p = planet; this.group = group; this.atlas = opts.atlas; this.seg = opts.seg; this.split = opts.split; this.budget = opts.budget;
    const defs = { PT: planet.pt, SEG: opts.seg.toFixed(1), LOCT: opts.loct };
    this.bm = { a: bakeMat(planet.pt, opts.seg, planet.R, false), b: bakeMat(planet.pt, opts.seg, planet.R, true) };
    const uni = Object.assign({}, shared, { uAtA: { value: this.atlas.A.texture }, uAtB: { value: this.atlas.B.texture } });
    const base = gridGeo(opts.seg); const MAX = 2400; this.MAX = MAX;
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position);
    this.aPatch = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.aSlot = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
    this.aPatch.setUsage(THREE.DynamicDrawUsage); this.aSlot.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPatch', this.aPatch); g.setAttribute('aSlot', this.aSlot); g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: uni, defines: defs, vertexShader: VS(false), fragmentShader: FS(false, opts.low) }));
    this.mesh.frustumCulled = false; group.add(this.mesh);
    if (planet.water) { this.wmesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: uni, defines: defs, vertexShader: VS(true), fragmentShader: FS(true, opts.low) })); this.wmesh.frustumCulled = false; group.add(this.wmesh); }
    this.nodes = new Map(); this.queue = new Map();
    const arc0 = planet.R * Math.PI / 2;
    this.maxLevel = Math.max(3, Math.ceil(Math.log2(arc0 / (opts.seg * opts.minSpacing))));
    this.tmp = new THREE.Vector3(); this.frustum = new THREE.Frustum(); this.sph = new THREE.Sphere(); this.pm = new THREE.Matrix4();
    this.leafCount = 0; this.baked = 0;
    for (let f = 0; f < 6; f++) { const n = this.node(f, 0, 0, 0); n.pin = true; this.atlas.bake(this.bm, n); }
  }
  node(face, level, ix, iy) {
    const key = face * 1e9 + level * 1e7 + iy * 4096 + ix;
    let n = this.nodes.get(key); if (n) return n;
    const F = FACES[face], size = 2 / (1 << level), u0 = -1 + ix * size, v0 = -1 + iy * size, P = this.p;
    const d = sphJS(F.n.x + F.a.x * (u0 + size / 2) + F.b.x * (v0 + size / 2), F.n.y + F.a.y * (u0 + size / 2) + F.b.y * (v0 + size / 2), F.n.z + F.a.z * (u0 + size / 2) + F.b.z * (v0 + size / 2), new THREE.Vector3());
    const hc = P.H(d.x, d.y, d.z);
    const arc = P.R * (Math.PI / 2) / (1 << level);
    let hlo = Math.max(P.hMin, hc - arc * 0.45 - 160), hhi = Math.min(P.hMax, hc + arc * 0.45 + 160);
    if (P.water) { hlo = Math.min(hlo, -45); hhi = Math.max(hhi, 45); }
    n = { key, face, level, ix, iy, u0, v0, size, dir: d, arc, hc, center: d.clone().multiplyScalar(P.R + hc), hlo, hhi, ang: (Math.PI / 4) / (1 << level) * 1.5, slot: -1, seen: 0, pin: false };
    this.nodes.set(key, n); return n;
  }
  update(camLocal, camera) {
    const P = this.p, A = this.atlas, leaves = [];
    const dc = camLocal.length(), cdir = this.tmp.copy(camLocal).divideScalar(dc || 1);
    const rmin = P.R + P.hMin; const horizon = dc > rmin ? Math.acos(Math.min(1, rmin / dc)) + Math.acos(P.R / (P.R + P.hMax)) : 10;
    const visit = (n) => {
      n.seen = A.frame;
      if (dc > P.R + P.hMax * 0.5) { const ang = Math.acos(Math.max(-1, Math.min(1, n.dir.dot(cdir)))); if (ang - n.ang > horizon) return; }
      const dx = camLocal.x - n.center.x, dy = camLocal.y - n.center.y, dz = camLocal.z - n.center.z; const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (n.level < this.maxLevel && dist < n.arc * this.split) {
        const l = n.level + 1, x = n.ix * 2, y = n.iy * 2;
        const ch = [this.node(n.face, l, x, y), this.node(n.face, l, x + 1, y), this.node(n.face, l, x, y + 1), this.node(n.face, l, x + 1, y + 1)];
        let ready = true;
        for (const c of ch) if (c.slot < 0) { ready = false; const pr = dist / n.arc; const q = this.queue.get(c.key); if (!q || q.pr > pr) this.queue.set(c.key, { n: c, pr }); }
        if (ready) { for (const c of ch) visit(c); return; }
      }
      leaves.push(n);
    };
    for (let f = 0; f < 6; f++) visit(this.node(f, 0, 0, 0));
    // bake the most urgent pending nodes, a few per frame
    if (this.queue.size) {
      const list = [...this.queue.values()].sort((a, b) => a.pr - b.pr); let k = 0; const budget = Math.min(this.budget * 5, this.budget + Math.ceil(list.length * 0.35));
      for (const q of list) { if (k >= budget) break; this.queue.delete(q.n.key); if (q.n.slot >= 0) continue; if (A.bake(this.bm, q.n)) { k++; this.baked++; } }
      if (this.queue.size > 600) this.queue.clear();
    }
    // frustum cull and write instances
    this.group.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const ap = this.aPatch.array, as = this.aSlot.array; let c = 0;
    for (const n of leaves) {
      if (c >= this.MAX) break;
      this.sph.center.copy(n.dir).multiplyScalar(P.R + (n.hlo + n.hhi) / 2); this.sph.radius = n.arc * 0.8 + (n.hhi - n.hlo) / 2;
      this.sph.applyMatrix4(this.group.matrixWorld);
      if (!this.frustum.intersectsSphere(this.sph)) continue;
      const [sx, sy] = A.origin(n.slot);
      ap[c * 4] = n.u0; ap[c * 4 + 1] = n.v0; ap[c * 4 + 2] = n.size; ap[c * 4 + 3] = n.face; as[c * 2] = sx; as[c * 2 + 1] = sy; c++;
    }
    this.geo.instanceCount = c; this.aPatch.needsUpdate = true; this.aSlot.needsUpdate = true;
    this.mesh.visible = c > 0; if (this.wmesh) this.wmesh.visible = c > 0;
    this.leafCount = c;
  }
}
