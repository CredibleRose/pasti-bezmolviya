import * as THREE from 'three';

function woodTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
  for (let i = 0; i < 10; i++) { const v = 150 + Math.random() * 30 - 15; g.fillStyle = `rgb(${v},${v * 0.66},${v * 0.42})`; g.fillRect(0, i * 51.2, 512, 51.2); g.fillStyle = 'rgba(30,15,5,.6)'; g.fillRect(0, i * 51.2, 512, 2); for (let k = 0; k < 18; k++) { g.strokeStyle = `rgba(50,25,10,${0.05 + Math.random() * 0.12})`; g.beginPath(); const y = i * 51.2 + Math.random() * 50; g.moveTo(0, y); for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + k) * 2); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); return t;
}

/* A small solar skiff (about 11 m), original design in the style of the galleon. Forward is -Z. */
export function buildShip(env) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: woodTex(), color: 0xc08a60, roughness: 0.55, envMap: env, envMapIntensity: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.5, envMap: env, envMapIntensity: 0.5 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd8a54e, metalness: 1, roughness: 0.28, envMap: env, envMapIntensity: 1.3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd0ff, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.35, envMap: env, envMapIntensity: 1.5 });
  const sail = new THREE.MeshStandardMaterial({ color: 0xffb04a, emissive: 0xff9a2a, emissiveIntensity: 0.9, transparent: true, opacity: 0.72, side: THREE.DoubleSide, roughness: 0.6 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x3f6f9f });
  const prof = [[0, -5.6], [0.45, -5.2], [0.95, -4.2], [1.3, -2.6], [1.45, -0.6], [1.42, 1.4], [1.25, 3.4], [0.95, 4.8], [0.7, 5.4], [0, 5.5]].map(([r, z]) => new THREE.Vector2(r, z));
  const hullG = new THREE.LatheGeometry(prof, 28); hullG.rotateX(Math.PI / 2); hullG.scale(1, 0.72, 1);
  const hull = new THREE.Mesh(hullG, wood); g.add(hull);
  for (const z of [-3.6, -1, 1.8, 4.2]) { const r = z < -3 ? 1.12 : z > 4 ? 0.98 : 1.46; const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 8, 32), brass); t.position.z = z; t.scale.y = 0.72; g.add(t); }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 6.6), dark); deck.position.set(0, 0.62, 0.6); g.add(deck);
  const cab = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass); cab.position.set(0, 0.66, -1.6); cab.scale.set(0.95, 0.85, 1.45); g.add(cab);
  const cabRim = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.06, 6, 32), brass); cabRim.rotation.x = Math.PI / 2; cabRim.position.set(0, 0.66, -1.6); cabRim.scale.set(0.95, 1.45, 1); g.add(cabRim);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.6), new THREE.MeshStandardMaterial({ color: 0x7a1c22, roughness: 0.9 })); seat.position.set(0, 0.95, -1.2); g.add(seat);
  // mast + sail
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5.2, 8), dark); mast.position.set(0, 3.2, 1.4); g.add(mast);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([0, 5.6, 1.35, 0, 1.0, 1.35, 0.35, 1.2, 4.6, 0, 5.6, 1.35, 0.35, 1.2, 4.6, 0, 1.0, 1.35].map((v, i) => v), 3)); sg.computeVertexNormals();
  const s1 = new THREE.Mesh(sg, sail); g.add(s1);
  // wings (solar fins)
  for (const sd of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(sd * 1.3, 0.2, 0.8); w.rotation.z = sd * -0.18; g.add(w);
    const shape = new THREE.Shape([new THREE.Vector2(0, -1.2), new THREE.Vector2(4.6, 0.6), new THREE.Vector2(4.2, 2.2), new THREE.Vector2(0, 1.6)]);
    const wg = new THREE.ShapeGeometry(shape); wg.rotateX(-Math.PI / 2); if (sd < 0) wg.scale(-1, 1, 1);
    w.add(new THREE.Mesh(wg, sail));
    for (const [a, b] of [[[0, 0, 1.2], [sd * 4.6, 0, -0.6]], [[0, 0, -1.6], [sd * 4.2, 0, -2.2]], [[sd * 4.6, 0, -0.6], [sd * 4.2, 0, -2.2]]]) {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b); const L = A.distanceTo(B);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, L, 6), brass); rod.position.copy(A).add(B).multiplyScalar(0.5); rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); w.add(rod);
    }
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: sd < 0 ? 0xff2a2a : 0x2aff6a })); nav.position.set(sd * 4.6, 0, -0.6); w.add(nav);
  }
  // engine
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 1.2, 20, 1, true), brass); noz.rotation.x = Math.PI / 2; noz.position.set(0, 0, 5.9); g.add(noz);
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), glow); core.position.set(0, 0, 6.4); g.add(core);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x4f90d0, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.5, 4, 16, 1, true), flameMat); flame.rotation.x = -Math.PI / 2; flame.position.set(0, 0, 8.4); g.add(flame);
  // landing legs
  const legs = new THREE.Group(); g.add(legs);
  for (const [x, z] of [[-1.1, -2.6], [1.1, -2.6], [-1.1, 3.0], [1.1, 3.0]]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 6), dark); l.position.set(x, -1.05, z); legs.add(l);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 12), brass); f.position.set(x, -1.75, z); legs.add(f);
  }
  const lamp = new THREE.PointLight(0xffc27a, 6, 30, 2); lamp.position.set(0, -0.4, -4.5); g.add(lamp);
  g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return { group: g, flame, flameMat, legs, mats: [wood, dark, brass], bottom: 1.8 };
}
