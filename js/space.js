import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';

const LOGV = '#include <common>\n#include <logdepthbuf_pars_vertex>\n';
const LOGF = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };

/* ---------- sky cube (nebula + stars), rendered once ---------- */
export function makeSky(renderer, bhDir, low) {
  const sc = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uBH: { value: bhDir } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uBH; varying vec3 vD; ${GLSL_NOISE}
      void main(){ vec3 d = normalize(vD); vec3 c = vec3(0.003,0.004,0.011);
        vec3 gnn = normalize(vec3(0.25,0.9,0.35)); float bq = dot(d,gnn)/0.22; float band = exp(-bq*bq);
        float n1 = fbm(d*2.2,5)*0.5+0.5, n2 = fbm(d*4.8+7.0,5)*0.5+0.5, n3 = fbm(d*1.5-3.0,5)*0.5+0.5, n4 = fbm(d*9.0+1.0,4)*0.5+0.5;
        c += vec3(0.03,0.026,0.06)*band*(0.3+n2*1.4);
        c += vec3(0.01,0.07,0.1)*smoothstep(0.55,0.85,n1)*(0.5+n2)*1.2;
        c += vec3(0.11,0.02,0.08)*smoothstep(0.58,0.88,n3)*(0.4+n2);
        c *= 0.35 + 0.65*smoothstep(0.4,0.7,n4);
        gl_FragColor = vec4(c,1.0); }`
  });
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(20000, 64, 32), mat));
  const n = 9000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n);
  const pal = [[0.7, 0.8, 1], [0.9, 0.93, 1], [1, 1, 1], [1, 0.92, 0.78], [1, 0.78, 0.55], [1, 0.62, 0.45]];
  let s = 99; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const gnn = new THREE.Vector3(0.25, 0.9, 0.35).normalize(); const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); if (v.lengthSq() > 1 || v.lengthSq() < 0.01) { i--; continue; } v.normalize();
    if (r() < 0.45) { v.addScaledVector(gnn, -v.dot(gnn) * 0.85).normalize(); }
    v.multiplyScalar(19000); pos.set([v.x, v.y, v.z], i * 3);
    const c = pal[Math.floor(r() * pal.length)], b = Math.pow(r(), 3) * 1.8 + 0.2; col.set([c[0] * b, c[1] * b, c[2] * b], i * 3);
    sz[i] = r() < 0.97 ? 1 + r() * 1.2 : 2.6 + r() * 1.6;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  sc.add(new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSize; attribute vec3 aCol; varying vec3 vC; void main(){ vC = aCol; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_PointSize = aSize*1.7; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 q = gl_PointCoord-0.5; float d = dot(q,q)*4.0; float a = exp(-d*5.0)+0.25*exp(-d*1.2); gl_FragColor = vec4(vC*a*1.5,1.0); }`
  })));
  const rt = new THREE.WebGLCubeRenderTarget(low ? 768 : 1536, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(1, 40000, rt); sc.add(cam); cam.update(renderer, sc);
  return rt.texture;
}

/* ---------- black hole: Schwarzschild ray-march with accretion disk ---------- */
export function makeBlackHole(sky, rs) {
  const S = 14;
  const mat = new THREE.ShaderMaterial({
    ...PREMUL, side: THREE.BackSide,
    uniforms: { uSky: { value: sky }, uCam: { value: new THREE.Vector3() }, uRot: { value: new THREE.Matrix3() }, uTime: { value: 0 }, uStep: { value: 0.06 }, uMax: { value: 360 } },
    vertexShader: LOGV + `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: LOGF + `uniform samplerCube uSky; uniform vec3 uCam; uniform mat3 uRot; uniform float uTime; uniform float uStep; uniform float uMax; varying vec3 vPos;
      float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fbm2(vec2 p){ float s = 0.0, a = 0.5; for(int i=0;i<5;i++){ s += a*n2(p); p = p*2.07+vec2(1.7,9.2); a *= 0.5; } return s; }
      vec4 disk(vec3 q, vec3 dir){
        float r = length(q.xz);
        float ang = atan(q.z,q.x) + uTime*0.9*pow(r,-1.5);
        vec2 pp = vec2(cos(ang),sin(ang))*r;
        float tex = fbm2(pp*1.7)*0.8 + 0.45*fbm2(vec2(r*6.0,0.0)+pp*0.35);
        float rings = 0.62 + 0.38*sin(r*10.0 + tex*5.0);
        float dens = smoothstep(2.25,3.0,r)*(1.0-smoothstep(5.5,9.4,r));
        float Tm = pow(3.0/r, 0.85);
        vec3 vel = normalize(vec3(-q.z,0.0,q.x));
        float beta = min(sqrt(0.5/r), 0.62);
        float D = sqrt(1.0-beta*beta)/(1.0 - beta*dot(vel,-dir));
        float g = sqrt(max(0.0, 1.0-1.0/r));
        float I = dens*tex*rings*pow(D,3.0)*g*Tm*Tm*3.0;
        float Tc = Tm*D*g;
        vec3 c = mix(vec3(1.0,0.28,0.05), vec3(1.0,0.68,0.34), smoothstep(0.3,0.85,Tc));
        c = mix(c, vec3(0.86,0.9,1.0), smoothstep(0.95,1.6,Tc));
        return vec4(c*I, clamp(dens*(0.45+0.6*tex), 0.0, 0.97));
      }
      void main(){
        #include <logdepthbuf_fragment>
        float S = ${S.toFixed(1)};
        vec3 ro = uCam*S; vec3 far = vPos*S; vec3 v = normalize(far - ro);
        vec3 p;
        if(length(ro) > S){ float b = dot(ro,v); float c = dot(ro,ro) - S*S; float h = b*b - c; if(h < 0.0) discard; p = ro + v*(-b - sqrt(h)); }
        else p = ro;
        vec3 dir0 = v; vec3 hh = cross(p,v); float h2 = dot(hh,hh); float bimp = sqrt(h2);
        vec3 col = vec3(0.0); float A = 0.0; bool hole = false;
        for(int i=0;i<420;i++){
          if(float(i) > uMax) break;
          float r = length(p);
          float dt = clamp(uStep*r, 0.01, 0.8);
          vec3 acc = -1.5*h2*p/pow(r,5.0);
          vec3 v2 = v + acc*dt; vec3 pn = p + v2*dt;
          if(p.y*pn.y < 0.0){ float t = p.y/(p.y-pn.y); vec3 q = mix(p,pn,t); float rr = length(q.xz);
            if(rr > 2.2 && rr < 9.6){ vec4 dc = disk(q, normalize(v2)); col += (1.0-A)*dc.rgb; A += (1.0-A)*dc.a; } }
          p = pn; v = v2;
          if(length(p) < 1.0){ hole = true; break; }
          if(length(p) > S*1.02 && dot(p,v) > 0.0) break;
          if(A > 0.985) break;
        }
        float w = 1.0 - smoothstep(0.42*S, 0.93*S, bimp);
        if(length(ro) < S) w = 1.0;
        vec3 dl = normalize(mix(dir0, normalize(v), w));
        vec3 bg = hole ? vec3(0.0) : texture(uSky, uRot*dl).rgb;
        float k = hole ? 1.0 : smoothstep(0.0, 0.3, w);
        gl_FragColor = vec4(min(col + (1.0-A)*bg*k, vec3(40.0)), A + (1.0-A)*k);
      }`
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), mat);
  m.scale.setScalar(rs * S); m.frustumCulled = false; m.renderOrder = 1;
  return { mesh: m, mat, S };
}

/* ---------- atmosphere shell (single scattering) ---------- */
export function makeAtmosphere(p, low) {
  const H = p.atm.h / 4, k = 8000 / H * 1e-6;
  const mat = new THREE.ShaderMaterial({
    ...PREMUL, side: THREE.BackSide,
    uniforms: {
      uPC: p.uni.uPC, uSun: p.uni.uSunW, uR: { value: p.R + p.hMin * 0.25 }, uRa: { value: p.R + p.atm.h }, uH: { value: H },
      uBR: { value: new THREE.Vector3(...p.atm.beta).multiplyScalar(k) }, uBM: { value: p.atm.mie * k }, uG: { value: p.atm.g }, uI: { value: 11 },
      uAir: { value: new THREE.Vector3(...p.atm.fog).multiplyScalar(0.3) },
    },
    defines: { NS: low ? 8 : 14, NL: low ? 3 : 5 },
    vertexShader: LOGV + `varying vec3 vW; void main(){ vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: LOGF + `uniform vec3 uPC; uniform vec3 uSun; uniform float uR; uniform float uRa; uniform float uH; uniform vec3 uBR; uniform float uBM; uniform float uG; uniform float uI; uniform vec3 uAir; varying vec3 vW;
      vec2 rsi(vec3 ro, vec3 rd, float r){ vec3 oc = ro - uPC; float b = dot(oc,rd); float c = dot(oc,oc) - r*r; float h = b*b - c; if(h < 0.0) return vec2(1e9,-1e9); h = sqrt(h); return vec2(-b-h, -b+h); }
      void main(){
        #include <logdepthbuf_fragment>
        vec3 rd = normalize(vW); vec3 ro = vec3(0.0);
        vec2 ta = rsi(ro, rd, uRa); if(ta.y < 0.0) discard;
        float t0 = max(ta.x, 0.0), t1 = ta.y;
        vec2 tp = rsi(ro, rd, uR); if(tp.x > 0.0) t1 = min(t1, tp.x);
        float ds = (t1 - t0)/float(NS);
        float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453);
        vec3 sR = vec3(0.0), sM = vec3(0.0); float oR = 0.0, oM = 0.0;
        for(int i=0;i<NS;i++){
          vec3 p = rd*(t0 + ds*(float(i)+jit)); float h = length(p - uPC) - uR;
          float dR = exp(-h/uH)*ds, dM = exp(-h/(uH*0.3))*ds; oR += dR; oM += dM;
          vec2 tl = rsi(p, uSun, uRa); float dl = max(tl.y,0.0)/float(NL); float lR = 0.0, lM = 0.0; bool sh = false;
          vec2 tg = rsi(p, uSun, uR); if(tg.x > 0.0) sh = true;
          for(int j=0;j<NL;j++){ vec3 q = p + uSun*dl*(float(j)+0.5); float hq = length(q - uPC) - uR; lR += exp(-max(hq,0.0)/uH)*dl; lM += exp(-max(hq,0.0)/(uH*0.3))*dl; }
          vec3 att = exp(-(uBR*(oR+lR) + uBM*1.1*(oM+lM))); float lf = sh ? 0.07 : 1.0; sR += dR*att*lf; sM += dM*att*lf;
        }
        float mu = dot(rd, uSun); float g = uG;
        float pR = 3.0/(16.0*3.14159)*(1.0+mu*mu);
        float pM = 3.0/(8.0*3.14159)*((1.0-g*g)*(1.0+mu*mu))/((2.0+g*g)*pow(max(1.0+g*g-2.0*g*mu,1e-4),1.5));
        vec3 col = uI*(sR*uBR*pR + sM*uBM*pM);
        vec3 tr = exp(-(uBR*oR + uBM*1.1*oM));
        float a = clamp(1.0 - dot(tr, vec3(0.3333)), 0.0, 1.0);
        col += uAir*a*(1.2 - 0.6*a);
        gl_FragColor = vec4(min(col, vec3(30.0)), a);
      }`
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(p.R + p.atm.h, 96, 48), mat); m.frustumCulled = false; m.renderOrder = 2;
  return m;
}

/* ---------- cloud layer: warped noise, self-shadow toward the sun, sunset tint ---------- */
export function makeClouds(p) {
  const r = p.R + p.clouds.alt;
  const mat = new THREE.ShaderMaterial({
    ...PREMUL, side: THREE.DoubleSide,
    uniforms: { uSun: p.uni.uSunW, uSunL: p.uni.uSunL, uPC: p.uni.uPC, uTime: p.uni.uTime, uCov: { value: p.clouds.cov }, uR: { value: r }, uTint: { value: new THREE.Vector3(...p.atm.fog) } },
    vertexShader: LOGV + `varying vec3 vL; varying vec3 vDW; varying vec3 vW; void main(){ vL = position; vDW = normalize(mat3(modelMatrix)*position); vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: LOGF + `uniform vec3 uSun; uniform vec3 uSunL; uniform vec3 uPC; uniform float uTime; uniform float uCov; uniform float uR; uniform vec3 uTint; varying vec3 vL; varying vec3 vDW; varying vec3 vW; ${GLSL_NOISE}
      void main(){
        #include <logdepthbuf_fragment>
        vec3 d = normalize(vL);
        vec3 q = d*uR/1500.0 + vec3(uTime*0.004, 0.0, uTime*0.002);
        vec3 w = vec3(gn(q*0.6), gn(q*0.6+5.2), gn(q*0.6+9.7));
        vec3 qw = q + w*0.75;
        float n = fbm(qw, 5);
        float near = 1.0 - smoothstep(300.0, 2500.0, length(vW));
        n += 0.22*gn(qw*5.3)*(0.4+0.6*near);
        float c = n + (uCov-0.5)*0.8;
        float a = smoothstep(0.0, 0.3, c);
        if(a < 0.004) discard;
        vec3 st = normalize(uSunL - d*dot(uSunL, d) + 1e-5);
        float n2 = fbm(qw + st*0.16, 3);
        float lightT = clamp(0.62 + (n - n2)*3.2 - c*0.35, 0.12, 1.25);
        vec3 dW = normalize(vDW);
        float sd = dot(dW, uSun);
        float day = smoothstep(-0.16, 0.22, sd);
        float dusk = (1.0 - smoothstep(0.0, 0.4, sd))*day;
        vec3 lit = mix(vec3(0.36,0.4,0.5)*mix(vec3(1.0), uTint*2.0, 0.35), vec3(1.12,1.08,1.02), lightT);
        lit = mix(lit, lit*vec3(1.25,0.72,0.45), dusk*0.85);
        float below = step(length(uPC), uR);
        lit *= mix(1.0, 0.68 + 0.32*lightT, below);
        vec3 V = normalize(vW);
        float fwd = pow(max(dot(V, uSun), 0.0), 10.0)*(1.0 - a)*day;
        vec3 col = lit*day*1.25 + vec3(1.0,0.88,0.7)*fwd*1.8 + uTint*0.012;
        a *= 0.94*smoothstep(15.0, 160.0, length(vW));
        gl_FragColor = vec4(col*a, a);
      }`
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 256, 128), mat); m.frustumCulled = false; m.renderOrder = 3;
  return m;
}

/* ---------- aurora curtains (polar) ---------- */
export function makeAurora(p) {
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: p.uni.uTime, uPC: p.uni.uPC, uRp: { value: p.R } },
    vertexShader: LOGV + `varying vec2 vUv; uniform float uTime; void main(){ vUv = uv; vec3 pp = position; float a = uv.x*6.2831; pp.xz *= 1.0 + 0.06*sin(a*5.0 + uTime*0.3) + 0.03*sin(a*13.0 - uTime*0.5); gl_Position = projectionMatrix*modelViewMatrix*vec4(pp,1.0);
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: LOGF + `uniform float uTime; uniform vec3 uPC; uniform float uRp; varying vec2 vUv; ${GLSL_NOISE}
      void main(){
        #include <logdepthbuf_fragment>
        float a = vUv.x*6.2831; float rays = gn(vec3(cos(a)*40.0, sin(a)*40.0, uTime*0.25))*0.5+0.5;
        rays = pow(clamp(rays,0.0,1.0), 2.0)*(0.6+0.4*sin(vUv.x*900.0 + uTime));
        float v = clamp(vUv.y,0.0,1.0); float fall = smoothstep(0.0,0.12,v)*pow(1.0-v, 1.6);
        vec3 c = mix(vec3(0.1,1.0,0.5), vec3(0.6,0.2,1.0), smoothstep(0.35,1.0,v));
        float fade = 1.0 - smoothstep(uRp*1.35, uRp*2.2, length(uPC));
        gl_FragColor = vec4(c*rays*fall*1.6*fade, 1.0);
      }`
  });
  for (const s of [1, -1]) {
    const lat = 0.38, rr = (p.R + 500) * Math.sin(lat), y = (p.R + 300) * Math.cos(lat) * s;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr * 1.05, 520, 256, 1, true), mat);
    m.position.y = y + s * 120; m.frustumCulled = false; m.renderOrder = 4; if (s < 0) m.rotation.x = Math.PI; g.add(m);
  }
  return g;
}
