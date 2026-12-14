import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* The solar galleon «Астролябия» (ported from the ship walk-through). Ship-local space: forward is -Z, main deck at y=0. */
export function buildGalleon(env) {
const ship = new THREE.Group();
const SUN = new THREE.Vector3(0.55, 0.72, 0.42).normalize();
const NOISE = `
float hash3(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.0-2.0*f);
return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 p){float s=0.0,a=0.5;for(int i=0;i<6;i++){s+=a*noise3(p);p=p*2.03+vec3(3.1,1.7,5.3);a*=0.5;}return s;}
`;
let rnd = (() => { let a = 20261213; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
const R = (a, b) => a + (b - a) * rnd();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
/* ================= textures ================= */
function ctex(w, h, draw, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep[0], rep[1]); t.anisotropy = 8;
  return t;
}
const rgb = (c) => `rgb(${c.map(v => clamp(Math.round(v), 0, 255)).join(',')})`;
function planks(g, W, H, { n = 16, base = [150, 100, 60], vertical = false, seam = 'rgba(25,12,5,.7)', joints = true, grain = 14, spread = 18 }) {
  g.save();
  let w = W, h = H;
  if (vertical) { g.translate(W, 0); g.rotate(Math.PI / 2); w = H; h = W; }
  const ph = h / n;
  for (let i = 0; i < n; i++) {
    const y = i * ph; let x = -R(0, w * 0.5);
    while (x < w) {
      const len = joints ? R(w * 0.35, w * 0.75) : w * 2;
      const v = R(-spread, spread);
      g.fillStyle = rgb(base.map(k => k + v + R(-5, 5))); g.fillRect(x, y, len, ph);
      for (let k = 0; k < grain; k++) {
        g.strokeStyle = `rgba(45,25,10,${R(0.04, 0.16)})`; g.lineWidth = R(0.6, 2.2);
        g.beginPath(); const yy = y + R(1, ph - 1); const f = R(0.01, 0.03), a = R(0.5, 2.5), ph0 = R(0, 6);
        g.moveTo(x, yy); for (let s = 0; s <= len; s += 16) g.lineTo(x + s, yy + Math.sin(s * f + ph0) * a); g.stroke();
      }
      if (joints && x > 0) {
        g.fillStyle = seam; g.fillRect(x, y, 2, ph);
        g.fillStyle = 'rgba(25,15,8,.85)'; g.beginPath(); g.arc(x + 7, y + ph * 0.3, 1.8, 0, 7); g.arc(x + 7, y + ph * 0.7, 1.8, 0, 7); g.fill();
      }
      x += len;
    }
    g.fillStyle = seam; g.fillRect(0, y, w, 2);
  }
  g.restore();
}
const T = {};
T.deck = ctex(1024, 1024, (g, w, h) => planks(g, w, h, { n: 18, base: [176, 128, 82], vertical: true }), [0.25, 0.25]);
T.hull = ctex(1024, 1024, (g, w, h) => planks(g, w, h, { n: 14, base: [200, 194, 186], spread: 16, grain: 10 }), [1, 1]);
T.wood = ctex(512, 512, (g, w, h) => planks(g, w, h, { n: 4, base: [150, 104, 68], joints: false, seam: 'rgba(40,20,8,.25)', grain: 26 }), [0.5, 0.5]);
T.crate = ctex(512, 512, (g, w, h) => {
  planks(g, w, h, { n: 5, base: [178, 136, 88], joints: false, seam: 'rgba(40,20,8,.55)', grain: 18 });
  g.fillStyle = 'rgb(120,82,48)'; g.fillRect(0, 0, w, 44); g.fillRect(0, h - 44, w, 44); g.fillRect(0, 0, 44, h); g.fillRect(w - 44, 0, 44, h);
  g.strokeStyle = 'rgba(30,15,5,.7)'; g.lineWidth = 3; g.strokeRect(44, 44, w - 88, h - 88); g.strokeRect(2, 2, w - 4, h - 4);
  g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); g.fillStyle = 'rgb(128,88,52)'; g.fillRect(-w * 0.62, -20, w * 1.24, 40); g.strokeRect(-w * 0.62, -20, w * 1.24, 40); g.restore();
  g.strokeStyle = 'rgba(40,20,10,.55)'; g.lineWidth = 6; g.beginPath(); g.arc(w * 0.3, h * 0.72, 34, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(w * 0.3 - 46, h * 0.72); g.lineTo(w * 0.3 + 46, h * 0.72); g.moveTo(w * 0.3, h * 0.72 - 46); g.lineTo(w * 0.3, h * 0.72 + 46); g.stroke();
  for (const [x, y] of [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]]) { g.fillStyle = 'rgb(60,50,40)'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
});
T.barrel = ctex(512, 512, (g, w, h) => {
  planks(g, w, h, { n: 14, base: [150, 98, 58], vertical: true, joints: false, seam: 'rgba(30,14,5,.8)', grain: 8 });
  for (const v of [0.1, 0.27, 0.73, 0.9]) { g.fillStyle = 'rgb(58,52,48)'; g.fillRect(0, h * v - 13, w, 26); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, h * v - 13, w, 4); for (let x = 10; x < w; x += 37) { g.fillStyle = 'rgb(30,26,24)'; g.beginPath(); g.arc(x, h * v, 3, 0, 7); g.fill(); } }
});
function drawChart(g, w, h, globe) {
  g.fillStyle = globe ? '#1d2a44' : '#dcc699'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { const x = R(0, w), y = R(0, h), r = R(20, 150); const gr = g.createRadialGradient(x, y, 0, x, y, r); const c = globe ? '90,120,170' : '125,82,40'; gr.addColorStop(0, `rgba(${c},${R(0.03, 0.12)})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  const ink = globe ? 'rgba(240,215,160,' : 'rgba(60,32,14,';
  g.strokeStyle = ink + '.22)'; g.lineWidth = 1.2;
  for (let x = 0; x <= w; x += w / 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y <= h; y += h / 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  const stars = []; for (let i = 0; i < (globe ? 260 : 160); i++) { const s = { x: R(0, w), y: R(0, h), r: R(0.8, 3.2) }; stars.push(s); g.fillStyle = ink + R(0.5, 0.95) + ')'; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill(); }
  g.strokeStyle = ink + '.55)'; g.lineWidth = 1.4;
  for (let c = 0; c < 9; c++) { let a = stars[Math.floor(R(0, stars.length))]; g.beginPath(); g.moveTo(a.x, a.y); for (let k = 0; k < 4; k++) { let best = null, bd = 1e9; for (const s of stars) { const d = Math.hypot(s.x - a.x, s.y - a.y); if (d > 30 && d < bd && d < 160) { bd = d; best = s; } } if (!best) break; g.lineTo(best.x, best.y); a = best; } g.stroke(); }
  if (globe) return;
  g.strokeStyle = 'rgba(150,30,20,.85)'; g.lineWidth = 4; g.setLineDash([14, 10]); g.beginPath(); g.moveTo(w * 0.1, h * 0.8); g.bezierCurveTo(w * 0.35, h * 0.95, w * 0.45, h * 0.3, w * 0.78, h * 0.32); g.stroke(); g.setLineDash([]);
  g.strokeStyle = 'rgba(60,32,14,.8)'; g.lineWidth = 3; g.beginPath(); g.ellipse(w * 0.3, h * 0.36, 70, 22, -0.3, 0, 7); g.stroke(); g.beginPath(); g.arc(w * 0.3, h * 0.36, 34, 0, 7); g.fillStyle = 'rgba(160,110,60,.5)'; g.fill(); g.stroke();
  g.beginPath(); for (let a = 0; a < 18; a += 0.12) { const r = 4 + a * 4.2; g.lineTo(w * 0.8 + Math.cos(a) * r, h * 0.3 + Math.sin(a) * r * 0.6); } g.stroke();
  g.fillStyle = 'rgba(10,5,2,.9)'; g.beginPath(); g.arc(w * 0.8, h * 0.3, 9, 0, 7); g.fill();
  g.fillStyle = 'rgba(55,28,12,.92)'; g.font = 'italic 30px Georgia, serif';
  g.fillText('Кольцевой гигант Мирта', w * 0.18, h * 0.24); g.fillText('Пасть Безмолвия', w * 0.66, h * 0.18);
  g.font = 'italic 22px Georgia, serif'; g.fillText('Пояс Арго', w * 0.12, h * 0.62); g.fillText('туманность Сирин', w * 0.55, h * 0.72); g.fillText('гавань Ветлуга', w * 0.06, h * 0.86);
  const cx = w * 0.86, cy = h * 0.8; g.strokeStyle = 'rgba(60,32,14,.75)'; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, 60, 0, 7); g.stroke(); g.beginPath(); g.arc(cx, cy, 46, 0, 7); g.stroke();
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, L = k % 2 ? 46 : 78; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L); g.stroke(); }
  g.font = 'bold 22px Georgia, serif'; g.fillText('С', cx - 7, cy - 84);
  const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72); vg.addColorStop(0, 'rgba(70,35,10,0)'); vg.addColorStop(1, 'rgba(70,35,10,.8)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
}
T.chart = ctex(1024, 768, (g, w, h) => drawChart(g, w, h, false));
T.globe = ctex(1024, 512, (g, w, h) => drawChart(g, w, h, true));
T.rug = ctex(512, 768, (g, w, h) => {
  g.fillStyle = '#5e1519'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d4a85a'; g.lineWidth = 10; g.strokeRect(24, 24, w - 48, h - 48);
  g.strokeStyle = '#1f3b4a'; g.lineWidth = 18; g.strokeRect(52, 52, w - 104, h - 104);
  g.fillStyle = '#d4a85a'; for (let y = 52; y < h - 52; y += 28) { g.beginPath(); g.arc(52, y, 5, 0, 7); g.arc(w - 52, y, 5, 0, 7); g.fill(); }
  g.save(); g.translate(w / 2, h / 2);
  for (let k = 5; k > 0; k--) { g.fillStyle = k % 2 ? '#1f3b4a' : '#a33a2a'; g.beginPath(); g.moveTo(0, -k * 52); g.lineTo(k * 38, 0); g.lineTo(0, k * 52); g.lineTo(-k * 38, 0); g.closePath(); g.fill(); }
  g.fillStyle = '#e8c47a'; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fill(); g.restore();
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${R(0, 0.08)})`; g.fillRect(R(0, w), R(0, h), 2, 2); }
});
T.paint = ctex(512, 384, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0c0a22'); gr.addColorStop(1, '#2a0f2e'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) { const x = R(0, w), y = R(0, h), r = R(30, 140); const q = g.createRadialGradient(x, y, 0, x, y, r); const c = [[80, 40, 120], [20, 90, 120], [140, 60, 30]][i % 3]; q.addColorStop(0, `rgba(${c},.35)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(255,240,220,${R(0.3, 1)})`; g.fillRect(R(0, w), R(0, h), R(1, 2.5), R(1, 2.5)); }
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#c99a5c'; g.beginPath(); g.arc(w * 0.68, h * 0.42, 60, 0, 7); g.fill();
  g.strokeStyle = 'rgba(230,200,150,.8)'; g.lineWidth = 7; g.beginPath(); g.ellipse(w * 0.68, h * 0.42, 120, 26, -0.25, 0, 7); g.stroke();
  g.fillStyle = '#120c10'; g.beginPath(); g.moveTo(w * 0.12, h * 0.78); g.lineTo(w * 0.42, h * 0.78); g.lineTo(w * 0.38, h * 0.86); g.lineTo(w * 0.15, h * 0.86); g.fill();
  g.fillStyle = 'rgba(255,200,110,.85)'; g.beginPath(); g.moveTo(w * 0.27, h * 0.5); g.lineTo(w * 0.36, h * 0.74); g.lineTo(w * 0.27, h * 0.76); g.fill(); g.beginPath(); g.moveTo(w * 0.2, h * 0.56); g.lineTo(w * 0.25, h * 0.75); g.lineTo(w * 0.18, h * 0.76); g.fill();
});
T.gauge = ctex(256, 256, (g, w) => {
  g.fillStyle = '#e9dfc8'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
  g.strokeStyle = '#2a1e14'; g.lineWidth = 3; for (let k = 0; k <= 20; k++) { const a = Math.PI * 0.75 + k / 20 * Math.PI * 1.5; const r0 = k % 5 ? 96 : 84; g.beginPath(); g.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); g.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); g.stroke(); }
  g.strokeStyle = '#a3261c'; g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 104, Math.PI * 1.95, Math.PI * 2.25); g.stroke();
  g.strokeStyle = '#1a120c'; g.lineWidth = 5; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(-0.6) * 92, 128 + Math.sin(-0.6) * 92); g.stroke();
  g.fillStyle = '#1a120c'; g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fill();
});
T.name = ctex(1024, 160, (g, w, h) => {
  g.fillStyle = '#2b160d'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d9a64e'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
  const gr = g.createLinearGradient(0, 30, 0, 130); gr.addColorStop(0, '#ffe2a0'); gr.addColorStop(1, '#b07a2a');
  g.fillStyle = gr; g.font = 'bold 96px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('АСТРОЛЯБИЯ', w / 2, h / 2 + 4);
});
for (const k of ['chart', 'globe', 'rug', 'paint', 'gauge', 'name']) T[k].wrapS = T[k].wrapT = THREE.ClampToEdgeWrapping;
T.glow = ctex(256, 256, (g) => { const q = g.createRadialGradient(128, 128, 0, 128, 128, 128); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.15, 'rgba(255,240,210,.6)'); q.addColorStop(0.45, 'rgba(255,200,140,.15)'); q.addColorStop(1, 'rgba(255,180,120,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); });

/* ================= materials ================= */
const CLAMP = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(40.0));'); };
const std = (o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ envMapIntensity: 0.35, envMap: env }, o)); m.onBeforeCompile = CLAMP; return m; };
const DS = THREE.DoubleSide;
const mats = {
  deck: std({ map: T.deck, roughness: 0.85, side: DS }),
  hullIn: std({ map: T.hull, color: 0x9a6a46, roughness: 0.85, side: THREE.BackSide, envMapIntensity: 0.2 }),
  wood: std({ map: T.wood, color: 0xd2a27a, roughness: 0.7 }),
  dark: std({ map: T.wood, color: 0x6a4630, roughness: 0.65 }),
  darkDS: std({ map: T.wood, color: 0x6a4630, roughness: 0.65, side: DS }),
  pale: std({ map: T.wood, color: 0xe8c9a2, roughness: 0.8 }),
  crate: std({ map: T.crate, roughness: 0.85 }),
  barrel: std({ map: T.barrel, roughness: 0.7 }),
  brass: std({ color: 0xd8a54e, metalness: 1, roughness: 0.3, envMapIntensity: 1.2 }),
  copper: std({ color: 0xc0683c, metalness: 1, roughness: 0.38, envMapIntensity: 1.1 }),
  iron: std({ color: 0x2e2d32, metalness: 0.8, roughness: 0.45, envMapIntensity: 0.8 }),
  rope: std({ color: 0x8e6c45, roughness: 1 }),
  cloth: std({ color: 0xcdb78c, roughness: 1, side: DS }),
  sack: std({ color: 0xa88c5c, roughness: 1 }),
  red: std({ color: 0x7c1b22, roughness: 0.9 }),
  redDS: std({ color: 0x6a141b, roughness: 0.9, side: DS }),
  linen: std({ color: 0xe6dcc6, roughness: 0.95 }),
  leather: std({ color: 0x4e2617, roughness: 0.55 }),
  glass: std({ color: 0xa8c8ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: DS, emissive: 0xffa860, emissiveIntensity: 0.04, envMapIntensity: 1.4 }),
  lamp: std({ color: 0xffdcaa, emissive: 0xffa14a, emissiveIntensity: 2.4 }),
  flame: std({ color: 0xffe2a0, emissive: 0xffb050, emissiveIntensity: 9 }),
  candle: std({ color: 0xf3ead2, roughness: 0.7 }),
  paper: std({ map: T.chart, roughness: 0.95, side: DS }),
  rug: std({ map: T.rug, roughness: 1 }),
  paint: std({ map: T.paint, roughness: 0.9, emissive: 0xffffff, emissiveMap: T.paint, emissiveIntensity: 0.08 }),
  gauge: std({ map: T.gauge, roughness: 0.5 }),
  name: std({ map: T.name, roughness: 0.5, metalness: 0.2, emissive: 0xffc070, emissiveMap: T.name, emissiveIntensity: 0.25 }),
  gold: std({ color: 0xffc94a, metalness: 1, roughness: 0.22, emissive: 0x7a4c00, emissiveIntensity: 0.7, envMapIntensity: 1.4 }),
  plate: std({ color: 0x3b3a3e, metalness: 0.85, roughness: 0.5 }),
  crystal: std({ color: 0x7ffff0, emissive: 0x22e0d0, emissiveIntensity: 3.5, roughness: 0.2 }),
  bottle: std({ color: 0x2f6b3a, roughness: 0.1, transparent: true, opacity: 0.75 }),
  b0: std({ color: 0x6e1f1f, roughness: 0.7 }), b1: std({ color: 0x1f3d5c, roughness: 0.7 }), b2: std({ color: 0x2f4a2a, roughness: 0.7 }), b3: std({ color: 0x6b4a1f, roughness: 0.7 }), b4: std({ color: 0x3a2440, roughness: 0.7 }),
  black: std({ color: 0x0b0a0c, roughness: 0.9 }),
};
const NO_SHADOW = new Set(['glass', 'lamp', 'flame', 'crystal', 'bottle', 'rug', 'paper', 'gauge', 'name', 'paint']);

/* hull outer material — colour bands by height */
const hullOut = std({ map: T.hull, roughness: 0.6, envMapIntensity: 0.5 });
hullOut.userData.sk = 'hullOut';
hullOut.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLY = position.y;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLY;').replace('#include <map_fragment>', `#include <map_fragment>
    vec3 tint = vLY > 0.62 ? vec3(0.62,0.34,0.17) : (vLY > -1.27 ? vec3(0.30,0.025,0.03) : (vLY > -5.0 ? vec3(0.27,0.12,0.055) : vec3(0.16,0.075,0.04)));
    diffuseColor.rgb *= tint * 1.5;`);
  CLAMP(sh);
};

const parts = {}; const solids = [];
function put(key, geo, m) {
  if (m) geo.applyMatrix4(m);
  if (!geo.index) { const n = geo.attributes.position.count; const a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; geo.setIndex(new THREE.BufferAttribute(a, 1)); }
  for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  geo.morphAttributes = {};
  (parts[key] || (parts[key] = [])).push(geo);
  return geo;
}
function addSolid(x0, x1, y0, y1, z0, z1) { solids.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }); }
function solidOf(g, pad = 0) { g.computeBoundingBox(); const b = g.boundingBox; addSolid(b.min.x - pad, b.max.x + pad, b.min.y, b.max.y, b.min.z - pad, b.max.z + pad); }
function boxG(w, h, d, us = 1) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / us, uv.getY(i) * dims[f][1] / us); }
  return g;
}
function box(key, w, h, d, x, y, z, ry = 0, o = {}) {
  const g = boxG(w, h, d, o.us || 1); put(key, g, M(x, y, z, o.rx || 0, ry, o.rz || 0));
  if (o.solid) solidOf(g, o.pad || 0);
  return g;
}
function cyl(key, rt, rb, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 14, o = {}) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, !!o.open); put(key, g, M(x, y, z, rx, ry, rz));
  if (o.solid) solidOf(g, o.pad || 0);
  return g;
}
const _up = V3(0, 1, 0);
function rod(key, r, a, b, seg = 6, r2) {
  const d = new THREE.Vector3().subVectors(b, a); const L = d.length();
  const g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, L, seg, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(_up, d.normalize());
  const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, _s.set(1, 1, 1));
  return put(key, g, m);
}
function tube(key, pts, r, seg = 64, rs = 6, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts, closed); return put(key, new THREE.TubeGeometry(c, seg, r, rs, closed));
}

/* ================= hull math ================= */
const Z0 = -23, Z1 = 21, LEN = Z1 - Z0, BMAX = 5.6;
const QD = 2.8, QZ = 8.5, GD = -3, HD = -6, ENG = 9.5;
const tz = (z) => (z - Z0) / LEN;
function plan(z) { let t = tz(z); if (t <= 0) return 0; if (t > 1) t = 1; if (t < 0.5) { const a = (0.5 - t) / 0.5; return BMAX * (1 - Math.pow(a, 2.2)); } const a = (t - 0.5) / 0.5; return BMAX * (1 - 0.3 * a * a); }
function keelY(z) { const t = clamp(tz(z), 0, 1); let k = -8; if (t < 0.3) k += 8.6 * Math.pow((0.3 - t) / 0.3, 1.8); if (t > 0.78) k += 1.1 * Math.pow((t - 0.78) / 0.22, 2); return k; }
function sheerY(z) { const t = clamp(tz(z), 0, 1); return 1.1 + 1.5 * Math.pow(Math.max(0, (0.14 - t) / 0.14), 2) + 2.7 * sstep(7, 9.2, z) + 0.5 * Math.pow(Math.max(0, (t - 0.9) / 0.1), 2); }
function secS(s) { if (s <= 0) return 0; if (s <= 1) return Math.pow(1 - (1 - s) * (1 - s), 0.7); return 1 - 0.08 * (s - 1); }
function hw(z, y) { if (z < Z0 || z > Z1 + 1e-6) return 0; const k = keelY(z); if (y < k) return 0; return plan(z) * secS((y - k) / Math.max(0.3, -k)); }
/* ================= hull ================= */
function buildHull() {
  const NZ = 120, Mh = 28, cols = 2 * Mh + 1, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NZ; i++) {
    const z = Z0 + LEN * (i / NZ); const k = keelY(z), sh = sheerY(z); const pts = [];
    for (let j = 0; j <= Mh; j++) { const y = k + (sh - k) * Math.pow(j / Mh, 1.35); pts.push([hw(z, y), y]); }
    const al = [0]; let acc = 0; for (let j = 1; j <= Mh; j++) { acc += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]); al.push(acc); }
    for (let c = 0; c < cols; c++) { const side = c < Mh ? 1 : -1; const j = Math.abs(Mh - c); pos.push(side * pts[j][0], pts[j][1], z); uv.push(z / 3, side * al[j] / 3); }
  }
  for (let i = 0; i < NZ; i++) for (let c = 0; c < cols - 1; c++) { const a = i * cols + c, b = (i + 1) * cols + c; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // make sure normals face outward
  const probe = (Math.round(NZ / 2)) * cols + Math.round(Mh / 2);
  if (g.attributes.normal.getX(probe) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); }
  const outer = new THREE.Mesh(g, hullOut); outer.castShadow = true; outer.receiveShadow = true; ship.add(outer);
  const inner = new THREE.Mesh(g, mats.hullIn); inner.receiveShadow = true; ship.add(inner);
}
buildHull();

function deckGeo(y, z0, z1, holes = []) {
  const N = 90, st = [], pt = [];
  for (let i = 0; i <= N; i++) { const z = z0 + (z1 - z0) * i / N; const x = Math.max(0.02, hw(z, y + 0.01) - 0.02); st.push(new THREE.Vector2(x, -z)); pt.push(new THREE.Vector2(-x, -z)); }
  const s = new THREE.Shape([...st, ...pt.reverse()]);
  for (const h of holes) { const p = new THREE.Path(); p.moveTo(h[0], -h[2]); p.lineTo(h[1], -h[2]); p.lineTo(h[1], -h[3]); p.lineTo(h[0], -h[3]); p.closePath(); s.holes.push(p); }
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g;
}
function firstZ(y, min = 0.15) { for (let z = Z0; z < Z1; z += 0.05) if (hw(z, y) > min) return z; return Z0; }
const MAIN_HATCH = [-0.9, 0.9, -7.9, -3.3], GUN_HATCH = [-0.9, 0.9, 1.8, 6.2];
put('deck', deckGeo(0, firstZ(0.01), Z1, [MAIN_HATCH]));
put('deck', deckGeo(QD, QZ, Z1));
put('deck', deckGeo(GD, firstZ(GD + 0.01, 0.25), Z1, [GUN_HATCH]));
put('deck', deckGeo(HD, firstZ(HD + 0.01, 0.35), Z1));

const floors = [
  { y: 0, inside: (x, z) => z > Z0 && z < Z1 && Math.abs(x) < hw(z, 0.02) && !(Math.abs(x) < 0.9 && z > -7.9 && z < -3.3) },
  { y: QD, inside: (x, z) => z > QZ && z < Z1 && Math.abs(x) < hw(z, QD + 0.02) },
  { y: GD, inside: (x, z) => z < Z1 && Math.abs(x) < hw(z, GD + 0.02) && !(Math.abs(x) < 0.9 && z > 1.8 && z < 6.2) },
  { y: HD, inside: (x, z) => z < Z1 && Math.abs(x) < hw(z, HD + 0.02) },
];

/* beams and ribs */
function beams(y, zA, zB, step, skip) {
  for (let z = zA; z <= zB; z += step) { if (skip && z > skip[0] && z < skip[1]) continue; const w = 2 * (hw(z, y) - 0.06); if (w < 0.6) continue; box('dark', w, 0.22, 0.24, 0, y, z); }
}
beams(-0.13, firstZ(-0.13, 0.6) + 0.4, 20.6, 1.9, [-8.2, -3.0]);
beams(GD - 0.13, firstZ(GD - 0.13, 0.6) + 0.4, 20.6, 1.9, [1.5, 6.5]);
beams(QD - 0.13, 9.4, 20.6, 1.4);
for (let z = Z0 + 3.2; z < Z1 - 0.4; z += 1.9) {
  for (const sd of [-1, 1]) {
    const k = keelY(z), y0 = Math.max(HD, k + 0.5), y1 = sheerY(z) - 0.1; if (y1 - y0 < 1) continue;
    const pts = []; for (let j = 0; j <= 10; j++) { const y = y0 + (y1 - y0) * j / 10; pts.push(V3(sd * (hw(z, y) - 0.07), y, z)); }
    tube('dark', pts, 0.07, 24, 5);
  }
}

/* transom with stern windows */
const WIN_X = [-3.0, -1.5, 0, 1.5, 3.0], WIN = { w: 1.05, y0: 0.85, y1: 2.0 };
function winPath(xc, y0, y1, w, P = THREE.Path) { const p = new P(); p.moveTo(xc - w / 2, y0); p.lineTo(xc + w / 2, y0); p.lineTo(xc + w / 2, y1); p.absarc(xc, y1, w / 2, 0, Math.PI, false); p.lineTo(xc - w / 2, y0); return p; }
{
  const z = Z1, k = keelY(z), sh = sheerY(z); const sp = [];
  for (let j = 0; j <= 50; j++) { const y = k + (sh - k) * Math.pow(j / 50, 1.2); sp.push([hw(z, y), y]); }
  const pts = [new THREE.Vector2(0, k)]; for (const [x, y] of sp) pts.push(new THREE.Vector2(x, y)); for (let j = sp.length - 1; j >= 0; j--) pts.push(new THREE.Vector2(-sp[j][0], sp[j][1]));
  const s = new THREE.Shape(pts);
  for (const xc of WIN_X) s.holes.push(winPath(xc, WIN.y0, WIN.y1, WIN.w));
  for (const xc of [-1.3, 1.3]) { const p = new THREE.Path(); p.moveTo(xc - 0.4, -1.9); p.lineTo(xc + 0.4, -1.9); p.lineTo(xc + 0.4, -1.2); p.lineTo(xc - 0.4, -1.2); p.closePath(); s.holes.push(p); }
  const g = new THREE.ShapeGeometry(s, 12); g.translate(0, 0, z); put('darkDS', g);
  const outline = pts.slice(1).map(v => V3(v.x, v.y, z + 0.04)); tube('brass', outline, 0.06, 160, 6);
  for (const xc of WIN_X) {
    const gp = new THREE.ShapeGeometry(winPath(xc, WIN.y0, WIN.y1, WIN.w, THREE.Shape), 10); gp.translate(0, 0, z - 0.01); put('glass', gp);
    box('brass', 0.05, WIN.y1 - WIN.y0 + WIN.w / 2, 0.06, xc, (WIN.y0 + WIN.y1 + WIN.w / 2) / 2, z);
    box('brass', WIN.w, 0.04, 0.06, xc, 1.45, z);
    box('brass', 0.07, WIN.y1 - WIN.y0, 0.1, xc - WIN.w / 2 - 0.03, (WIN.y0 + WIN.y1) / 2, z);
    box('brass', 0.07, WIN.y1 - WIN.y0, 0.1, xc + WIN.w / 2 + 0.03, (WIN.y0 + WIN.y1) / 2, z);
    box('brass', WIN.w + 0.14, 0.08, 0.14, xc, WIN.y0 - 0.04, z);
    put('brass', new THREE.TorusGeometry(WIN.w / 2 + 0.03, 0.04, 6, 18, Math.PI), M(xc, WIN.y1, z));
  }
  for (const xc of [-1.3, 1.3]) { const gp = new THREE.PlaneGeometry(0.8, 0.7); gp.translate(xc, -1.55, z - 0.01); put('glass', gp); box('brass', 0.9, 0.06, 0.1, xc, -1.9, z); box('brass', 0.9, 0.06, 0.1, xc, -1.2, z); }
  const ng = new THREE.PlaneGeometry(3.2, 0.5); ng.translate(0, 0.33, z + 0.02); put('name', ng);
  // stern gallery under the windows
  box('dark', 7.6, 0.12, 0.5, 0, 0.72, z + 0.25); box('brass', 7.4, 0.06, 0.06, 0, 1.2, z + 0.46);
  for (let x = -3.6; x <= 3.61; x += 0.3) cyl('brass', 0.022, 0.022, 0.42, x, 0.99, z + 0.46, 0, 0, 0, 6);
}

/* gold stripes & cap rails */
function hullLine(y, off, zA = Z0, zB = Z1) { const pts = []; for (let z = zA; z <= zB + 1e-6; z += 0.5) { const x = hw(z, y); if (x > 0.03) pts.push([x + off, z]); } return pts; }
for (const sd of [-1, 1]) {
  for (const y of [0.62, -1.27, -5.0]) { const r = y > 0 ? 0.05 : 0.04; const p = hullLine(y, r + 0.015); if (p.length > 2) tube('brass', p.map(([x, z]) => V3(sd * x, y, z)), r, 180, 5); }
  const cp = []; for (let z = Z0 + 0.4; z <= Z1; z += 0.4) { const y = sheerY(z); cp.push(V3(sd * (hw(z, y) - 0.02), y + 0.03, z)); }
  tube('brass', cp, 0.09, 220, 6);
}

/* bow ornament (astrolabe) and bowsprit */
{
  const bz = Z0 + 0.25, by = 1.55;
  put('brass', new THREE.TorusGeometry(0.95, 0.07, 8, 40), M(0, by, bz - 0.35, 0, Math.PI / 2, 0));
  put('brass', new THREE.TorusGeometry(0.7, 0.045, 8, 36), M(0, by, bz - 0.35, 0.6, Math.PI / 2, 0));
  put('brass', new THREE.TorusGeometry(0.55, 0.04, 8, 32), M(0, by, bz - 0.35, 0, 0, Math.PI / 2));
  put('gold', new THREE.SphereGeometry(0.18, 16, 12), M(0, by, bz - 0.35));
  rod('dark', 0.24, V3(0, 1.0, -20.5), V3(0, 5.9, -31.5), 10, 0.11);
  for (const t of [0.15, 0.45, 0.75]) { const p = V3(0, 1.0, -20.5).lerp(V3(0, 5.9, -31.5), t); put('brass', new THREE.TorusGeometry(0.2 - t * 0.08, 0.03, 6, 16), M(p.x, p.y, p.z, 1.12, 0, 0)); }
}

/* ================= decks: stairs, rails, bulkheads ================= */
function stairs(x0, x1, yb, yt, za, zb) {
  const n = Math.round((yt - yb) / 0.2), rise = (yt - yb) / n, run = (zb - za) / n;
  for (let i = 0; i < n; i++) {
    const top = yb + (i + 1) * rise, zs = za + i * run, ze = za + (i + 1) * run;
    box('wood', x1 - x0, 0.06, Math.abs(run) + 0.03, (x0 + x1) / 2, top - 0.03, (zs + ze) / 2);
    addSolid(x0, x1, yb, top, zs, ze);
  }
  for (const x of [x0 - 0.03, x1 + 0.03]) rod('dark', 0.06, V3(x, yb, za), V3(x, yt, zb), 4);
}
function rail(x0, z0, x1, z1, y, h = 1.0, solid = true, posts = 0.9) {
  const a = V3(x0, y + h, z0), b = V3(x1, y + h, z1); rod('wood', 0.045, a, b, 6);
  rod('wood', 0.03, V3(x0, y + h * 0.5, z0), V3(x1, y + h * 0.5, z1), 5);
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / posts));
  for (let i = 0; i <= n; i++) { const t = i / n; cyl('dark', 0.04, 0.05, h, x0 + (x1 - x0) * t, y + h / 2, z0 + (z1 - z0) * t, 0, 0, 0, 6); }
  if (solid) addSolid(Math.min(x0, x1) - 0.06, Math.max(x0, x1) + 0.06, y, y + h + 0.05, Math.min(z0, z1) - 0.06, Math.max(z0, z1) + 0.06);
}
function hatchRim(h, y, entry) {
  const [x0, x1, z0, z1] = h;
  box('dark', x1 - x0 + 0.24, 0.16, 0.12, (x0 + x1) / 2, y + 0.08, z0 - 0.06); box('dark', x1 - x0 + 0.24, 0.16, 0.12, (x0 + x1) / 2, y + 0.08, z1 + 0.06);
  box('dark', 0.12, 0.16, z1 - z0, x0 - 0.06, y + 0.08, (z0 + z1) / 2); box('dark', 0.12, 0.16, z1 - z0, x1 + 0.06, y + 0.08, (z0 + z1) / 2);
  rail(x0 - 0.08, z0, x0 - 0.08, z1, y); rail(x1 + 0.08, z0, x1 + 0.08, z1, y);
  const far = entry === 'z1' ? z0 - 0.08 : z1 + 0.08; rail(x0 - 0.08, far, x1 + 0.08, far, y);
}
stairs(-0.85, 0.85, GD, 0, -7.5, -3.3); hatchRim(MAIN_HATCH, 0, 'z1');
stairs(-0.85, 0.85, HD, GD, 6.0, 1.8); hatchRim(GUN_HATCH, GD, 'z0');
stairs(3.2, 4.3, 0, QD, 4.58, QZ); stairs(-4.3, -3.2, 0, QD, 4.58, QZ);

/* quarterdeck front balustrade */
{
  const y = QD, z = QZ + 0.05; const edge = hw(QZ, QD + 0.5) - 0.12;
  const segs = [[-edge, -4.35], [-3.15, 3.15], [4.35, edge]];
  for (const [a, b] of segs) {
    box('wood', b - a, 0.08, 0.14, (a + b) / 2, y + 1.0, z); box('dark', b - a, 0.1, 0.18, (a + b) / 2, y + 0.05, z);
    for (let x = a + 0.12; x < b - 0.05; x += 0.28) { const g = new THREE.LatheGeometry([0.03, 0.05, 0.06, 0.04, 0.035, 0.055, 0.03].map((r, i) => new THREE.Vector2(r, i * 0.15)), 8); put('pale', g, M(x, y + 0.05, z)); }
    addSolid(a - 0.05, b + 0.05, y, y + 1.1, z - 0.12, z + 0.12);
  }
  box('brass', 0.1, 0.1, 0.1, -3.15, y + 1.07, z); box('brass', 0.1, 0.1, 0.1, 3.15, y + 1.07, z);
}

/* cabin front bulkhead with door */
{
  const z = QZ; const sp = []; for (let j = 0; j <= 20; j++) { const y = QD * j / 20; sp.push([hw(z, y) - 0.02, y]); }
  const pts = [V3(-sp[0][0], 0, 0), V3(-0.7, 0, 0), V3(-0.7, 2.2, 0), V3(0.7, 2.2, 0), V3(0.7, 0, 0)].map(v => new THREE.Vector2(v.x, v.y));
  for (const [x, y] of sp) pts.push(new THREE.Vector2(x, y)); for (let j = sp.length - 1; j >= 0; j--) pts.push(new THREE.Vector2(-sp[j][0], sp[j][1]));
  const s = new THREE.Shape(pts);
  for (const xc of [-2.5, 2.5]) { const p = new THREE.Path(); p.moveTo(xc - 0.4, 1.1); p.lineTo(xc + 0.4, 1.1); p.lineTo(xc + 0.4, 1.8); p.lineTo(xc - 0.4, 1.8); p.closePath(); s.holes.push(p); }
  const g = new THREE.ShapeGeometry(s); g.translate(0, 0, z); put('darkDS', g);
  for (const xc of [-2.5, 2.5]) { const gp = new THREE.PlaneGeometry(0.8, 0.7); gp.translate(xc, 1.45, z); put('glass', gp); box('brass', 0.9, 0.05, 0.08, xc, 1.45, z); box('brass', 0.05, 0.75, 0.08, xc, 1.45, z); for (const dy of [1.08, 1.82]) box('brass', 0.92, 0.06, 0.1, xc, dy, z); }
  box('brass', 0.08, 2.25, 0.16, -0.74, 1.12, z); box('brass', 0.08, 2.25, 0.16, 0.74, 1.12, z); box('brass', 1.56, 0.1, 0.16, 0, 2.24, z);
  for (const x of [-4.2, -3.4, -1.6, 1.6, 3.4, 4.2]) box('dark', 0.12, QD, 0.08, x, QD / 2, z + 0.05);
  for (const x of [-4.2, -3.4, -1.6, 1.6, 3.4, 4.2]) box('dark', 0.12, QD, 0.08, x, QD / 2, z - 0.05);
  addSolid(-6, -0.7, 0, QD, z - 0.08, z + 0.08); addSolid(0.7, 6, 0, QD, z - 0.08, z + 0.08);
  const door = box('dark', 0.06, 2.15, 1.36, 0.74, 1.08, z + 0.72); addSolid(0.68, 0.8, 0, 2.2, z + 0.04, z + 1.42);
  put('brass', new THREE.SphereGeometry(0.05, 10, 8), M(0.8, 1.05, z + 1.3));
}

/* engine-room bulkhead in the hold */
{
  const z = ENG; const sp = []; for (let j = 0; j <= 16; j++) { const y = HD + (GD - HD) * j / 16; sp.push([hw(z, y) - 0.02, y]); }
  const pts = [V3(-sp[0][0], HD), V3(-0.75, HD), V3(-0.75, -3.85), V3(0.75, -3.85), V3(0.75, HD)].map(v => new THREE.Vector2(v.x, v.y));
  for (const [x, y] of sp) pts.push(new THREE.Vector2(x, y)); for (let j = sp.length - 1; j >= 0; j--) pts.push(new THREE.Vector2(-sp[j][0], sp[j][1]));
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts)); g.translate(0, 0, z); put('darkDS', g);
  box('copper', 0.1, 2.2, 0.16, -0.8, HD + 1.1, z); box('copper', 0.1, 2.2, 0.16, 0.8, HD + 1.1, z); box('copper', 1.7, 0.12, 0.16, 0, -3.83, z);
  addSolid(-6, -0.75, HD, GD, z - 0.08, z + 0.08); addSolid(0.75, 6, HD, GD, z - 0.08, z + 0.08);
}


/* ================= masts, yards, sails, rigging ================= */
const MASTS = [
  { z: -13, base: 0, top: 27, yards: [[9.5, 13.5], [16, 10.5], [21.5, 7]] },
  { z: -0.5, base: 0, top: 31, yards: [[10.5, 15], [18, 11.5], [24.5, 7.5]] },
  { z: 12.5, base: QD, step: GD, top: 22, yards: [[9, 10], [14.5, 7.5], [19, 5]] },
];
const sailGeos = []; const lines = []; const L2 = (a, b) => lines.push(a.x, a.y, a.z, b.x, b.y, b.z);
function sailGrid(nu, nv, fn) {
  const pos = [], uv = [], um = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; const p = fn(u, v); pos.push(p.x, p.y, p.z); uv.push(u, v); um.push(p.mu, p.mv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aM', new THREE.Float32BufferAttribute(um, 2)); g.setIndex(idx); g.computeVertexNormals();
  const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) { if (Math.hypot(nr.getX(i), nr.getY(i), nr.getZ(i)) < 1e-4) { const j = i + (nu + 1) < nr.count ? i + (nu + 1) : i - (nu + 1); const k2 = (i % (nu + 1)) > 0 ? i - 1 : i + 1; const src = Math.hypot(nr.getX(j), nr.getY(j), nr.getZ(j)) > 1e-4 ? j : k2; nr.setXYZ(i, nr.getX(src), nr.getY(src), nr.getZ(src)); } }
  sailGeos.push(g);
}
for (const m of MASTS) {
  const k = m.step !== undefined ? m.step : keelY(m.z) + 0.3, h = m.top - k;
  cyl('dark', 0.13, 0.34, h, 0, k + h / 2, m.z, 0, 0, 0, 16);
  for (let y = m.base + 1; y < m.top - 1; y += 2.6) cyl('brass', 0.3 - (y / m.top) * 0.16, 0.3 - (y / m.top) * 0.16, 0.12, 0, y, m.z, 0, 0, 0, 16);
  addSolid(-0.38, 0.38, k, m.top, m.z - 0.38, m.z + 0.38);
  // tops
  const ty = m.yards[0][0] + 1.1;
  cyl('wood', 1.25, 1.1, 0.14, 0, ty, m.z, 0, 0, 0, 20); put('brass', new THREE.TorusGeometry(1.2, 0.04, 6, 32), M(0, ty + 0.6, m.z, Math.PI / 2));
  for (let a = 0; a < 6.28; a += 0.785) cyl('dark', 0.03, 0.03, 0.6, Math.cos(a) * 1.2, ty + 0.3, m.z + Math.sin(a) * 1.2, 0, 0, 0, 5);
  put('brass', new THREE.SphereGeometry(0.22, 14, 10), M(0, m.top + 0.15, m.z));
  // yards & sails
  m.yards.forEach(([y, w], i) => {
    const z = m.z - 0.38;
    cyl('dark', 0.13, 0.07, w / 2, w / 4, y, z, 0, 0, Math.PI / 2, 10); cyl('dark', 0.07, 0.13, w / 2, -w / 4, y, z, 0, 0, Math.PI / 2, 10);
    put('brass', new THREE.SphereGeometry(0.1, 10, 8), M(w / 2, y, z)); put('brass', new THREE.SphereGeometry(0.1, 10, 8), M(-w / 2, y, z));
    const yTop = y - 0.15, yBot = i === 0 ? m.base + 3.4 : m.yards[i - 1][0] + 0.45;
    const wT = w * 0.94, wB = i === 0 ? w * 1.02 : m.yards[i - 1][1] * 0.92; const hh = yTop - yBot, depth = 0.16 * hh + 0.3;
    sailGrid(18, 12, (u, v) => { const ww = wB + (wT - wB) * v; const x = (u - 0.5) * ww; const yy = yBot + hh * v; const bz = depth * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.08 + 0.84 * v)); return { x, y: yy, z: z - 0.2 - bz, mu: x, mv: yy }; });
    L2(V3(w / 2, y, z), V3(0, y + 2.2, m.z)); L2(V3(-w / 2, y, z), V3(0, y + 2.2, m.z));
    L2(V3(w / 2, y, z), V3(Math.min(w / 2, 4.6), Math.max(m.base, 0) + 1.2, m.z + 5)); L2(V3(-w / 2, y, z), V3(-Math.min(w / 2, 4.6), Math.max(m.base, 0) + 1.2, m.z + 5));
  });
  // shrouds + ratlines
  for (const sd of [-1, 1]) {
    const top = V3(sd * 0.35, m.yards[0][0] + 0.9, m.z); const feet = [];
    for (let kx = -1; kx <= 2; kx++) { const zc = m.z + kx * 0.85; const sy = sheerY(zc); feet.push(V3(sd * (hw(zc, sy) + 0.06), sy - 0.15, zc)); }
    for (const f of feet) L2(top, f);
    for (let t = 0.06; t < 0.8; t += 0.055) for (let a = 0; a < feet.length - 1; a++) L2(V3().lerpVectors(feet[a], top, t), V3().lerpVectors(feet[a + 1], top, t));
    const top2 = V3(0, m.yards[1][0] + 0.9, m.z); for (const dz of [-0.6, 0, 0.6]) L2(top2, V3(sd * 1.15, m.yards[0][0] + 1.15, m.z + dz));
    const bz = Math.min(m.z + 7, Z1 - 0.5); L2(V3(0, m.top - 0.8, m.z), V3(sd * (hw(bz, sheerY(bz)) + 0.05), sheerY(bz), bz));
    for (let kx = -1; kx <= 2; kx++) { const zc = m.z + kx * 0.85; const sy = sheerY(zc); box('dark', 0.1, 0.5, 0.12, sd * (hw(zc, sy) + 0.07), sy - 0.35, zc); }
  }
}
/* stays */
L2(V3(0, MASTS[0].top - 0.5, -13), V3(0, 5.8, -31.3)); L2(V3(0, MASTS[0].yards[1][0] + 0.8, -13), V3(0, 4.2, -27));
L2(V3(0, MASTS[1].top - 0.5, -0.5), V3(0, MASTS[0].yards[2][0] + 0.5, -13)); L2(V3(0, MASTS[1].yards[1][0] + 0.8, -0.5), V3(0, MASTS[0].yards[0][0] + 1.1, -13));
L2(V3(0, MASTS[2].top - 0.5, 12.5), V3(0, MASTS[1].yards[1][0] + 0.5, -0.5)); L2(V3(0, MASTS[2].yards[0][0] + 1.1, 12.5), V3(0, MASTS[1].yards[0][0] - 1.5, -0.5));
/* jibs */
function triSail(A, B, C, bulge) { sailGrid(12, 12, (u, v) => { const L = V3().lerpVectors(B, A, v); const p = L.lerp(C, u * (1 - 0.0)); const s = bulge * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * (1 - u * 0.5); return { x: p.x + s, y: p.y, z: p.z, mu: p.z, mv: p.y }; }); }
triSail(V3(0, 21, -13.5), V3(0, 12.5, -13.5), V3(0, 5.6, -31), 0.9);
triSail(V3(0, 11.4, -13.5), V3(0, 5.3, -13.5), V3(0, 3.4, -24.6), 0.7);
/* side solar fins */
for (const sd of [-1, 1]) {
  const pz = 0.5, py = -0.7; const piv = V3(sd * (hw(pz, py) + 0.05), py, pz);
  const tips = [V3(sd * 10.5, 0.6, -4.5), V3(sd * 12.6, -0.4, 0.2), V3(sd * 12.2, -1.5, 5.2), V3(sd * 9.6, -2.3, 9.0)];
  for (const t of tips) rod('brass', 0.07, piv, t, 6, 0.03);
  for (let i = 0; i < tips.length - 1; i++) { const a = tips[i], b = tips[i + 1]; sailGrid(10, 8, (u, v) => { const e = V3().lerpVectors(a, b, v); const p = V3().lerpVectors(piv, e, u); p.y -= 0.35 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v); return { x: p.x, y: p.y, z: p.z, mu: p.x * sd, mv: p.z }; }); }
  put('brass', new THREE.SphereGeometry(0.28, 14, 10), M(piv.x, piv.y, piv.z));
  put('brass', new THREE.TorusGeometry(0.42, 0.06, 8, 24), M(piv.x, piv.y, piv.z, 0, Math.PI / 2, 0));
}
const sailMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: DS,
  uniforms: { uTime: { value: 0 }, uSun: { value: SUN } },
  vertexShader: `attribute vec2 aM; uniform float uTime; varying vec2 vUv; varying vec2 vM; varying vec3 vN; varying vec3 vWP;
    void main(){ vUv = uv; vM = aM; vec3 p = position;
      float w = sin(uTime*1.4 + p.y*0.45 + p.x*0.25)*0.16 + sin(uTime*2.3 + p.x*0.9)*0.05;
      p += normal*w*sin(3.14159*uv.x)*sin(3.14159*uv.y);
      vN = mat3(modelMatrix)*normal; vec4 wp = modelMatrix*vec4(p,1.0); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
  fragmentShader: `uniform float uTime; uniform vec3 uSun; varying vec2 vUv; varying vec2 vM; varying vec3 vN; varying vec3 vWP;
    float hx(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1.0,1.732))), p.x); }
    void main(){
      vec2 g = vM*0.62; vec2 r = vec2(1.0,1.732), h = r*0.5;
      vec2 a = mod(g,r)-h, b = mod(g-h,r)-h; vec2 gv = dot(a,a)<dot(b,b) ? a : b; vec2 id = g-gv;
      float e = 0.5 - hx(gv); float line = 1.0 - smoothstep(0.0,0.03,e);
      float cell = fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453);
      float hem = 1.0 - smoothstep(0.0,0.02,min(min(vUv.x,1.0-vUv.x),min(vUv.y,1.0-vUv.y)));
      float sweep = pow(0.5+0.5*sin(vM.x*0.35 - vM.y*0.25 + uTime*0.9), 6.0);
      float pulse = 0.65 + 0.35*sin(uTime*1.7 + cell*6.283);
      float nl = length(vN); vec3 N = nl > 1e-4 ? vN/nl : vec3(0.0,0.0,1.0); if(!gl_FrontFacing) N = -N;
      vec3 Vv = normalize(cameraPosition - vWP);
      float lit = 0.35 + 0.65*abs(dot(N,uSun));
      float back = pow(max(dot(-Vv,uSun),0.0),3.0);
      vec3 base = mix(vec3(0.95,0.55,0.18), vec3(1.0,0.72,0.36), cell*0.7)*0.34*lit;
      vec3 em = vec3(1.0,0.6,0.22)*(line*0.42*pulse + hem*0.75 + sweep*0.22 + back*0.3 + 0.05*cell);
      float alpha = clamp(0.5 + 0.25*line + 0.4*hem + 0.12*cell, 0.0, 0.92);
      gl_FragColor = vec4(base + em, alpha);
    }`
});
{
  const sg = mergeGeometries(sailGeos); const sails = new THREE.Mesh(sg, sailMat); sails.renderOrder = 2; ship.add(sails);
}


/* ================= prop helpers ================= */
const barrelTpl = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => new THREE.Vector2(0.36 + 0.07 * Math.sin(Math.PI * i / 8), i / 8 - 0.5)), 20);
const capTpl = new THREE.CircleGeometry(0.36, 20);
function barrel(x, y, z, s = 1, lying = false, ry = R(0, 6)) {
  const m = M(x, y + (lying ? 0.4 * s : 0.5 * s), z, lying ? Math.PI / 2 : 0, ry, 0, s, s, s);
  const g = put('barrel', barrelTpl.clone(), m);
  const c1 = capTpl.clone(); c1.rotateX(-Math.PI / 2); c1.translate(0, 0.5, 0); put('wood', c1, m);
  const c2 = capTpl.clone(); c2.rotateX(Math.PI / 2); c2.translate(0, -0.5, 0); put('wood', c2, m);
  solidOf(g, 0.02);
}
function crate(x, y, z, s = 0.9, ry = 0, solid = true) { const g = new THREE.BoxGeometry(s, s, s); put('crate', g, M(x, y + s / 2, z, 0, ry, 0)); if (solid) solidOf(g); }
function sack(x, y, z, ry = R(0, 6)) { put('sack', new THREE.SphereGeometry(0.4, 12, 9), M(x, y + 0.26, z, 0, ry, 0, 1.05, 0.68, 0.82)); put('sack', new THREE.SphereGeometry(0.12, 8, 6), M(x, y + 0.55, z, 0, 0, 0, 1, 1.2, 1)); }
function coil(x, y, z) { for (let i = 0; i < 4; i++) put('rope', new THREE.TorusGeometry(0.34 - i * 0.05, 0.05, 6, 22), M(x, y + 0.05 + i * 0.07, z, Math.PI / 2)); }
const lights = [];
function lantern(x, y, z, o = {}) {
  const s = o.scale || 1;
  cyl('brass', 0.11 * s, 0.16 * s, 0.06 * s, x, y + 0.2 * s, z); put('brass', new THREE.ConeGeometry(0.12 * s, 0.14 * s, 10), M(x, y + 0.3 * s, z));
  put('brass', new THREE.TorusGeometry(0.05 * s, 0.012 * s, 6, 12), M(x, y + 0.41 * s, z));
  cyl('brass', 0.15 * s, 0.12 * s, 0.05 * s, x, y - 0.2 * s, z);
  cyl('lamp', 0.1 * s, 0.1 * s, 0.34 * s, x, y, z, 0, 0, 0, 10);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; cyl('brass', 0.012 * s, 0.012 * s, 0.4 * s, x + Math.cos(a) * 0.13 * s, y, z + Math.sin(a) * 0.13 * s, 0, 0, 0, 4); }
  if (o.hang) cyl('iron', 0.01, 0.01, o.hang, x, y + 0.44 * s + o.hang / 2, z, 0, 0, 0, 4);
  if (o.light) { const L = new THREE.PointLight(o.color || 0xffaa55, o.light, o.dist || 9, 2); L.position.set(x, y, z); ship.add(L); lights.push({ L, base: o.light, ph: R(0, 6) }); return L; }
}
function candle(x, y, z, h = 0.16) { cyl('candle', 0.025, 0.028, h, x, y + h / 2, z, 0, 0, 0, 8); put('flame', new THREE.SphereGeometry(0.022, 8, 6), M(x, y + h + 0.03, z, 0, 0, 0, 1, 1.8, 1)); }
function chair(x, y, z, ry, cushion = true) {
  const m = new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V3(1, 1, 1));
  const add = (key, g, lm) => { g.applyMatrix4(lm); put(key, g, m); };
  add('dark', boxG(0.5, 0.06, 0.5), M(0, 0.46, 0));
  for (const [a, b] of [[-0.21, -0.21], [0.21, -0.21], [-0.21, 0.21], [0.21, 0.21]]) add('dark', new THREE.CylinderGeometry(0.025, 0.03, 0.45, 6), M(a, 0.225, b));
  add('dark', boxG(0.5, 0.62, 0.05), M(0, 0.8, 0.23)); add('brass', new THREE.SphereGeometry(0.035, 8, 6), M(0.23, 1.12, 0.23)); add('brass', new THREE.SphereGeometry(0.035, 8, 6), M(-0.23, 1.12, 0.23));
  if (cushion) add('red', boxG(0.44, 0.06, 0.44), M(0, 0.51, 0));
  const g = boxG(0.56, 1.1, 0.56); g.applyMatrix4(M(0, 0.55, 0)); g.applyMatrix4(m); solidOf(g);
}
function table(x, y, z, w, d, h = 0.78, key = 'wood') { box(key, w, 0.06, d, x, y + h, z, 0, { solid: false }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('dark', 0.035, 0.045, h, x + sx * (w / 2 - 0.08), y + h / 2, z + sz * (d / 2 - 0.08), 0, 0, 0, 8); addSolid(x - w / 2, x + w / 2, y, y + h + 0.06, z - d / 2, z + d / 2); }
function cannon(x, y, z, sd) {
  const hwv = hw(z, y + 0.7); const cx = sd * (hwv - 1.05);
  box('dark', 0.95, 0.3, 0.62, cx, y + 0.3, z); box('dark', 0.7, 0.18, 0.62, cx - sd * 0.1, y + 0.52, z);
  for (const dx of [-0.32, 0.32]) for (const dz of [-0.33, 0.33]) cyl('dark', 0.16, 0.16, 0.08, cx + dx, y + 0.16, z + dz, Math.PI / 2, 0, 0, 12);
  const prof = [[0, 0], [0.2, 0], [0.21, 0.08], [0.19, 0.12], [0.18, 0.7], [0.16, 0.74], [0.15, 1.35], [0.17, 1.4], [0.17, 1.55], [0.12, 1.56], [0.1, 1.5]].map(([r, h]) => new THREE.Vector2(r, h));
  put('iron', new THREE.LatheGeometry(prof, 14), M(cx - sd * 0.55, y + 0.68, z, 0, 0, -sd * Math.PI / 2));
  put('iron', new THREE.SphereGeometry(0.09, 8, 6), M(cx - sd * 0.62, y + 0.68, z));
  box('brass', 0.06, 0.06, 0.7, cx - sd * 0.1, y + 0.66, z);
  addSolid(cx - 0.65, cx + 0.65 + sd * 0.4, y, y + 0.9, z - 0.45, z + 0.45);
  // gun port frame on the hull
  const py = y + 0.9; const hp = hw(z, py); const dh = (hw(z + 0.2, py) - hw(z - 0.2, py)) / 0.4; const ang = Math.atan2(sd * dh, 1);
  const pm = M(sd * hp, py, z, 0, ang, 0);
  const fr = [[0.08, 0.86, 0, 0.39], [0.08, 0.86, 0, -0.39], [0.08, 0.08, 0.86, 0], [0.08, 0.08, 0.86, 0]];
  put('brass', boxG(0.14, 0.08, 0.86), new THREE.Matrix4().multiplyMatrices(pm, M(0, 0.39, 0)));
  put('brass', boxG(0.14, 0.08, 0.86), new THREE.Matrix4().multiplyMatrices(pm, M(0, -0.39, 0)));
  put('brass', boxG(0.14, 0.86, 0.08), new THREE.Matrix4().multiplyMatrices(pm, M(0, 0, 0.39)));
  put('brass', boxG(0.14, 0.86, 0.08), new THREE.Matrix4().multiplyMatrices(pm, M(0, 0, -0.39)));
  put('black', boxG(0.1, 0.72, 0.72), pm.clone());
  return fr;
}

/* ================= main deck & quarterdeck ================= */
{
  // capstan
  cyl('dark', 0.42, 0.5, 0.9, 0, 0.45, 5.6, 0, 0, 0, 16, { solid: true }); cyl('brass', 0.52, 0.52, 0.08, 0, 0.92, 5.6, 0, 0, 0, 16); cyl('dark', 0.55, 0.45, 0.16, 0, 1.02, 5.6, 0, 0, 0, 16);
  for (let a = 0; a < 6.28; a += Math.PI / 4) rod('wood', 0.035, V3(Math.cos(a) * 0.5, 1.0, 5.6 + Math.sin(a) * 0.5), V3(Math.cos(a) * 1.3, 1.0, 5.6 + Math.sin(a) * 1.3), 5);
  // deck cargo
  for (const sd of [-1, 1]) {
    barrel(sd * 3.9, 0, -10.6); barrel(sd * 3.8, 0, -9.6, 0.9); barrel(sd * 4.3, 0, -10.0, 0.85);
    crate(sd * 4.2, 0, 1.6, 0.9, 0.1); crate(sd * 4.25, 0.9, 1.6, 0.7, -0.2); crate(sd * 4.2, 0, 2.7, 0.8);
    coil(sd * 1.3, 0, -12.2); coil(sd * 1.2, 0, 1.0);
    lantern(sd * 0.45, 2.5, -13, { scale: 1.1 }); lantern(sd * 0.45, 2.5, -0.5, { scale: 1.1 });
  }
  // grating hatch forward
  box('dark', 2.0, 0.2, 1.6, 0, 0.1, -16.4, 0, { solid: true }); for (let i = -3; i <= 3; i++) box('wood', 0.06, 0.06, 1.5, i * 0.26, 0.22, -16.4); for (let i = -2; i <= 2; i++) box('wood', 1.9, 0.06, 0.06, 0, 0.24, -16.4 + i * 0.3);
  // ship's bell
  rod('dark', 0.06, V3(-0.6, 0, -11.2), V3(-0.6, 2.0, -11.2)); rod('dark', 0.06, V3(0.6, 0, -11.2), V3(0.6, 2.0, -11.2)); box('dark', 1.4, 0.14, 0.14, 0, 2.0, -11.2);
  put('brass', new THREE.LatheGeometry([[0, 0], [0.25, 0], [0.24, 0.05], [0.18, 0.2], [0.14, 0.4], [0.08, 0.45], [0, 0.45]].map(([r, h]) => new THREE.Vector2(r, h)), 16), M(0, 1.38, -11.2));
  addSolid(-0.7, 0.7, 0, 2.1, -11.35, -11.05);
  // helm
  const hz = 16.2, hy = QD + 1.15;
  box('dark', 0.32, 1.1, 0.4, 0, QD + 0.55, hz + 0.25, 0, { solid: true });
  put('dark', new THREE.TorusGeometry(0.72, 0.05, 8, 40), M(0, hy, hz)); put('brass', new THREE.TorusGeometry(0.62, 0.025, 6, 36), M(0, hy, hz));
  cyl('brass', 0.13, 0.13, 0.22, 0, hy, hz, Math.PI / 2, 0, 0, 12);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; rod('dark', 0.03, V3(0, hy, hz), V3(Math.cos(a) * 0.95, hy + Math.sin(a) * 0.95, hz), 5); put('wood', new THREE.SphereGeometry(0.05, 8, 6), M(Math.cos(a) * 0.97, hy + Math.sin(a) * 0.97, hz)); }
  // binnacle
  cyl('dark', 0.25, 0.3, 1.0, 0, QD + 0.5, 14.9, 0, 0, 0, 12, { solid: true }); put('brass', new THREE.SphereGeometry(0.28, 16, 10, 0, 6.29, 0, Math.PI / 2), M(0, QD + 1.0, 14.9));
  cyl('flame', 0.2, 0.2, 0.02, 0, QD + 1.02, 14.9, 0, 0, 0, 16);
  // stern lanterns
  lantern(0, sheerY(Z1) + 0.9, Z1 - 0.1, { scale: 2.2, light: 30, dist: 18, color: 0xffb468 }); cyl('brass', 0.05, 0.05, 0.7, 0, sheerY(Z1) + 0.25, Z1 - 0.1);
  for (const sd of [-1, 1]) { lantern(sd * 2.8, sheerY(Z1) + 0.6, Z1 - 0.1, { scale: 1.6 }); cyl('brass', 0.04, 0.04, 0.5, sd * 2.8, sheerY(Z1) + 0.1, Z1 - 0.1); }
  // telescope on quarterdeck
  for (let k = 0; k < 3; k++) { const a = k * 2.09; rod('brass', 0.02, V3(-3.2, QD + 1.1, 18.5), V3(-3.2 + Math.cos(a) * 0.45, QD, 18.5 + Math.sin(a) * 0.45), 4); }
  rod('brass', 0.07, V3(-3.2, QD + 1.1, 18.5), V3(-3.2, QD + 1.6, 17.5), 10, 0.045);
  addSolid(-3.7, -2.7, QD, QD + 1.5, 17.9, 19);
  coil(3.2, QD, 18.2); barrel(3.6, QD, 19.4, 0.85); barrel(3.0, QD, 19.7, 0.8);
}

/* ================= captain's cabin ================= */
{
  const y = 0;
  // rug
  const rg = new THREE.PlaneGeometry(3.4, 4.6); rg.rotateX(-Math.PI / 2); rg.translate(0, 0.012, 16.9); put('rug', rg);
  // desk
  const dz = 17.7;
  box('dark', 2.5, 0.07, 1.25, 0, 0.8, dz); box('leather', 2.1, 0.01, 0.95, 0, 0.84, dz);
  for (const sx of [-0.85, 0.85]) { box('dark', 0.66, 0.76, 1.12, sx, 0.38, dz); for (let k = 0; k < 3; k++) { box('wood', 0.6, 0.2, 0.02, sx, 0.15 + k * 0.23, dz - 0.57); put('brass', new THREE.SphereGeometry(0.025, 8, 6), M(sx, 0.15 + k * 0.23, dz - 0.6)); } }
  box('dark', 1.04, 0.5, 0.04, 0, 0.5, dz + 0.5);
  addSolid(-1.25, 1.25, 0, 0.88, dz - 0.62, dz + 0.62);
  const mp = new THREE.PlaneGeometry(1.0, 0.75); mp.rotateX(-Math.PI / 2); mp.rotateY(0.12); mp.translate(-0.25, 0.852, dz - 0.05); put('paper', mp);
  candle(0.9, 0.84, dz - 0.3); candle(0.98, 0.84, dz - 0.18, 0.12); cyl('brass', 0.06, 0.07, 0.02, 0.94, 0.85, dz - 0.24);
  cyl('black', 0.04, 0.05, 0.07, 0.55, 0.875, dz + 0.25); rod('linen', 0.006, V3(0.55, 0.9, dz + 0.25), V3(0.63, 1.12, dz + 0.3), 4);
  for (let k = 0; k < 3; k++) box('b' + k, 0.32, 0.06, 0.24, -0.95, 0.875 + k * 0.06, dz + 0.3, 0.2 * k);
  // sextant-astrolabe
  put('brass', new THREE.TorusGeometry(0.13, 0.012, 6, 24), M(0.55, 0.98, dz - 0.25, 0, 0.6, 0)); put('brass', new THREE.TorusGeometry(0.1, 0.01, 6, 24), M(0.55, 0.98, dz - 0.25, 1.2, 0.6, 0)); cyl('brass', 0.05, 0.07, 0.03, 0.55, 0.86, dz - 0.25);
  // captain's chair (high back)
  chair(0, 0, dz + 1.05, 0);
  box('red', 0.56, 0.8, 0.07, 0, 1.25, dz + 1.31); box('brass', 0.6, 0.05, 0.09, 0, 1.66, dz + 1.31);
  // window seat
  box('dark', 7.4, 0.42, 0.62, 0, 0.21, Z1 - 0.38, 0, { solid: true }); for (let x = -3.0; x <= 3.01; x += 1.5) box('red', 1.36, 0.12, 0.55, x, 0.48, Z1 - 0.4);
  // bed
  const bx = 3.45, bz = 14.6;
  box('dark', 1.6, 0.42, 2.3, bx, 0.21, bz, 0, { solid: true }); box('linen', 1.48, 0.2, 2.2, bx, 0.52, bz); box('red', 1.52, 0.07, 1.4, bx, 0.64, bz - 0.38); box('linen', 1.1, 0.14, 0.42, bx, 0.68, bz + 0.82);
  for (const sx of [-0.78, 0.78]) for (const sz of [-1.12, 1.12]) cyl('dark', 0.05, 0.06, 2.3, bx + sx, 1.15, bz + sz, 0, 0, 0, 8);
  box('dark', 1.64, 0.1, 2.34, bx, 2.3, bz); box('dark', 1.6, 0.9, 0.08, bx, 0.9, bz + 1.14);
  const cu = new THREE.PlaneGeometry(2.1, 1.6); cu.rotateY(Math.PI / 2); cu.translate(bx + 0.8, 1.45, bz); put('redDS', cu);
  const cu2 = new THREE.PlaneGeometry(0.6, 1.7); cu2.translate(bx - 0.5, 1.4, bz - 1.13); put('redDS', cu2);
  // chest with gold
  const cz = 12.75, cx = 3.6;
  box('dark', 1.0, 0.5, 0.62, cx, 0.25, cz, 0, { solid: true });
  for (const dx of [-0.4, 0.4]) box('brass', 0.05, 0.52, 0.64, cx + dx, 0.26, cz);
  put('dark', new THREE.CylinderGeometry(0.31, 0.31, 1.0, 16, 1, false, 0, Math.PI), M(cx, 0.5, cz - 0.31, -0.95, 0, Math.PI / 2, 1, 1, 1));
  for (let i = 0; i < 40; i++) put('gold', new THREE.CylinderGeometry(0.035, 0.035, 0.008, 10), M(cx + R(-0.42, 0.42), 0.5 + R(0, 0.06), cz + R(-0.25, 0.25), R(-0.4, 0.4), 0, R(-0.4, 0.4)));
  for (let i = 0; i < 6; i++) put('gold', new THREE.CylinderGeometry(0.035, 0.035, 0.008, 10), M(cx + R(-0.6, 0.2), 0.005, cz - 0.5 - R(0, 0.3)));
  put('crystal', new THREE.OctahedronGeometry(0.07), M(cx + 0.2, 0.58, cz));
  // bookshelf
  const sx0 = -4.38, sz0 = 14.2;
  box('dark', 0.42, 2.2, 0.05, sx0, 1.1, sz0 - 1.1); box('dark', 0.42, 2.2, 0.05, sx0, 1.1, sz0 + 1.1); box('dark', 0.04, 2.2, 2.2, sx0 - 0.2, 1.1, sz0); box('dark', 0.46, 0.06, 2.26, sx0, 2.22, sz0);
  for (let k = 0; k < 5; k++) {
    const yy = 0.1 + k * 0.45; box('dark', 0.42, 0.04, 2.2, sx0, yy, sz0);
    let z = sz0 - 1.05; while (z < sz0 + 1.0) { const t = R(0.04, 0.09), hb = R(0.24, 0.36); if (rnd() < 0.08) { z += 0.12; continue; } box('b' + Math.floor(R(0, 5)), 0.26, hb, t, sx0 + 0.02, yy + 0.02 + hb / 2, z + t / 2, 0, { rx: rnd() < 0.1 ? 0.25 : 0 }); z += t + 0.006; }
  }
  addSolid(sx0 - 0.25, sx0 + 0.25, 0, 2.25, sz0 - 1.15, sz0 + 1.15);
  // wardrobe
  box('dark', 0.6, 2.1, 1.5, -4.5, 1.05, 10.6, 0, { solid: true }); box('wood', 0.02, 1.9, 0.68, -4.19, 1.05, 10.25); box('wood', 0.02, 1.9, 0.68, -4.19, 1.05, 10.95);
  put('brass', new THREE.SphereGeometry(0.035, 8, 6), M(-4.17, 1.05, 10.55)); put('brass', new THREE.SphereGeometry(0.035, 8, 6), M(-4.17, 1.05, 10.65));
  // round table with bottle
  cyl('wood', 0.55, 0.55, 0.05, -2.2, 0.75, 11.4, 0, 0, 0, 24); cyl('dark', 0.05, 0.08, 0.72, -2.2, 0.37, 11.4, 0, 0, 0, 10); cyl('dark', 0.3, 0.32, 0.05, -2.2, 0.03, 11.4, 0, 0, 0, 16);
  addSolid(-2.75, -1.65, 0, 0.8, 10.85, 11.95);
  put('bottle', new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.075, 0.2], [0.03, 0.27], [0.022, 0.34], [0, 0.34]].map(([r, h]) => new THREE.Vector2(r, h)), 12), M(-2.1, 0.775, 11.3));
  for (const [gx, gz] of [[-2.45, 11.55], [-1.95, 11.6]]) put('brass', new THREE.LatheGeometry([[0, 0], [0.04, 0], [0.012, 0.02], [0.01, 0.08], [0.045, 0.14], [0.04, 0.15], [0.0, 0.1]].map(([r, h]) => new THREE.Vector2(r, h)), 10), M(gx, 0.775, gz));
  chair(-2.2, 0, 10.55, Math.PI); chair(-1.3, 0, 11.6, -Math.PI / 2 - 0.3);
  // chandelier
  const chz = 15.4; put('brass', new THREE.TorusGeometry(0.55, 0.03, 6, 32), M(0, 2.05, chz, Math.PI / 2)); put('brass', new THREE.TorusGeometry(0.3, 0.025, 6, 24), M(0, 2.15, chz, Math.PI / 2));
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; candle(Math.cos(a) * 0.55, 2.07, chz + Math.sin(a) * 0.55, 0.12); rod('iron', 0.006, V3(Math.cos(a) * 0.55, 2.06, chz + Math.sin(a) * 0.55), V3(0, 2.62, chz), 3); }
  const chL = new THREE.PointLight(0xffb066, 9, 12, 2); chL.position.set(0, 2.1, chz); ship.add(chL); lights.push({ L: chL, base: 9, ph: 1 });
  const dkL = new THREE.PointLight(0xffa850, 1.6, 4, 2); dkL.position.set(0.93, 1.15, dz - 0.25); ship.add(dkL); lights.push({ L: dkL, base: 1.6, ph: 2 });
  // wall art on bulkhead (cabin side)
  const pg = new THREE.PlaneGeometry(1.3, 0.95); pg.translate(-3.65, 1.55, QZ + 0.1); put('paint', pg);
  for (const [w, h, x, yy] of [[1.44, 0.07, -3.65, 2.05], [1.44, 0.07, -3.65, 1.05], [0.07, 1.0, -4.33, 1.55], [0.07, 1.0, -2.97, 1.55]]) box('brass', w, h, 0.06, x, yy, QZ + 0.1);
  const wm = new THREE.PlaneGeometry(1.2, 0.9); wm.translate(3.65, 1.5, QZ + 0.11); put('paper', wm);
  for (const [w, h, x, yy] of [[1.3, 0.05, 3.65, 1.97], [1.3, 0.05, 3.65, 1.03]]) box('dark', w, h, 0.06, x, yy, QZ + 0.1);
  // telescope by the windows
  for (let k = 0; k < 3; k++) { const a = k * 2.09 + 0.5; rod('brass', 0.015, V3(-3.5, 1.05, 19.6), V3(-3.5 + Math.cos(a) * 0.35, 0, 19.6 + Math.sin(a) * 0.35), 4); }
  rod('brass', 0.055, V3(-3.7, 1.0, 19.2), V3(-3.2, 1.45, 20.3), 10, 0.035); addSolid(-3.9, -3.1, 0, 1.4, 19.2, 20.0);
  // hanging lantern by bed
  lantern(2.3, 2.12, 13.0, { hang: 0.25, scale: 0.85, light: 3.5, dist: 6 });
}
/* globe (rotating) and holo orb */
const globe = new THREE.Group(); globe.position.set(-3.1, 0, 17.6); ship.add(globe);
{
  const gm = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 20), std({ map: T.globe, roughness: 0.5, emissive: 0xffffff, emissiveMap: T.globe, emissiveIntensity: 0.12 })); gm.position.y = 1.05; gm.rotation.z = 0.4; gm.castShadow = true; globe.add(gm); globe.userData.ball = gm;
  const ringM = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.018, 6, 40), mats.brass); ringM.position.y = 1.05; ringM.rotation.y = Math.PI / 2; ringM.rotation.x = 0.4; globe.add(ringM);
  const st = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.28, 0], [0.28, 0.04], [0.06, 0.08], [0.04, 0.4], [0.07, 0.45], [0.03, 0.68], [0, 0.68]].map(([r, h]) => new THREE.Vector2(r, h)), 16), mats.dark); globe.add(st);
  addSolid(-3.5, -2.7, 0, 1.4, 17.2, 18.0);
}
const holo = new THREE.Group(); holo.position.set(-1.0, 0.86, 17.42); ship.add(holo);
const holoMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f = pow(clamp(1.0-abs(dot(vN,vV)),0.0,1.0),2.2); float scan = 0.5+0.5*sin(vP.y*90.0 - uTime*4.0); float lat = smoothstep(0.92,1.0,abs(sin(atan(vP.z,vP.x)*6.0+uTime*0.3)));
    gl_FragColor = vec4(vec3(0.35,0.95,1.0)*(f*1.6 + 0.12*scan + lat*0.35), 1.0); }`
});
{
  cyl('brass', 0.09, 0.12, 0.06, -1.0, 0.88, 17.42, 0, 0, 0, 16);
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 32, 20), holoMat); s.position.y = 0.32; holo.add(s);
  const pg = new THREE.BufferGeometry(); const pp = []; for (let i = 0; i < 90; i++) { const r = R(0.05, 0.21), a = R(0, 6.28), b = R(-0.5, 0.5); pp.push(Math.cos(a) * r, 0.32 + b * r * 0.8, Math.sin(a) * r); } pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
  holo.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xbff6ff, size: 0.012, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  const rr = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.004, 4, 48), new THREE.MeshBasicMaterial({ color: 0x9ff0ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending })); rr.position.y = 0.32; rr.rotation.x = 1.3; holo.add(rr);
  const hl = new THREE.PointLight(0x66e8ff, 1.2, 3, 2); hl.position.y = 0.32; holo.add(hl);
}

/* ================= gun deck ================= */
{
  const y = GD;
  for (const z of [-13, -9, -5, 5, 9, 13]) for (const sd of [-1, 1]) cannon(0, y, z, sd);
  // cannonball racks
  for (const z of [-11, -7, 7, 11]) for (const sd of [-1, 1]) { const x = sd * (hw(z, y + 0.3) - 0.45); box('dark', 0.3, 0.12, 0.8, x, y + 0.06, z); for (let k = 0; k < 4; k++) put('iron', new THREE.SphereGeometry(0.09, 10, 8), M(x, y + 0.19, z - 0.3 + k * 0.2)); }
  // hammocks (crew quarters, forward)
  for (const sd of [-1, 1]) for (const hx of [0.95, 2.0]) {
    const x = sd * hx, z = -16.0 + (hx > 1 ? 0.5 : 0); const g = new THREE.CylinderGeometry(0.4, 0.4, 2.2, 12, 1, true, -Math.PI / 2, Math.PI); put('cloth', g, M(x, y + 1.62, z, Math.PI / 2, 0, 0, 1, 1, 0.55));
    rod('rope', 0.012, V3(x, y + 1.62, z - 1.1), V3(x, -0.25, z - 1.55), 3); rod('rope', 0.012, V3(x, y + 1.62, z + 1.1), V3(x, -0.25, z + 1.55), 3);
    addSolid(x - 0.45, x + 0.45, y + 1.25, y + 1.9, z - 1.15, z + 1.15);
  }
  // galley stove
  box('iron', 1.3, 0.9, 1.0, 0, y + 0.45, -12.6, 0, { solid: true }); box('brass', 1.36, 0.06, 1.06, 0, y + 0.92, -12.6); cyl('iron', 0.12, 0.12, 2.1, 0.4, y + 1.95, -12.8, 0, 0, 0, 10);
  cyl('copper', 0.22, 0.2, 0.28, -0.3, y + 1.08, -12.5, 0, 0, 0, 14); put('flame', new THREE.BoxGeometry(0.5, 0.18, 0.02), M(0, y + 0.35, -12.09));
  const sv = new THREE.PointLight(0xff7a30, 3, 5, 2); sv.position.set(0, y + 0.4, -11.7); ship.add(sv); lights.push({ L: sv, base: 3, ph: 3 });
  // mess table and benches (aft)
  table(0, y, 10.0, 0.95, 2.8, 0.76, 'pale'); for (const sd of [-1, 1]) { box('wood', 0.32, 0.05, 2.6, sd * 0.85, y + 0.45, 10.0); for (const dz of [-1.1, 1.1]) box('dark', 0.28, 0.44, 0.05, sd * 0.85, y + 0.22, 10 + dz); addSolid(sd * 0.85 - 0.18, sd * 0.85 + 0.18, y, y + 0.48, 8.7, 11.3); }
  for (const [x, z] of [[-0.2, 9.4], [0.25, 10.2], [-0.1, 10.9]]) put('copper', new THREE.CylinderGeometry(0.045, 0.04, 0.12, 10), M(x, y + 0.85, z));
  barrel(0.1, y + 0.79, 10.9, 0.25, true, 0.3);
  // cargo along the sides
  for (const sd of [-1, 1]) {
    barrel(sd * 3.6, y, -1.2); barrel(sd * 3.4, y, -2.2, 0.9); barrel(sd * 3.9, y, -2.0, 0.85); sack(sd * 3.0, y, -1.4); sack(sd * 3.2, y, -0.6);
    crate(sd * 3.7, y, 1.5, 0.85); crate(sd * 3.75, y + 0.85, 1.5, 0.7, 0.3); crate(sd * 3.6, y, 2.6, 0.75, 0.2);
    barrel(sd * 3.0, y, 16.5); barrel(sd * 2.4, y, 17.3, 0.9); crate(sd * 2.6, y, 18.6, 0.8, 0.4); coil(sd * 2.0, y, 15.4);
  }
  for (const z of [-11, 0.4, 15]) lantern(0, y + 2.25, z === 0.4 ? z : z, { hang: 0.35, light: 7, dist: 10 });
}

/* ================= cargo hold ================= */
{
  const y = HD;
  for (const sd of [-1, 1]) {
    for (let z = -11; z <= 7.5; z += 1.05) {
      const w = hw(z, y + 0.5); if (w < 1.9) continue; const x = sd * (w - 0.65);
      if (Math.abs(z + 4) < 1.2 || Math.abs(z - 3.3) < 0.7) continue;
      if (((z * 7) | 0) % 3 === 0) { barrel(x, y, z, 1.0); barrel(x, y + 1.02, z, 0.9); }
      else { crate(x, y, z, 0.95, R(-0.1, 0.1)); if (rnd() < 0.75) crate(x + R(-0.05, 0.05), y + 0.95, z, 0.85, R(-0.2, 0.2)); if (rnd() < 0.3 && w > 2.6) crate(x - sd * 0.95, y, z, 0.9, R(-0.2, 0.2)); }
    }
  }
  for (const [x, z] of [[1.2, -9.5], [1.6, -8.8], [-1.3, -9.2], [-1.5, 6.9]]) sack(x, y, z);
  // treasure corner
  box('dark', 1.0, 0.55, 0.65, -1.7, y + 0.275, -4.0, 0.3, { solid: true }); for (let i = 0; i < 30; i++) put('gold', new THREE.CylinderGeometry(0.04, 0.04, 0.01, 10), M(-1.7 + R(-0.5, 0.5), y + 0.56 + R(0, 0.05), -4.0 + R(-0.3, 0.3), R(-0.5, 0.5), 0, R(-0.5, 0.5)));
  for (let i = 0; i < 8; i++) put('gold', new THREE.SphereGeometry(R(0.05, 0.09), 10, 8), M(-1.7 + R(-0.4, 0.4), y + 0.6, -4.0 + R(-0.25, 0.25)));
  // glowing crystal cargo
  box('crate', 1.0, 0.5, 1.0, 1.7, y + 0.25, -4.1, -0.2, { solid: true });
  for (let i = 0; i < 9; i++) put('crystal', new THREE.OctahedronGeometry(R(0.1, 0.22)), M(1.7 + R(-0.35, 0.35), y + 0.55 + R(0, 0.15), -4.1 + R(-0.35, 0.35), R(0, 1), R(0, 1), 0, 0.6, 1.6, 0.6));
  const cl = new THREE.PointLight(0x3ff0e0, 4, 6, 2); cl.position.set(1.7, y + 1.0, -4.1); ship.add(cl); lights.push({ L: cl, base: 4, ph: 4, slow: true });
  // cargo net
  for (let i = 0; i <= 8; i++) { rod('rope', 0.012, V3(-2.4, y + 0.1 + i * 0.22, -10.5), V3(-2.4, y + 0.1 + i * 0.22, -8.0), 3); rod('rope', 0.012, V3(-2.4, y, -10.5 + i * 0.31), V3(-2.4, y + 1.9, -10.5 + i * 0.31), 3); }
  for (const z of [-8, 1.0]) lantern(0, y + 2.3, z, { hang: 0.3, light: 6, dist: 10 });
}

/* ================= engine room ================= */
const gyro = new THREE.Group(); const coreZ = 14.0, coreY = HD + 1.7; gyro.position.set(0, coreY, coreZ); ship.add(gyro);
const coreMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vV; ${NOISE}
    void main(){ float n = fbm3(vP*3.0 + vec3(0.0, uTime*0.6, uTime*0.3)); float f = pow(clamp(1.0-abs(dot(vN,vV)),0.0,1.0),1.5);
      vec3 c = mix(vec3(0.2,0.9,1.0), vec3(1.0,0.95,0.8), smoothstep(0.45,0.75,n)); gl_FragColor = vec4(c*(0.35+0.75*n) + vec3(0.3,0.8,1.0)*f*0.6, 1.0); }`
});
{
  const y = HD;
  box('plate', 2 * (hw(17, y + 0.02) - 0.12), 0.02, 7.2, 0, y + 0.01, 13.5);
  cyl('iron', 0.6, 0.9, 0.25, 0, y + 0.125, coreZ, 0, 0, 0, 20); cyl('brass', 0.45, 0.6, 0.08, 0, y + 0.29, coreZ, 0, 0, 0, 20);
  for (let a = 0; a < 6.28; a += 2.094) rod('brass', 0.04, V3(Math.cos(a) * 0.5, y + 0.3, coreZ + Math.sin(a) * 0.5), V3(Math.cos(a) * 0.15, coreY - 0.55, coreZ + Math.sin(a) * 0.15), 6);
  addSolid(-1.6, 1.6, y, y + 3.0, coreZ - 1.6, coreZ + 1.6);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.62, 48, 32), coreMat); gyro.add(core);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 20), holoMat); shell.scale.setScalar(1.0); gyro.add(shell);
  for (const [r, t] of [[0.95, 0.05], [1.1, 0.045], [1.25, 0.04]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, 64), mats.brass); ring.castShadow = true; gyro.add(ring); }
  const cl = new THREE.PointLight(0x9fd8ff, 9, 11, 2); cl.position.set(0, coreY, coreZ); ship.add(cl); lights.push({ L: cl, base: 14, ph: 5, slow: true });
  // pipes to thrusters
  for (const sd of [-1, 1]) {
    tube('copper', [V3(sd * 0.6, coreY - 0.2, coreZ + 0.5), V3(sd * 1.0, coreY - 0.4, coreZ + 2.2), V3(sd * 1.3, coreY + 0.1, 18.5), V3(sd * 1.3, HD + 1.6, Z1 - 0.05)], 0.12, 40, 10);
    tube('copper', [V3(sd * 0.5, coreY + 0.4, coreZ - 0.3), V3(sd * 1.2, coreY + 1.1, coreZ - 1.4), V3(sd * 1.6, GD - 0.4, 11.0)], 0.08, 30, 8);
    for (const z of [16.5, 18.5]) put('brass', new THREE.TorusGeometry(0.16, 0.03, 6, 16), M(sd * 1.25, coreY - 0.05, z, 0, 0, 0));
  }
  // consoles with gauges and levers
  for (const sd of [-1, 1]) {
    const z = 11.6, x = sd * (hw(z, y + 0.5) - 0.55);
    box('iron', 0.7, 1.1, 1.3, x, y + 0.55, z, 0, { solid: true }); box('brass', 0.74, 0.05, 1.34, x, y + 1.12, z);
    for (const dz of [-0.35, 0.35]) { const gg = new THREE.CircleGeometry(0.17, 24); gg.rotateY(-sd * Math.PI / 2); gg.translate(x - sd * 0.36, y + 1.45, z + dz); put('gauge', gg); put('brass', new THREE.TorusGeometry(0.18, 0.025, 6, 24), M(x - sd * 0.36, y + 1.45, z + dz, 0, Math.PI / 2, 0)); }
    box('iron', 0.05, 0.6, 1.1, x - sd * 0.33, y + 1.45, z);
    for (const dz of [-0.4, -0.15, 0.1]) { rod('brass', 0.018, V3(x - sd * 0.2, y + 1.12, z + dz), V3(x - sd * 0.42, y + 1.45, z + dz + 0.05), 5); put('red', new THREE.SphereGeometry(0.04, 8, 6), M(x - sd * 0.42, y + 1.47, z + dz + 0.05)); }
  }
  for (const z of [17.5]) for (const sd of [-1, 1]) barrel(sd * 0.9, y, z + 1.0, 0.7);
}

/* ================= thrusters ================= */
const flameMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: DS, uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float uTime; void main(){ vUv = uv; vec3 p = position; p.xz *= 1.0 + 0.06*sin(uTime*30.0 + uv.y*20.0); vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(p,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float t = clamp(1.0-vUv.y,0.0,1.0); float core = pow(clamp(abs(dot(vN,vV)),0.0,1.0),2.0);
    float fl = 0.8+0.2*sin(uTime*40.0+vUv.y*30.0); vec3 c = mix(vec3(0.15,0.45,1.0), vec3(0.85,0.95,1.0), core*t);
    float a = pow(t,1.8)*(0.25+core)*fl; gl_FragColor = vec4(c*a*0.75, 1.0); }`
});
{
  for (const sd of [-1, 1]) {
    const x = sd * 1.3, y = HD + 1.6, z = Z1;
    put('iron', new THREE.LatheGeometry([[0.45, 0], [0.5, 0.1], [0.55, 0.4], [0.72, 1.0], [0.8, 1.3], [0.74, 1.32]].map(([r, h]) => new THREE.Vector2(r, h)), 24), M(x, y, z, Math.PI / 2));
    put('brass', new THREE.TorusGeometry(0.78, 0.06, 8, 32), M(x, y, z + 1.3)); put('brass', new THREE.TorusGeometry(0.5, 0.06, 8, 28), M(x, y, z + 0.08));
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.66, 6.5, 24, 6, true), flameMat); fl.rotation.x = Math.PI / 2; fl.position.set(x, y, z + 1.3 + 3.25); fl.renderOrder = 3; ship.add(fl);
    const fl2 = new THREE.Mesh(new THREE.ConeGeometry(0.4, 3.2, 20, 4, true), flameMat); fl2.rotation.x = Math.PI / 2; fl2.position.set(x, y, z + 1.3 + 1.6); fl2.renderOrder = 3; ship.add(fl2);
    put('glass', new THREE.CircleGeometry(0.7, 24), M(x, y, z + 1.2));
  }
  const tl = new THREE.PointLight(0x58a8ff, 10, 14, 2); tl.position.set(0, HD + 1.6, Z1 + 3); ship.add(tl);
}

/* ================= build batches ================= */
let drawCalls = 0;
for (const [key, list] of Object.entries(parts)) {
  const g = mergeGeometries(list, false); if (!g) { console.warn('merge failed', key); continue; }
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, mats[key]); mesh.userData.key = key; mesh.castShadow = !NO_SHADOW.has(key); mesh.receiveShadow = true;
  if (key === 'glass') mesh.renderOrder = 1;
  ship.add(mesh); drawCalls++;
}
{
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  ship.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a1c12, transparent: true, opacity: 0.85 })));
}

/* ---- collect point lights as virtual sources (main.js drives a small pool of real lights) ---- */
ship.updateMatrixWorld(true);
const lightSrc = [];
const pls = []; ship.traverse(o => { if (o.isPointLight) pls.push(o); });
for (const o of pls) {
  const p = new THREE.Vector3(); o.getWorldPosition(p);
  const rec = lights.find(l => l.L === o);
  lightSrc.push({ p, color: o.color.clone(), I: rec ? rec.base : o.intensity, dist: o.distance, ph: rec ? rec.ph : 0, slow: rec ? !!rec.slow : true });
  o.parent.remove(o);
}
const flames = []; ship.traverse(o => { if (o.isMesh && o.material === flameMat) flames.push(o); });
for (const f of flames) f.userData.base = f.scale.clone();
const meshes = []; ship.traverse(o => { if (o.isMesh) meshes.push(o); });
function anim(TT) {
  sailMat.uniforms.uTime.value = TT; flameMat.uniforms.uTime.value = TT; coreMat.uniforms.uTime.value = TT; holoMat.uniforms.uTime.value = TT;
  gyro.children[2].rotation.set(TT * 0.7, TT * 0.4, 0); gyro.children[3].rotation.set(0, TT * 0.55, TT * 0.3); gyro.children[4].rotation.set(TT * 0.25, 0, TT * 0.6); gyro.children[0].rotation.y = TT * 0.5;
  globe.userData.ball.rotation.y = TT * 0.15; holo.rotation.y = TT * 0.4;
}
function hullLimit(z, y, r) { const a = hw(z, y + 0.12), b = hw(z, Math.min(y + 1.5, sheerY(z) - 0.05)); return Math.min(a, b) - 0.12 - r; }
const place = {
  solids, floors,
  limitX(z, y, r) { return hullLimit(z, y, r); },
  okZ(z, y, r) { return hullLimit(z, y, r) > 0.05 && z < Z1 - 0.42; },
  minY: -15,
  zone(x, y, z) {
    if (y > 1.6) return z > QZ ? 'Квартердек' : 'Верхняя палуба';
    if (y > -1.2) return z > QZ + 0.1 ? 'Каюта капитана' : 'Верхняя палуба';
    if (y > -4.4) return 'Орудийная палуба';
    return z > ENG ? 'Машинное отделение' : 'Грузовой трюм';
  },
};
const LOCS = {
  deck: [1.9, 0, 3.2, 0.06], helm: [0, QD, 17.2, 0], cabin: [1.6, 0, 9.5, Math.PI - 0.16], gun: [1.7, GD, -1.6, 0.05], hold: [0, HD, -9.6, Math.PI], eng: [0, HD, 10.4, Math.PI],
};
return { group: ship, sailMat, flameMat, flames, lightSrc, place, anim, hw, sheerY, keelY, meshes, LOCS, dims: { Z0, Z1, QD, GD, HD, QZ, ENG, BMAX } };
}
