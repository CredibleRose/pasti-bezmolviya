import { gn, fbm, vor, VID as _VID, hcell, ss, fract, fuv } from './noise.js';
import * as N from './noise.js';

/* ---------- GLSL height functions (selected per planet with #define PT) ---------- */
export const GLSL_HEIGHT = /* glsl */`
vec4 gM;
float gFW = 0.0;
#if PT == 0
float HT(vec3 d){
  vec3 p = d*3600.0;
  float c = fbm(p/1400.0, 5);
  float r1 = 1.0-abs(gn(p/700.0)); r1 *= r1;
  float r2 = 1.0-abs(gn(p/330.0+11.0)); r2 *= r2;
  float mts = (r1*0.7 + r2*r2*0.3)*smoothstep(0.05,0.35,c)*420.0;
  float id; float v = vor(p/160.0, id);
  float mask = smoothstep(0.1,0.3, gn(p/900.0+31.0));
  float pill = (1.0-smoothstep(0.17,0.3,v))*step(0.45,id)*(110.0+id*260.0)*mask;
  float det = fbm(p/60.0, LOCT)*14.0;
  gM = vec4(pill/370.0, mask, c, 0.0);
  return c*260.0 + mts + pill + det;
}
#elif PT == 1
float HT(vec3 d){
  vec3 f = fuv(d); vec2 q = f.xy*3800.0; float fid = f.z;
  vec2 dc = floor(q/360.0); vec2 dl = q/360.0 - dc;
  float e = min(min(dl.x,1.0-dl.x), min(dl.y,1.0-dl.y))*360.0;
  float rD = hcell(vec3(dc, fid));
  float plat = floor(rD*4.0)*14.0;
  float tr = (1.0-smoothstep(15.0,20.0,e));
  vec2 bc = floor(q/40.0); vec2 bl = q/40.0 - bc;
  float rB = hcell(vec3(bc, fid+7.0));
  float inb = smoothstep(0.12,0.15,min(bl.x,bl.y))*smoothstep(0.12,0.15,min(1.0-bl.x,1.0-bl.y));
  float tb = max(rB-0.55, 0.0)/0.45;
  float tall = rB > 0.55 ? tb*tb*130.0 + 8.0 : 0.0;
  float far = smoothstep(5.0, 12.0, gFW);
  float bld = mix(inb*tall, 16.0, far)*smoothstep(28.0,36.0,e);
  vec2 pg = abs(fract(q/6.0)-0.5);
  float grv = smoothstep(0.45,0.48,max(pg.x,pg.y))*0.5*(1.0-smoothstep(1.5,3.0,gFW));
  float eq = (1.0-smoothstep(0.04,0.046,abs(d.y)));
  float h = mix(plat+bld, -70.0, tr) - grv;
  h = mix(h, -260.0, eq);
  gM = vec4(tr, bld/140.0, eq, mix(rB, 0.5, far));
  return h;
}
#elif PT == 2
float HT(vec3 d){
  vec3 p = d*4200.0; float c = fbm(p/1800.0, 5);
  float isl = smoothstep(0.32,0.52,c);
  float h = -380.0 + c*320.0 + isl*(250.0 + fbm(p/120.0, 4)*40.0) + fbm(p/50.0, LOCT)*6.0;
  gM = vec4(isl, c, 0.0, 0.0);
  return h;
}
#elif PT == 3
float HT(vec3 d){
  vec3 p = d*3000.0; float c = fbm(p/1300.0, 5);
  float r = 1.0-abs(gn(p/420.0)); r = r*r*r; float mts = r*smoothstep(0.1,0.4,c)*380.0;
  float cv = max(0.0, 1.0-abs(gn(p/90.0+5.0))); cv = pow(cv, 12.0);
  float cm = smoothstep(-0.1,0.2, gn(p/600.0+9.0));
  float sp = 1.0-abs(gn(p/9.0+3.0)); sp = sp*sp; sp = sp*sp*sp;
  float spm = smoothstep(0.0,0.3, gn(p/250.0));
  gM = vec4(cv*cm, spm, c, r);
  return c*180.0 + mts - cv*cm*45.0 + sp*spm*6.0*(1.0-smoothstep(2.0,5.0,gFW)) + fbm(p/40.0, LOCT)*4.0;
}
#elif PT == 4
float HT(vec3 d){
  vec3 p = d*2800.0; float c = fbm(p/1100.0, 5);
  float id; float v = vor(p/700.0, id); float on = step(0.35, id);
  float cone = max(0.0, 1.0 - v/0.55); cone *= cone;
  float vh = cone*(200.0 + id*380.0)*on;
  float cal = (1.0-smoothstep(0.05,0.12,v))*on*(120.0 + id*120.0);
  float rv = max(0.0, 1.0-abs(gn(p/260.0+2.0))); rv = pow(rv, 10.0);
  gM = vec4(rv, (1.0-smoothstep(0.06,0.12,v))*on, c, cone*on);
  return c*160.0 + vh - cal - rv*28.0 + fbm(p/35.0, LOCT)*5.0;
}
#else
float HT(vec3 d){
  vec3 p = d*3300.0; float c = fbm(p/1500.0, 4);
  float mn = gn(p/520.0+7.0);
  float mesa = smoothstep(0.18,0.23,mn)*150.0 + smoothstep(0.36,0.41,mn)*70.0;
  float wp = gn(p/300.0);
  float du = sin((p.x*0.6+p.z*0.8)/38.0 + wp*6.0 + gn(p/90.0)*2.0)*0.5+0.5; du = du*du*(1.0-smoothstep(0.1,0.3,mn));
  float cy = max(0.0, 1.0-abs(gn(p/700.0+3.0))); cy = pow(cy, 8.0)*160.0;
  gM = vec4(mesa/220.0, du, cy/160.0, c);
  return c*120.0 + mesa + du*22.0 - cy + fbm(p/25.0, LOCT)*1.5;
}
#endif
float WV(vec3 d, float t){
  vec3 p = d*4200.0;
  float w = sin(dot(p,vec3(0.6,0.0,0.8))/70.0 - t*0.9)*3.5 + sin(dot(p,vec3(-0.3,0.2,0.93))/38.0 - t*1.3)*1.6 + sin(dot(p,vec3(0.8,0.5,-0.33))/17.0 - t*2.1)*0.5;
  float ph = dot(p,vec3(0.0,0.6,0.8))/1300.0 - t*0.06; ph = mod(ph + 3.14159265, 6.2831853) - 3.14159265;
  float k = ph < 0.0 ? ph/0.05 : ph/0.11;
  return w + exp(-k*k)*42.0;
}
`;

/* ---------- per-type surface shading (fragment) ---------- */
export const GLSL_SHADE = /* glsl */`
#if PT == 0
  { float n1 = gn(p/35.0), n2 = gn(p/7.0);
    vec3 grass = mix(vec3(0.012,0.075,0.05), vec3(0.03,0.15,0.11), n1*0.5+0.5);
    alb = mix(grass, vec3(0.11,0.025,0.15), smoothstep(0.2,0.5, gn(p/180.0+4.0))*0.75);
    alb = mix(alb, vec3(0.05,0.12,0.03), smoothstep(0.3,0.6, gn(p/60.0+8.0))*0.5);
    vec3 rock = mix(vec3(0.2,0.19,0.18), vec3(0.33,0.31,0.28), n2*0.5+0.5);
    float steep = smoothstep(0.22,0.45,slope);
    alb = mix(alb, rock, steep);
    alb = mix(alb, vec3(0.04,0.2,0.12), step(0.3,vM.x)*(1.0-steep)*0.7);
    alb = mix(alb, vec3(0.02,0.07,0.09), (1.0-smoothstep(-140.0,-40.0,vH)));
    float bl = smoothstep(0.6,0.7, gn(p/3.0))*(1.0-steep);
    float bl2 = smoothstep(0.5,0.62, gn(p/11.0+3.0))*(1.0-steep);
    float night = 1.0-day;
    emi = (vec3(0.1,0.9,1.0)*bl + vec3(0.85,0.2,1.0)*bl2*0.45)*(0.08+1.8*night);
  }
#elif PT == 1
  { vec3 f3 = fuv(normalize(vDir)); vec2 q = f3.xy*uR;
    vec2 fq = fwidth(q); float fw = max(fq.x, fq.y);
    vec2 pg = abs(fract(q/6.0)-0.5); float line = smoothstep(0.44,0.48,max(pg.x,pg.y))*(1.0-smoothstep(0.8,2.5,fw));
    vec3 metal = mix(vec3(0.19,0.2,0.23), vec3(0.34,0.32,0.3), hcell(vec3(floor(q/6.0), f3.z)));
    alb = metal*(1.0-line*0.55); spec = 0.7; shin = 48.0;
    float wall = smoothstep(0.35,0.6,slope); float night = 1.0-day;
    vec2 wq = fract(vec2((q.x+q.y)/3.0, vH/3.2));
    float win = step(0.35,wq.x)*step(wq.x,0.75)*step(0.3,wq.y)*step(wq.y,0.7);
    float lit = step(0.5, hcell(vec3(floor((q.x+q.y)/3.0), floor(vH/3.2), f3.z+3.0)));
    float wf = 1.0-smoothstep(0.7,2.0,max(fw, fwidth(vH)));
    emi += vec3(1.0,0.7,0.38)*mix(0.14, win*lit, wf)*wall*step(0.02,vM.y)*(0.35+2.2*night);
    float tf = vM.x*(1.0-wall);
    emi += vec3(0.2,0.8,1.0)*tf*mix(0.05, smoothstep(0.42,0.5,abs(fract((q.x+q.y)/24.0)-0.5)), 1.0-smoothstep(3.0,10.0,fw))*(0.8+2.0*night);
    emi += vec3(1.0,0.42,0.12)*vM.z*(0.7+0.3*sin(uTime*2.0+q.x*0.02))*(1.0-smoothstep(-255.0,-200.0,vH))*2.6;
    float rl = step(0.47,abs(fract(q.x/40.0)-0.5))*step(0.47,abs(fract(q.y/40.0)-0.5));
    emi += vec3(0.3,0.9,1.0)*mix(0.004, rl, 1.0-smoothstep(4.0,14.0,fw))*(1.0-wall)*(1.0-vM.x)*(0.2+1.4*night);
  }
#elif PT == 2
  { float n1 = gn(p/12.0);
    alb = mix(vec3(0.6,0.55,0.42), vec3(0.16,0.3,0.12), smoothstep(5.0,25.0,vH));
    alb = mix(alb, vec3(0.27,0.25,0.23), smoothstep(0.32,0.6,slope));
    alb = mix(alb, vec3(0.2,0.24,0.22), (1.0-smoothstep(-30.0,0.0,vH)));
    alb *= 0.92 + n1*0.1;
  }
#elif PT == 3
  { float n1 = gn(p/20.0);
    vec3 snow = vec3(0.46,0.52,0.6) + n1*0.035;
    alb = mix(snow, vec3(0.2,0.42,0.62), smoothstep(0.18,0.42,slope));
    alb = mix(alb, vec3(0.04,0.18,0.38), smoothstep(0.2,0.7,vM.x));
    alb = mix(alb, vec3(0.17,0.17,0.19), smoothstep(0.55,0.75,slope)*smoothstep(150.0,300.0,vH));
    spec = 0.45; shin = 70.0;
    emi += vec3(0.1,0.5,0.95)*smoothstep(0.4,0.9,vM.x)*0.22;
  }
#elif PT == 4
  { float n1 = gn(p/6.0), n2 = gn(p/40.0+2.0);
    alb = mix(vec3(0.03,0.027,0.027), vec3(0.09,0.08,0.075), n2*0.5+0.5);
    alb = mix(alb, vec3(0.17,0.15,0.14), smoothstep(0.3,0.6,vM.w)*smoothstep(0.45,0.75,slope));
    float lava = smoothstep(0.72,0.9,vM.x) + vM.y + (1.0-smoothstep(-150.0,-110.0,vH));
    float cracks = smoothstep(0.9,0.96,1.0-abs(gn(p/14.0)))*smoothstep(0.15,0.5,n2);
    lava = clamp(lava + cracks*0.6, 0.0, 1.0);
    float pulse = 0.8 + 0.2*sin(uTime*1.5 + n1*6.0);
    emi += mix(vec3(1.0,0.2,0.02), vec3(1.0,0.66,0.18), lava*lava)*lava*2.6*pulse;
    alb *= 1.0 - lava*0.85;
  }
#else
  { float n1 = gn(p/10.0);
    vec3 sand = mix(vec3(0.5,0.3,0.22), vec3(0.64,0.44,0.33), vM.y);
    alb = sand*(0.7+n1*0.05);
    float strata = sin(vH/5.0 + gn(p/60.0)*2.0)*0.5+0.5;
    vec3 rockc = mix(vec3(0.5,0.24,0.16), vec3(0.7,0.45,0.32), strata);
    alb = mix(alb, rockc, smoothstep(0.2,0.45,slope));
    alb = mix(alb, vec3(0.78,0.76,0.73), (1.0-smoothstep(-140.0,-80.0,vH))*(1.0-smoothstep(0.2,0.4,slope)));
  }
#endif
`;

/* ---------- JS mirrors (meters above base radius) ---------- */
const S = ss;
function H0(x, y, z) {
  const px = x * 3600, py = y * 3600, pz = z * 3600;
  const c = fbm(px / 1400, py / 1400, pz / 1400, 5);
  let r1 = 1 - Math.abs(gn(px / 700, py / 700, pz / 700)); r1 *= r1;
  let r2 = 1 - Math.abs(gn(px / 330 + 11, py / 330 + 11, pz / 330 + 11)); r2 *= r2;
  const mts = (r1 * 0.7 + r2 * r2 * 0.3) * S(0.05, 0.35, c) * 420;
  const v = vor(px / 160, py / 160, pz / 160), id = N.VID;
  const mask = S(0.1, 0.3, gn(px / 900 + 31, py / 900 + 31, pz / 900 + 31));
  const pill = (1 - S(0.17, 0.3, v)) * (id >= 0.45 ? 1 : 0) * (110 + id * 260) * mask;
  const det = fbm(px / 60, py / 60, pz / 60, 4) * 14;
  return c * 260 + mts + pill + det;
}
function H1(x, y, z) {
  const f = fuv(x, y, z); const qx = f[0] * 3800, qy = f[1] * 3800, fid = f[2];
  const dcx = Math.floor(qx / 360), dcy = Math.floor(qy / 360); const dlx = qx / 360 - dcx, dly = qy / 360 - dcy;
  const e = Math.min(Math.min(dlx, 1 - dlx), Math.min(dly, 1 - dly)) * 360;
  const rD = hcell(dcx, dcy, fid); const plat = Math.floor(rD * 4) * 14;
  const tr = S(20, 15, e);
  const bcx = Math.floor(qx / 40), bcy = Math.floor(qy / 40); const blx = qx / 40 - bcx, bly = qy / 40 - bcy;
  const rB = hcell(bcx, bcy, fid + 7);
  const inb = S(0.12, 0.15, Math.min(blx, bly)) * S(0.12, 0.15, Math.min(1 - blx, 1 - bly));
  const tall = rB > 0.55 ? Math.pow((rB - 0.55) / 0.45, 2) * 130 + 8 : 0;
  const bld = inb * tall * S(28, 36, e);
  const pgx = Math.abs(fract(qx / 6) - 0.5), pgy = Math.abs(fract(qy / 6) - 0.5);
  const grv = S(0.45, 0.48, Math.max(pgx, pgy)) * 0.5;
  const eq = S(0.046, 0.04, Math.abs(y));
  let h = (plat + bld) * (1 - tr) + (-70) * tr - grv;
  h = h * (1 - eq) + (-260) * eq;
  return h;
}
function H2(x, y, z) {
  const px = x * 4200, py = y * 4200, pz = z * 4200;
  const c = fbm(px / 1800, py / 1800, pz / 1800, 5);
  const isl = S(0.32, 0.52, c);
  return -380 + c * 320 + isl * (250 + fbm(px / 120, py / 120, pz / 120, 4) * 40) + fbm(px / 50, py / 50, pz / 50, 3) * 6;
}
function H3(x, y, z) {
  const px = x * 3000, py = y * 3000, pz = z * 3000;
  const c = fbm(px / 1300, py / 1300, pz / 1300, 5);
  let r = 1 - Math.abs(gn(px / 420, py / 420, pz / 420)); r = r * r * r; const mts = r * S(0.1, 0.4, c) * 380;
  let cv = Math.max(0, 1 - Math.abs(gn(px / 90 + 5, py / 90 + 5, pz / 90 + 5))); cv = Math.pow(cv, 12);
  const cm = S(-0.1, 0.2, gn(px / 600 + 9, py / 600 + 9, pz / 600 + 9));
  let sp = 1 - Math.abs(gn(px / 9 + 3, py / 9 + 3, pz / 9 + 3)); sp = sp * sp; sp = sp * sp * sp;
  const spm = S(0, 0.3, gn(px / 250, py / 250, pz / 250));
  return c * 180 + mts - cv * cm * 45 + sp * spm * 6 + fbm(px / 40, py / 40, pz / 40, 3) * 4;
}
function H4(x, y, z) {
  const px = x * 2800, py = y * 2800, pz = z * 2800;
  const c = fbm(px / 1100, py / 1100, pz / 1100, 5);
  const v = vor(px / 700, py / 700, pz / 700), id = N.VID; const on = id >= 0.35 ? 1 : 0;
  let cone = Math.max(0, 1 - v / 0.55); cone *= cone;
  const vh = cone * (200 + id * 380) * on;
  const cal = S(0.12, 0.05, v) * on * (120 + id * 120);
  let rv = Math.max(0, 1 - Math.abs(gn(px / 260 + 2, py / 260 + 2, pz / 260 + 2))); rv = Math.pow(rv, 10);
  return c * 160 + vh - cal - rv * 28 + fbm(px / 35, py / 35, pz / 35, 4) * 5;
}
function H5(x, y, z) {
  const px = x * 3300, py = y * 3300, pz = z * 3300;
  const c = fbm(px / 1500, py / 1500, pz / 1500, 4);
  const mn = gn(px / 520 + 7, py / 520 + 7, pz / 520 + 7);
  const mesa = S(0.18, 0.23, mn) * 150 + S(0.36, 0.41, mn) * 70;
  const wp = gn(px / 300, py / 300, pz / 300);
  let du = Math.sin((px * 0.6 + pz * 0.8) / 38 + wp * 6 + gn(px / 90, py / 90, pz / 90) * 2) * 0.5 + 0.5; du = du * du * (1 - S(0.1, 0.3, mn));
  let cy = Math.max(0, 1 - Math.abs(gn(px / 700 + 3, py / 700 + 3, pz / 700 + 3))); cy = Math.pow(cy, 8) * 160;
  return c * 120 + mesa + du * 22 - cy + fbm(px / 25, py / 25, pz / 25, 3) * 1.5;
}
export function waveJS(x, y, z, t) {
  const px = x * 4200, py = y * 4200, pz = z * 4200;
  let w = Math.sin((px * 0.6 + pz * 0.8) / 70 - t * 0.9) * 3.5 + Math.sin((-px * 0.3 + py * 0.2 + pz * 0.93) / 38 - t * 1.3) * 1.6 + Math.sin((px * 0.8 + py * 0.5 - pz * 0.33) / 17 - t * 2.1) * 0.5;
  let ph = (py * 0.6 + pz * 0.8) / 1300 - t * 0.06; ph = (ph + 3.14159265) - 6.2831853 * Math.floor((ph + 3.14159265) / 6.2831853) - 3.14159265;
  const k = ph < 0 ? ph / 0.05 : ph / 0.11;
  return w + Math.exp(-k * k) * 42;
}

/* ---------- planet catalogue ---------- */
export const PLANETS = [
  {
    key: 'vireya', name: 'Вирея', pt: 0, R: 3600, H: H0, hMin: -220, hMax: 980,
    desc: 'Живые джунгли: гигантские светящиеся деревья, каменные столпы и парящие горы, на которые можно сесть.',
    orbit: { d: 62000, ph: 0.35, inc: 0.02 }, spin: 1500, tilt: 0.25,
    atm: { h: 1500, beta: [3.2, 11, 24], mie: 22, g: 0.76, fog: [0.2, 0.46, 0.66], fogK: 1 / 5500 }, clouds: { alt: 950, cov: 0.46, col: [1, 1, 1] },
    mark: '#7fe8d0',
  },
  {
    key: 'mechanos', name: 'Механос', pt: 1, R: 3800, H: H1, hMin: -270, hMax: 190,
    desc: 'Планета-механизм: город-мегаструктура, кварталы-платформы, башни с огнями, экваториальный разлом и орбитальное кольцо.',
    orbit: { d: 88000, ph: 2.2, inc: -0.03 }, spin: 1800, tilt: 0.12,
    atm: { h: 800, beta: [9, 8, 6], mie: 70, g: 0.8, fog: [0.48, 0.4, 0.32], fogK: 1 / 5000 },
    mark: '#ffb46a',
  },
  {
    key: 'thalassa', name: 'Таласса', pt: 2, R: 4200, H: H2, hMin: -620, hMax: 120, water: true,
    desc: 'Планета-океан: редкие атоллы, длинная зыбь и гигантские волны, которые обходят весь шар.',
    orbit: { d: 116000, ph: 4.1, inc: 0.025 }, spin: 1300, tilt: 0.3,
    atm: { h: 1500, beta: [5.8, 13.5, 33.1], mie: 21, g: 0.76, fog: [0.3, 0.48, 0.78], fogK: 1 / 7000 }, clouds: { alt: 1050, cov: 0.52, col: [1, 1, 1] },
    mark: '#7fb6ff',
  },
  {
    key: 'kryos', name: 'Криос', pt: 3, R: 3000, H: H3, hMin: -170, hMax: 540,
    desc: 'Ледяной мир: ледники, трещины с синим свечением, ледяные шпили и полярное сияние.',
    orbit: { d: 145000, ph: 5.3, inc: -0.02 }, spin: 1100, tilt: 0.4,
    atm: { h: 700, beta: [4, 12, 26], mie: 10, g: 0.7, fog: [0.5, 0.64, 0.82], fogK: 1 / 11000 },
    mark: '#cfefff',
  },
  {
    key: 'ignis', name: 'Игнис', pt: 4, R: 2800, H: H4, hMin: -280, hMax: 700,
    desc: 'Вулканическая планета ближе всех к дыре: базальт, кальдеры, реки лавы и светящиеся трещины.',
    orbit: { d: 44000, ph: 1.25, inc: 0.015 }, spin: 1000, tilt: 0.1,
    atm: { h: 900, beta: [26, 11, 6], mie: 60, g: 0.78, fog: [0.55, 0.2, 0.09], fogK: 1 / 4500 },
    mark: '#ff7a3c',
  },
  {
    key: 'kristalis', name: 'Кристалис', pt: 5, R: 3300, H: H5, hMin: -270, hMax: 330,
    desc: 'Розовая пустыня: дюны, столовые горы, каньоны с соляным дном и гигантские кристаллы.',
    orbit: { d: 172000, ph: 3.05, inc: 0.03 }, spin: 1600, tilt: 0.2,
    atm: { h: 1000, beta: [20, 13, 9], mie: 40, g: 0.78, fog: [0.72, 0.5, 0.4], fogK: 1 / 7000 },
    mark: '#ffb8d2',
  },
];
