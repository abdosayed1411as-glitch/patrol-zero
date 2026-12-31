// Unit 9-9 — the mech and its car mode. One body, two forms, 1.2s transform.
import * as THREE from 'three';

const SAND = 0xd8cbb0, SAND_D = 0x9c9382, ORANGE = 0xff7a1a, TEAL = 0x19d3c5, DARK = 0x33363c;
const TRANSFORM_TIME = 1.2;

const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function mat(color, opts = {}) {
  return new THREE.MeshLambertMaterial({ color, ...opts });
}
function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}
function glowMat(color) { return new THREE.MeshBasicMaterial({ color }); }

// soft round blob shadow texture, generated once
function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.26)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
let blobTex = null;

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.mode = 'mech';
    this.modeT = 0;           // 0 = mech, 1 = car
    this.transforming = false;
    this.pos = this.root.position;
    this.pos.set(0, 0, -62);
    this.vel = new THREE.Vector3();
    this.yaw = 0;             // facing +Z, down the street toward the market
    this.vy = 0;
    this.grounded = true;
    this.radius = 1.5;
    this.energy = 100;
    this.cooldown = 0;
    this.dashT = 0;
    this.walkPhase = 0;
    this.recoil = 0;
    this.shakeT = 0;
    this.dust = null;

    this._buildMech();
    this._buildCar();
    this._buildFx();
    this.applyPose(0);
  }

  _buildMech() {
    const g = new THREE.Group();
    this.mech = g;
    this.root.add(g);

    const bodyMat = mat(SAND);
    const darkMat = mat(SAND_D);
    const orangeMat = mat(ORANGE);
    const darkPlate = mat(DARK);

    // torso — wide, heavy, the "work unit" shape from the design
    this.torso = new THREE.Group();
    this.torso.position.y = 2.25;
    g.add(this.torso);

    const chest = box(2.1, 1.35, 1.5, bodyMat);
    this.torso.add(chest);
    // chest plate
    this.torso.add(box(1.5, 0.75, 0.28, orangeMat, 0, 0.12, 0.78));
    // shoulder blocks
    this.torso.add(box(0.62, 0.9, 1.2, darkMat, 1.2, 0.18, 0));
    this.torso.add(box(0.62, 0.9, 1.2, darkMat, -1.2, 0.18, 0));
    // back pack / vents
    this.torso.add(box(1.3, 0.9, 0.5, darkPlate, 0, 0.1, -0.9));
    this.torso.add(box(0.9, 0.12, 0.1, glowMat(TEAL), 0, 0.42, -1.16));
    this.torso.add(box(1.5, 0.1, 0.1, mat(ORANGE), 0, -0.35, -1.16));

    // shoulder pauldrons — the heavy silhouette from the design
    this.wings = new THREE.Group();
    this.torso.add(this.wings);
    for (const side of [-1, 1]) {
      const p = box(0.9, 0.42, 1.35, bodyMat, side * 1.28, 0.62, 0);
      p.rotation.z = side * -0.22;
      this.wings.add(p);
      const stripe = box(0.94, 0.1, 0.3, orangeMat, side * 1.3, 0.78, 0.42);
      stripe.rotation.z = side * -0.22;
      this.wings.add(stripe);
    }
    // hip block
    this.torso.add(box(1.4, 0.5, 1.1, darkMat, 0, -0.85, 0));

    // head with one wide eye
    this.head = new THREE.Group();
    this.head.position.set(0, 0.92, 0.12);
    this.torso.add(this.head);
    this.head.add(box(1.15, 0.58, 0.9, bodyMat));
    this.eye = box(0.9, 0.19, 0.08, glowMat(TEAL), 0, 0.02, 0.47);
    this.head.add(this.eye);
    this.head.add(box(1.15, 0.1, 0.9, darkMat, 0, 0.28, 0));

    // shoulder cannon (right)
    this.cannon = new THREE.Group();
    this.cannon.position.set(1.2, 0.62, 0.05);
    this.torso.add(this.cannon);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 1.7, 8), darkPlate);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.5;
    this.cannon.add(barrel);
    this.cannon.add(box(0.42, 0.42, 0.9, darkMat, 0, 0, -0.1));
    this.cannon.add(box(0.46, 0.1, 0.12, orangeMat, 0, 0.22, 0.3));
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0, 1.42);
    this.cannon.add(this.muzzle);

    // left arm shield — the "shield on the arm" from the design
    this.shieldArm = new THREE.Group();
    this.shieldArm.position.set(-1.35, 0.35, 0.1);
    this.torso.add(this.shieldArm);
    this.shieldArm.add(box(0.28, 1.5, 1.15, darkMat, -0.1, -0.15, 0));
    this.shieldArm.add(box(0.1, 0.34, 0.9, orangeMat, -0.28, 0.25, 0));

    // legs
    this.legs = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.62, 1.62, 0);
      g.add(leg);
      const thigh = box(0.62, 1.0, 0.72, darkMat, 0, -0.5, 0);
      leg.add(thigh);
      const knee = box(0.42, 0.36, 0.66, orangeMat, 0, -1.05, 0.04);
      leg.add(knee);
      const shin = box(0.54, 0.9, 0.62, bodyMat, 0, -1.5, 0);
      leg.add(shin);
      const foot = box(0.72, 0.28, 1.0, darkPlate, 0, -1.98, 0.14);
      leg.add(foot);
      this.legs.push({ group: leg, side });
    }
  }

  _buildCar() {
    const g = new THREE.Group();
    this.car = g;
    this.root.add(g);

    const bodyMat = mat(SAND);
    const darkMat = mat(SAND_D);
    const orangeMat = mat(ORANGE);

    // armored 6-wheel hull
    this.hull = new THREE.Group();
    g.add(this.hull);
    this.hull.add(box(2.5, 0.7, 4.3, bodyMat, 0, 0.95, 0));
    this.hull.add(box(2.1, 0.55, 1.6, darkMat, 0, 1.45, -0.2));   // cab
    this.hull.add(box(2.62, 0.18, 3.4, orangeMat, 0, 1.05, 0.1)); // hazard stripe
    // cage bars over the cab
    for (let i = -2; i <= 2; i++) {
      this.hull.add(box(0.08, 0.5, 0.08, mat(0x3c3f45), i * 0.45, 1.85, -0.9));
    }
    this.hull.add(box(2.2, 0.08, 0.08, mat(0x3c3f45), 0, 2.1, -0.9));
    // headlights become the eye
    this.lampL = box(0.34, 0.14, 0.1, glowMat(TEAL), -0.7, 0.95, 2.16);
    this.lampR = box(0.34, 0.14, 0.1, glowMat(TEAL), 0.7, 0.95, 2.16);
    this.hull.add(this.lampL, this.lampR);
    // front ram plate
    this.hull.add(box(2.3, 0.5, 0.3, mat(0x4a4d54), 0, 0.85, 2.2));

    // six wheels
    this.wheels = [];
    const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.42, 10);
    const wheelMat = mat(0x1d1f23);
    for (const z of [-1.45, 0.1, 1.5]) {
      for (const x of [-1.32, 1.32]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.52, z);
        g.add(w);
        this.wheels.push(w);
      }
    }
  }

  _buildFx() {
    if (!blobTex) blobTex = blobTexture();
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 4.2),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.03;
    this.scene.add(this.shadow);

    this.flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0 })
    );
    this.scene.add(this.flash);

    // transform dust ring
    const ringGeo = new THREE.RingGeometry(0.9, 1.25, 22);
    this.dust = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: 0xd8c9a8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
    }));
    this.dust.rotation.x = -Math.PI / 2;
    this.dust.position.y = 0.06;
    this.scene.add(this.dust);
  }

  get isCar() { return this.mode === 'car'; }

  startTransform() {
    if (this.transforming) return false;
    if (this.energy < 25) return false;
    this.transforming = true;
    this.energy -= 25;
    this.transformDir = this.mode === 'mech' ? 1 : -1;
    this.dust.material.opacity = 0.45;
    this.dust.scale.setScalar(0.35);
    this.shakeT = 0.45;
    return true;
  }

  applyPose(p) {
    const e = easeInOut(p);
    // torso drops and pitches forward, becoming the hull of the car
    this.torso.position.y = lerp(2.25, 1.12, e);
    this.torso.rotation.x = lerp(0, Math.PI * 0.47, e);
    this.torso.scale.set(lerp(1, 1.12, e), lerp(1, 0.62, e), lerp(1, 1.15, e));
    this.head.position.z = lerp(0.12, 0.62, e);
    this.head.rotation.x = lerp(0, 0.25, e);
    this.eye.material.color.setHex(TEAL);
    // legs fold up into the sides
    this.legs.forEach((leg) => {
      leg.group.rotation.x = lerp(0, -1.5, e);
      leg.group.position.y = lerp(1.62, 1.0, e);
      leg.group.position.x = leg.side * lerp(0.62, 1.22, e);
      const s = lerp(1, 0.22, Math.min(1, e * 1.6));
      leg.group.scale.set(1, s, 1);
      leg.group.visible = p < 0.93;
    });
    // cannon folds back along the hull
    this.cannon.rotation.x = lerp(0, -1.25, e);
    this.cannon.position.y = lerp(0.62, 0.3, e);
    this.shieldArm.rotation.z = lerp(0, 1.35, e);
    this.shieldArm.position.x = lerp(-1.35, -1.3, e);
    // car body fades in
    const carIn = Math.max(0, Math.min(1, (p - 0.34) / 0.5));
    this.car.visible = carIn > 0.01;
    this.car.scale.setScalar(0.6 + 0.4 * easeInOut(carIn));
    this.car.position.y = lerp(-0.35, 0, easeInOut(carIn));
    const tuck = Math.max(0, Math.min(1, (p - 0.45) / 0.4));
    this.wings.scale.setScalar(1 - tuck);
    this.wings.visible = tuck < 0.98;
    this.shieldArm.scale.setScalar(1 - tuck);
    this.shieldArm.visible = tuck < 0.98;
    this.cannon.scale.setScalar(1 - tuck * 0.9);
    this.torso.visible = p < 0.9;
    this.mech.visible = p < 0.9;
    this.lampL.material.opacity = 1;
  }

  update(dt, input, colliders, resolve) {
    // ---- transform progress ----
    if (this.transforming) {
      this.modeT += (dt / TRANSFORM_TIME) * this.transformDir;
      if (this.modeT >= 1) { this.modeT = 1; this.transforming = false; this.mode = 'car'; }
      if (this.modeT <= 0) { this.modeT = 0; this.transforming = false; this.mode = 'mech'; }
      this.applyPose(this.modeT);
    }

    const p = this.modeT;
    const car = p > 0.5;
    this.radius = car ? 1.7 : 1.45;

    // ---- energy ----
    this.energy = Math.min(100, this.energy + dt * 9);
    if (this.dashT > 0) this.dashT -= dt;

    // ---- movement ----
    const ix = input.move.x, iz = input.move.y;
    const mag = Math.min(1, Math.hypot(ix, iz));
    const yaw = this.yaw;

    if (car) {
      const maxSpeed = 26;
      const accel = 34;
      // forward speed with light arcade drift
      const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const lateral = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      let fwdSpeed = this.vel.dot(forward);
      let latSpeed = this.vel.dot(lateral);
      fwdSpeed += iz * accel * dt;
      fwdSpeed *= 1 - 1.1 * dt;
      fwdSpeed = THREE.MathUtils.clamp(fwdSpeed, -maxSpeed * 0.45, maxSpeed);
      latSpeed *= 1 - 7 * dt;
      // steering scaled by speed so it feels like a heavy car
      const steerRate = 2.1 * Math.min(1, Math.abs(fwdSpeed) / 9 + 0.18);
      this.yaw -= ix * steerRate * dt * Math.sign(fwdSpeed || 1);
      this.vel.copy(forward).multiplyScalar(fwdSpeed).addScaledVector(lateral, latSpeed);
      if (this.dashT > 0) this.vel.addScaledVector(forward, 18);
    } else {
      const maxSpeed = 7.2;
      const target = new THREE.Vector3();
      if (mag > 0.02) {
        // camera-relative movement
        const camYaw = input.camYaw;
        const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
        const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
        target.set(fx * iz + rx * ix, 0, fz * iz + rz * ix).normalize().multiplyScalar(maxSpeed * mag);
        const wantYaw = Math.atan2(target.x, target.z);
        let d = wantYaw - this.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        this.yaw += THREE.MathUtils.clamp(d, -9 * dt, 9 * dt);
      }
      const blend = 1 - Math.exp(-12 * dt);
      this.vel.x += (target.x - this.vel.x) * blend;
      this.vel.z += (target.z - this.vel.z) * blend;
      if (this.dashT > 0) {
        this.vel.x += Math.sin(this.yaw) * 22 * dt;
        this.vel.z += Math.cos(this.yaw) * 22 * dt;
      }
      // jump
      if (input.jump && this.grounded) { this.vy = 9.2; this.grounded = false; input.jump = false; }
      this.vy -= 26 * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= 0) { this.pos.y = 0; this.vy = 0; this.grounded = true; }
    }

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    if (resolve) resolve(this.pos, this.radius, colliders);
    this.root.rotation.y = this.yaw;

    // ---- walk / wheel animation ----
    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (!car) {
      this.walkPhase += dt * (2.2 + speed * 0.85);
      const swing = Math.sin(this.walkPhase) * Math.min(1, speed / 5) * 0.55;
      if (this.legs[0]) {
        this.legs[0].group.rotation.x = swing;
        this.legs[1].group.rotation.x = -swing;
      }
      this.torso.position.y = lerp(2.25, 1.12, this.modeT) + Math.abs(Math.sin(this.walkPhase)) * 0.06 * Math.min(1, speed / 5);
      this.torso.rotation.z = Math.sin(this.walkPhase) * 0.03 * Math.min(1, speed / 5);
    } else {
      const spin = speed * dt * 2.4;
      this.wheels.forEach((w) => { w.rotation.x -= spin; });
      this.torso.rotation.z = -this.vel.dot(new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))) * 0.006;
    }

    // ---- fx ----
    this.shadow.position.set(this.pos.x, 0.03, this.pos.z);
    this.shadow.scale.setScalar(car ? 1.15 : 1);
    if (this.dust.material.opacity > 0.01) {
      this.dust.material.opacity -= dt * 1.5;
      this.dust.scale.addScalar(dt * 3.4);
      this.dust.position.set(this.pos.x, 0.06, this.pos.z);
    }
    if (this.flash.material.opacity > 0.01) this.flash.material.opacity -= dt * 6;
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.recoil > 0) this.recoil -= dt * 6;
    this.cannon.position.z = -this.recoil * 0.18;
  }

  muzzleWorld(target) {
    return this.muzzle.getWorldPosition(target);
  }
  forward(target) {
    return target.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
  flashAt(pos) {
    this.flash.position.copy(pos);
    this.flash.material.opacity = 0.9;
    this.flash.scale.setScalar(1);
    this.recoil = 1;
  }
}
