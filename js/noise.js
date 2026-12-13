// Identical integer-hashed gradient noise for GLSL (GPU terrain) and JS (collisions, prop placement).

export const GLSL_NOISE = /* glsl */`
uvec3 pcg3(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 grd(vec3 c){ uvec3 h = pcg3(uvec3(ivec3(c))); return vec3(h & 65535u)/32767.5 - 1.0; }
float hcell(vec3 c){ uvec3 h = pcg3(uvec3(ivec3(c))); return float(h.x & 65535u)/65535.0; }
float gn(vec3 p){
  vec3 i = floor(p); vec3 f = p - i; vec3 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  float a = dot(grd(i), f);
  float b = dot(grd(i+vec3(1.0,0.0,0.0)), f-vec3(1.0,0.0,0.0));
  float c = dot(grd(i+vec3(0.0,1.0,0.0)), f-vec3(0.0,1.0,0.0));
  float d = dot(grd(i+vec3(1.0,1.0,0.0)), f-vec3(1.0,1.0,0.0));
  float e = dot(grd(i+vec3(0.0,0.0,1.0)), f-vec3(0.0,0.0,1.0));
  float g = dot(grd(i+vec3(1.0,0.0,1.0)), f-vec3(1.0,0.0,1.0));
  float k = dot(grd(i+vec3(0.0,1.0,1.0)), f-vec3(0.0,1.0,1.0));
  float l = dot(grd(i+vec3(1.0,1.0,1.0)), f-vec3(1.0,1.0,1.0));
  return mix(mix(mix(a,b,u.x), mix(c,d,u.x), u.y), mix(mix(e,g,u.x), mix(k,l,u.x), u.y), u.z);
}
float fbm(vec3 p, int o){ float s = 0.0, a = 0.5; for(int i=0;i<10;i++){ if(i>=o) break; s += a*gn(p); p = p*2.0 + vec3(17.3,-9.1,4.7); a *= 0.5; } return s; }
float vor(vec3 p, out float id){
  vec3 i = floor(p); vec3 f = p - i; float md = 9.0; id = 0.0;
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec3 c = vec3(float(x),float(y),float(z)); uvec3 h = pcg3(uvec3(ivec3(i+c)));
    vec3 r = c + vec3(h & 65535u)/65535.0 - f; float dd = dot(r,r);
    if(dd < md){ md = dd; id = float(h.y >> 16u)/65535.0; }
  }
  return sqrt(md);
}
vec3 sph(vec3 c){ vec3 q = c*c;
  return normalize(vec3(c.x*sqrt(max(0.0,1.0-q.y*0.5-q.z*0.5+q.y*q.z/3.0)), c.y*sqrt(max(0.0,1.0-q.z*0.5-q.x*0.5+q.z*q.x/3.0)), c.z*sqrt(max(0.0,1.0-q.x*0.5-q.y*0.5+q.x*q.y/3.0)))); }
vec3 fuv(vec3 d){ vec3 a = abs(d);
  if(a.x >= a.y && a.x >= a.z) return vec3(d.y/a.x, d.z/a.x, d.x > 0.0 ? 0.0 : 1.0);
  if(a.y >= a.z) return vec3(d.x/a.y, d.z/a.y, d.y > 0.0 ? 2.0 : 3.0);
  return vec3(d.x/a.z, d.y/a.z, d.z > 0.0 ? 4.0 : 5.0); }
`;

let HX = 0, HY = 0, HZ = 0;
function pcg3(x, y, z) {
  x = (Math.imul(x, 1664525) + 1013904223) >>> 0; y = (Math.imul(y, 1664525) + 1013904223) >>> 0; z = (Math.imul(z, 1664525) + 1013904223) >>> 0;
  x = (x + Math.imul(y, z)) >>> 0; y = (y + Math.imul(z, x)) >>> 0; z = (z + Math.imul(x, y)) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0; y = (y ^ (y >>> 16)) >>> 0; z = (z ^ (z >>> 16)) >>> 0;
  x = (x + Math.imul(y, z)) >>> 0; y = (y + Math.imul(z, x)) >>> 0; z = (z + Math.imul(x, y)) >>> 0;
  HX = x; HY = y; HZ = z;
}
function gc(ix, iy, iz, fx, fy, fz) { pcg3(ix, iy, iz); return ((HX & 65535) / 32767.5 - 1) * fx + ((HY & 65535) / 32767.5 - 1) * fy + ((HZ & 65535) / 32767.5 - 1) * fz; }
const mx = (a, b, t) => a * (1 - t) + b * t;
export function gn(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10), uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = gc(ix, iy, iz, fx, fy, fz), b = gc(ix + 1, iy, iz, fx - 1, fy, fz), c = gc(ix, iy + 1, iz, fx, fy - 1, fz), d = gc(ix + 1, iy + 1, iz, fx - 1, fy - 1, fz);
  const e = gc(ix, iy, iz + 1, fx, fy, fz - 1), g = gc(ix + 1, iy, iz + 1, fx - 1, fy, fz - 1), k = gc(ix, iy + 1, iz + 1, fx, fy - 1, fz - 1), l = gc(ix + 1, iy + 1, iz + 1, fx - 1, fy - 1, fz - 1);
  return mx(mx(mx(a, b, ux), mx(c, d, ux), uy), mx(mx(e, g, ux), mx(k, l, ux), uy), uz);
}
export function fbm(x, y, z, o) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * gn(x, y, z); x = x * 2 + 17.3; y = y * 2 - 9.1; z = z * 2 + 4.7; a *= 0.5; } return s; }
export function hcell(x, y, z) { pcg3(Math.floor(x), Math.floor(y), Math.floor(z)); return (HX & 65535) / 65535; }
export let VID = 0;
export function vor(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); const fx = x - ix, fy = y - iy, fz = z - iz;
  let md = 9; VID = 0;
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    pcg3(ix + i, iy + j, iz + k);
    const rx = i + (HX & 65535) / 65535 - fx, ry = j + (HY & 65535) / 65535 - fy, rz = k + (HZ & 65535) / 65535 - fz;
    const dd = rx * rx + ry * ry + rz * rz; if (dd < md) { md = dd; VID = (HY >>> 16) / 65535; }
  }
  return Math.sqrt(md);
}
export const ss = (e0, e1, x) => { let t = (x - e0) / (e1 - e0); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const fract = (v) => v - Math.floor(v);
export function fuv(x, y, z) {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  if (ax >= ay && ax >= az) return [y / ax, z / ax, x > 0 ? 0 : 1];
  if (ay >= az) return [x / ay, z / ay, y > 0 ? 2 : 3];
  return [x / az, y / az, z > 0 ? 4 : 5];
}
export function sphJS(cx, cy, cz, out) {
  const x2 = cx * cx, y2 = cy * cy, z2 = cz * cz;
  const x = cx * Math.sqrt(Math.max(0, 1 - y2 / 2 - z2 / 2 + y2 * z2 / 3)), y = cy * Math.sqrt(Math.max(0, 1 - z2 / 2 - x2 / 2 + z2 * x2 / 3)), z = cz * Math.sqrt(Math.max(0, 1 - x2 / 2 - y2 / 2 + x2 * y2 / 3));
  const l = Math.hypot(x, y, z); out.x = x / l; out.y = y / l; out.z = z / l; return out;
}
