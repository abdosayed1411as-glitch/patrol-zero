// Old Town (البلدة القديمة) — low-poly market district for M01.
// Everything is generated: no external assets, one draw call per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PALETTE = {
  sand: 0xd2c7ae,
  sandDark: 0xa09684,
  sandDeep: 0x7d7565,
  orange: 0xff7a1a,
  teal: 0x19d3c5,
  night: 0x12141a,
  asphalt: 0x2a2a2c,
};

// deterministic pseudo random so the district is the same every run
let seed = 20611214;
function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
function pick(arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }

function tintedBox(w, h, d, x, y, z, color, rotY = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rotY) g.rotateY(rotY);
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

export function buildWorld(scene, quality) {
  const group = new THREE.Group();
  scene.add(group);
  const solid = [];      // merged lambert geometry
  const glow = [];       // merged basic (emissive-looking) geometry
  const colliders = [];  // axis aligned boxes for collision

  // ---------- ground ----------
  const groundGeo = new THREE.PlaneGeometry(320, 320, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ color: 0x3a3a3e }));
  ground.name = 'ground';
  ground.position.y = -0.02;
  group.add(ground);

  // plaza floor (lighter stone) around the market
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(26, 24), new THREE.MeshLambertMaterial({ color: 0x4c473a }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.01, 12);
  group.add(plaza);

  // depot pad at the start
  const depotPad = new THREE.Mesh(new THREE.CircleGeometry(11, 18), new THREE.MeshLambertMaterial({ color: 0x42454b }));
  depotPad.rotation.x = -Math.PI / 2;
  depotPad.position.set(0, 0.012, -62);
  group.add(depotPad);

  // ---------- buildings ----------
  const buildingColors = [PALETTE.sand, PALETTE.sandDark, PALETTE.sandDeep, 0xc4b79c, 0xa89c88];
  function building(x, z, w, d, h, opts = {}) {
    const color = opts.color || pick(buildingColors);
    solid.push(tintedBox(w, h, d, x, h / 2, z, color));
    colliders.push({ x, z, hx: w / 2, hz: d / 2 });
    // roof lip
    solid.push(tintedBox(w * 1.06, 0.5, d * 1.06, x, h + 0.2, z, 0x4a4438));
    // window strips
    const strips = Math.max(1, Math.floor(h / 5));
    for (let s = 0; s < strips; s++) {
      const y = 2.6 + s * 4.4;
      if (y > h - 1) break;
      const c = opts.teal ? PALETTE.teal : (rnd() > 0.45 ? 0xffb066 : 0xffd9a0);
      if (rnd() > 0.35) glow.push(tintedBox(w * 0.52, 0.5, 0.12, x, y, z + d / 2 + 0.07, c));
      if (rnd() > 0.5) glow.push(tintedBox(w * 0.4, 0.45, 0.12, x, y + 1.4, z - d / 2 - 0.07, c));
    }
    // awning / mashrabiya
    if (rnd() > 0.5) {
      const aw = w * 0.7;
      solid.push(tintedBox(aw, 0.22, 1.5, x, 3.4, z + d / 2 + 0.75, PALETTE.orange));
      solid.push(tintedBox(aw * 0.9, 0.14, 1.2, x, 2.5, z + d / 2 + 0.6, 0xd8641a));
    }
    return { x, z, w, d, h };
  }

  // street corridor along +Z from depot to plaza, buildings on both sides
  for (let z = -58; z < 4; z += 11) {
    const hL = 7 + rnd() * 11, hR = 7 + rnd() * 13;
    building(-13.5 - rnd() * 3, z, 9 + rnd() * 4, 9, hL, { teal: rnd() > 0.7 });
    building(13.5 + rnd() * 3, z, 9 + rnd() * 4, 9, hR, { teal: rnd() > 0.6 });
  }
  // ring around the plaza
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 7) {
    const r = 31 + rnd() * 4;
    const x = Math.cos(a) * r, z = 12 + Math.sin(a) * r;
    if (Math.abs(x) < 9 && z < 12) continue; // keep the street mouth open
    building(x, z, 8 + rnd() * 6, 8 + rnd() * 6, 8 + rnd() * 14, { teal: rnd() > 0.65 });
  }
  // skyline towers (no collision needed, outside the play field)
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI * 2, r = 78 + rnd() * 40;
    const h = 26 + rnd() * 40;
    const x = Math.cos(a) * r, z = 12 + Math.sin(a) * r;
    solid.push(tintedBox(10 + rnd() * 8, h, 10 + rnd() * 8, x, h / 2, z, 0x2b2c31));
    for (let s = 0; s < 4; s++) {
      glow.push(tintedBox(6, 0.7, 0.3, x, 6 + s * 7, z + 6, s % 2 ? PALETTE.teal : 0x2e6cff));
    }
  }
  // the minaret: the landmark you can see from anywhere
  solid.push(tintedBox(4.2, 30, 4.2, -20, 15, 26, 0xcfc4ad));
  solid.push(tintedBox(5.2, 1.1, 5.2, -20, 30.4, 26, 0xa79d88));
  glow.push(tintedBox(2.4, 2.4, 2.4, -20, 32.2, 26, PALETTE.teal));

  // ---------- market stalls ----------
  const stalls = [[-6, 6], [5, 8], [-4, 18], [7, 17], [0, 24], [-10, 22], [11, 26]];
  for (const [sx, sz] of stalls) {
    const rot = (rnd() - 0.5) * 0.5;
    solid.push(tintedBox(3.4, 0.9, 2.2, sx, 0.45, sz, 0x5c5240, rot));
    solid.push(tintedBox(3.8, 0.16, 2.6, sx, 2.5, sz, PALETTE.orange, rot));
    for (const dx of [-1.5, 1.5]) {
      solid.push(tintedBox(0.12, 2.1, 0.12, sx + dx, 1.35, sz - 0.9, 0x6b6455, rot));
      solid.push(tintedBox(0.12, 2.1, 0.12, sx + dx, 1.35, sz + 0.9, 0x6b6455, rot));
    }
    glow.push(tintedBox(0.9, 0.18, 0.18, sx, 2.1, sz + 1.35, 0xffcf8a, rot));
    colliders.push({ x: sx, z: sz, hx: 1.9, hz: 1.3 });
  }

  // ---------- containers + crates (instanced) ----------
  const containerGeo = new THREE.BoxGeometry(6, 2.6, 2.4);
  const containerMat = new THREE.MeshLambertMaterial({ color: 0x7d5a3c });
  const containerPositions = [
    [-26, 4], [-27, 10], [24, 2], [26, 9], [22, 20], [-24, 18], [-8, -34], [9, -40], [-22, -20], [21, -26],
  ];
  const containers = new THREE.InstancedMesh(containerGeo, containerMat, containerPositions.length);
  const m = new THREE.Matrix4();
  containerPositions.forEach(([x, z], i) => {
    const rot = rnd() * Math.PI;
    m.makeRotationY(rot);
    m.setPosition(x, 1.3, z);
    containers.setMatrixAt(i, m);
    colliders.push({ x, z, hx: 3.2, hz: 3.2 });
  });
  group.add(containers);

  // ---------- street lamps ----------
  const lampPosts = [];
  for (let z = -56; z <= 0; z += 14) { lampPosts.push([-8.6, z], [8.6, z]); }
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 5) {
    lampPosts.push([Math.cos(a) * 23, 12 + Math.sin(a) * 23]);
  }
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 5.2, 5);
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x2f3136 });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampPosts.length);
  lampPosts.forEach(([x, z], i) => { m.makeRotationY(0); m.setPosition(x, 2.6, z); poles.setMatrixAt(i, m); });
  group.add(poles);
  lampPosts.forEach(([x, z]) => glow.push(tintedBox(0.5, 0.5, 0.5, x, 5.3, z, 0xffe0a8)));

  // ---------- depot building (start) ----------
  building(-11, -66, 10, 8, 9, { color: 0x6e6a60 });
  building(11, -66, 10, 8, 9, { color: 0x6e6a60 });
  // signs sit on the inner faces of the depot, out of the start camera
  glow.push(tintedBox(0.16, 1.0, 5.4, -5.9, 7.0, -66, PALETTE.orange));
  glow.push(tintedBox(0.16, 0.6, 3.0, 5.9, 5.2, -66, PALETTE.teal));

  // ---------- commit merged meshes ----------
  const lambert = new THREE.MeshLambertMaterial({ vertexColors: true });
  const emissive = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
  if (solid.length) {
    const mergedSolid = mergeGeometries(solid, false);
    mergedSolid.computeVertexNormals();
    const mesh = new THREE.Mesh(mergedSolid, lambert);
    mesh.name = 'citySolid';
    mesh.frustumCulled = true;
    group.add(mesh);
  }
  if (glow.length) {
    const mergedGlow = mergeGeometries(glow, false);
    const mesh = new THREE.Mesh(mergedGlow, emissive);
    mesh.name = 'cityGlow';
    group.add(mesh);
  }
  // free the source geometries
  solid.forEach((g) => g.dispose());
  glow.forEach((g) => g.dispose());

  return {
    group,
    colliders,
    landmarks: { minaret: new THREE.Vector3(-20, 0, 26) },
  };
}

// Circle-vs-box push out so the mech never walks through a wall.
export function resolveCollisions(pos, radius, colliders) {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const ox = c.hx + radius - Math.abs(dx);
    const oz = c.hz + radius - Math.abs(dz);
    if (ox > 0 && oz > 0) {
      if (ox < oz) pos.x += Math.sign(dx || 1) * ox;
      else pos.z += Math.sign(dz || 1) * oz;
    }
  }
}
