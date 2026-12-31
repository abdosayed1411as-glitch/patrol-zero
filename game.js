// PATROL ZERO — Milestone 1: M01 "Cold Start".
import * as THREE from 'three';
import { buildWorld, resolveCollisions } from './world.js';
import { Player } from './player.js';
import { GameAudio } from './audio.js';
import { t, setLang, applyStatic, getLang } from './i18n.js';

const QUALITY = {
  low:    { dpr: 1.0, aa: false, fogFar: 150, particles: 40 },
  medium: { dpr: 1.4, aa: true,  fogFar: 185, particles: 70 },
  high:   { dpr: 2.0, aa: true,  fogFar: 220, particles: 100 },
};

const $ = (id) => document.getElementById(id);
const state = {
  mode: 'menu',            // menu | play | paused | end
  quality: 'medium',
  sens: 1,
  stage: 'reach',          // reach | beacons | return | done
  kills: 0,
  beaconsDown: 0,
  time: 0,
  armor: 100,
  shield: 60,
  ammo: 240,
  heat: 0,
  locked: null,
  over: false,
};

const audio = new GameAudio();
let renderer, scene, camera, clock, world, player;
let beacons = [], drones = [], bullets = [], ebullets = [], sparks = [], marker;
let lastHud = 0, hudAcc = 0, frames = 0, fpsTime = 0, fps = 60;
const input = {
  move: { x: 0, y: 0 }, fire: false, jump: false, dash: false, target: false,
  transform: false, camYaw: 0, look: { x: 0, y: 0 },
};

// ---------------------------------------------------------------- scene setup
function initScene() {
  const q = QUALITY[state.quality];
  renderer = new THREE.WebGLRenderer({ antialias: q.aa, powerPreference: 'high-performance', alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  $('app').insertBefore(renderer.domElement, $('menu'));

  scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0x2b2836, 55, q.fogFar);

  camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 400);
  camera.position.set(0, 6.6, -69);

  const hemi = new THREE.HemisphereLight(0x9fb0c6, 0x5a4630, 1.15);
  scene.add(hemi);
  scene.add(new THREE.AmbientLight(0x6a6258, 0.55));
  const key = new THREE.DirectionalLight(0xffc48c, 2.3);
  key.position.set(-28, 52, 46);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x19d3c5, 0.12);
  rim.position.set(40, 20, -35);
  scene.add(rim);

  world = buildWorld(scene, state.quality);
  player = new Player(scene);
  buildBeacons();
  buildMarker();

  clock = new THREE.Clock();
  window.addEventListener('resize', onResize);
}

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0e1119');
  g.addColorStop(0.45, '#1e2230');
  g.addColorStop(0.72, '#4a3346');
  g.addColorStop(0.86, '#7a4634');
  g.addColorStop(1, '#2a2430');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function onResize() {
  if (!renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// ---------------------------------------------------------------- mission props
function buildBeacons() {
  const spots = [[-13, 20], [14, 22]];
  const towerMat = new THREE.MeshLambertMaterial({ color: 0x53565c });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
  spots.forEach(([x, z], i) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 0.6, 8), towerMat);
    base.position.y = 0.3;
    g.add(base);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.2, 1.1), towerMat);
    tower.position.y = 3;
    g.add(tower);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), coreMat);
    core.position.y = 6.1;
    g.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.08, 5, 14), new THREE.MeshBasicMaterial({ color: 0x19d3c5 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 6.1;
    g.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.5, 26, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = 13;
    g.add(beam);
    scene.add(g);
    beacons.push({ group: g, core, ring, hp: 200, maxHp: 200, alive: true, pos: new THREE.Vector3(x, 4, z), spawnT: 3 + i * 2 });
    world.colliders.push({ x, z, hx: 1.7, hz: 1.7 });
  });
}

function buildMarker() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.7, 26),
    new THREE.MeshBasicMaterial({ color: 0x19d3c5, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  g.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 9, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x19d3c5, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 4.5;
  g.add(beam);
  g.position.set(0, 0, 12);
  scene.add(g);
  marker = { group: g, ring };
}

function setStage(stage) {
  state.stage = stage;
  const p = new THREE.Vector3();
  if (stage === 'reach') p.set(0, 0, 12);
  if (stage === 'return') p.set(0, 0, -58);
  marker.group.position.copy(p);
  marker.group.visible = stage === 'reach' || stage === 'return';
}

// ---------------------------------------------------------------- drones
const GEO = {};
function droneGeo() {
  if (!GEO.body) {
    GEO.body = new THREE.OctahedronGeometry(0.78, 0);
    GEO.arm = new THREE.BoxGeometry(1.9, 0.1, 0.16);
    GEO.rotor = new THREE.TorusGeometry(0.4, 0.06, 4, 10);
    GEO.eye = new THREE.SphereGeometry(0.17, 6, 5);
    GEO.core = new THREE.SphereGeometry(0.1, 5, 4);
  }
  return GEO;
}
const droneMats = {
  body: new THREE.MeshLambertMaterial({ color: 0x5d646e }),
  dark: new THREE.MeshLambertMaterial({ color: 0x24272c }),
  orange: new THREE.MeshLambertMaterial({ color: 0xff7a1a }),
  eye: new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
  rotor: new THREE.MeshBasicMaterial({ color: 0x8a8f98, transparent: true, opacity: 0.55 }),
};

function spawnDrone(x, y, z) {
  const g = droneGeo();
  const root = new THREE.Group();
  root.position.set(x, y, z);
  const body = new THREE.Mesh(g.body, droneMats.body);
  body.scale.set(1, 0.7, 1.15);
  root.add(body);
  root.add(new THREE.Mesh(g.eye, droneMats.eye)).position.set(0, 0.1, 0.72);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Mesh(g.arm, droneMats.dark);
    arm.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
    arm.position.y = 0.18;
    root.add(arm);
    const rotor = new THREE.Mesh(g.rotor, droneMats.rotor);
    rotor.rotation.x = Math.PI / 2;
    rotor.position.set(Math.sin(arm.rotation.y) * 0.95, 0.22, Math.cos(arm.rotation.y) * 0.95);
    root.add(rotor);
  }
  const belly = new THREE.Mesh(g.core, droneMats.orange);
  belly.position.y = -0.5;
  root.add(belly);
  scene.add(root);
  const d = {
    root, hp: 30, alive: true, bob: Math.random() * 6.28, fireT: 1.5 + Math.random() * 2,
    vel: new THREE.Vector3(), offset: new THREE.Vector3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8),
    pos: root.position,
  };
  drones.push(d);
  return d;
}

function updateDrones(dt) {
  const ppos = player.pos;
  for (const d of drones) {
    if (!d.alive) continue;
    d.bob += dt * 2;
    const toPlayer = new THREE.Vector3().subVectors(ppos, d.pos);
    const dist = toPlayer.length();
    toPlayer.normalize();
    const want = new THREE.Vector3().copy(ppos).addScaledVector(toPlayer, -13).add(d.offset);
    want.y = 4.6 + Math.sin(d.bob) * 0.7;
    const dir = new THREE.Vector3().subVectors(want, d.pos);
    const step = Math.min(1, dt * 1.4);
    d.pos.addScaledVector(dir, step);
    d.root.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
    d.root.rotation.z = -dir.x * 0.03;
    // shoot
    d.fireT -= dt;
    if (d.fireT <= 0 && dist < 46) {
      d.fireT = 2.1 + Math.random() * 1.4;
      const from = d.pos.clone();
      const aim = new THREE.Vector3().subVectors(ppos, from).normalize();
      aim.y += 0.02;
      spawnEBullet(from, aim);
    }
  }
  // cleanup dead
  for (let i = drones.length - 1; i >= 0; i--) {
    if (!drones[i].alive) {
      scene.remove(drones[i].root);
      drones.splice(i, 1);
    }
  }
}

function killDrone(d) {
  d.alive = false;
  state.kills++;
  burst(d.pos.clone(), 0xff7a1a, 14);
  audio.explode();
}

// ---------------------------------------------------------------- projectiles
const BULLET_SPEED = 92;
function spawnBullet(from, dir, target) {
  let b = bullets.find((x) => !x.alive);
  if (!b) {
    if (bullets.length > 70) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.4),
      new THREE.MeshBasicMaterial({ color: 0xffd28a }));
    scene.add(mesh);
    b = { mesh, alive: false, vel: new THREE.Vector3(), life: 0, target: null };
    bullets.push(b);
  }
  b.alive = true;
  b.life = 1.3;
  b.target = target || null;
  b.mesh.visible = true;
  b.mesh.position.copy(from);
  b.vel.copy(dir).normalize().multiplyScalar(BULLET_SPEED);
  b.mesh.lookAt(from.clone().add(dir));
}

function spawnEBullet(from, dir) {
  let b = ebullets.find((x) => !x.alive);
  if (!b) {
    if (ebullets.length > 60) return;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xff5a3c }));
    scene.add(mesh);
    b = { mesh, alive: false, vel: new THREE.Vector3(), life: 0 };
    ebullets.push(b);
  }
  b.alive = true;
  b.life = 3.4;
  b.mesh.visible = true;
  b.mesh.position.copy(from);
  b.vel.copy(dir).normalize().multiplyScalar(26);
}

function updateBullets(dt) {
  const tmp = new THREE.Vector3();
  for (const b of bullets) {
    if (!b.alive) continue;
    b.life -= dt;
    // light aim assist toward a locked target
    if (b.target && b.target.alive) {
      const desired = tmp.subVectors(b.target.pos, b.mesh.position).normalize().multiplyScalar(BULLET_SPEED);
      b.vel.lerp(desired, Math.min(1, dt * 3.2));
    }
    b.mesh.position.addScaledVector(b.vel, dt);
    let hit = false;
    for (const d of drones) {
      if (!d.alive) continue;
      if (d.pos.distanceToSquared(b.mesh.position) < 2.6) {
        d.hp -= 12;
        burst(b.mesh.position.clone(), 0xffd28a, 4);
        audio.hit();
        if (d.hp <= 0) killDrone(d);
        hit = true;
        break;
      }
    }
    if (!hit) {
      for (const bc of beacons) {
        if (!bc.alive) continue;
        if (bc.pos.distanceToSquared(b.mesh.position) < 12) {
          bc.hp -= 10;
          burst(b.mesh.position.clone(), 0xff7a1a, 5);
          audio.hit();
          if (bc.hp <= 0) destroyBeacon(bc);
          hit = true;
          break;
        }
      }
    }
    if (hit || b.life <= 0) { b.alive = false; b.mesh.visible = false; }
  }

  for (const b of ebullets) {
    if (!b.alive) continue;
    b.life -= dt;
    b.mesh.position.addScaledVector(b.vel, dt);
    const d2 = b.mesh.position.distanceToSquared(player.pos.clone().setY(player.pos.y + 1.6));
    if (d2 < (player.radius + 0.5) * (player.radius + 0.5)) {
      damagePlayer(9);
      burst(b.mesh.position.clone(), 0xff5a3c, 5);
      b.alive = false; b.mesh.visible = false;
      continue;
    }
    if (b.life <= 0 || b.mesh.position.y < 0.2) { b.alive = false; b.mesh.visible = false; }
  }
}

// ---------------------------------------------------------------- sparks
function burst(pos, color, count) {
  const max = QUALITY[state.quality].particles;
  for (let i = 0; i < count; i++) {
    if (sparks.length >= max) break;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12),
      new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.copy(pos);
    scene.add(m);
    sparks.push({
      mesh: m, life: 0.5 + Math.random() * 0.35,
      vel: new THREE.Vector3((Math.random() - 0.5) * 16, Math.random() * 10, (Math.random() - 0.5) * 16),
    });
  }
}

function updateSparks(dt) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.life -= dt;
    s.vel.y -= 26 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    s.mesh.material.opacity = Math.max(0, s.life * 2);
    s.mesh.rotation.x += dt * 6;
    if (s.life <= 0) {
      scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      s.mesh.material.dispose();
      sparks.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- damage / mission
function damagePlayer(amount) {
  if (state.over) return;
  let dmg = amount;
  if (state.shield > 0) {
    const absorbed = Math.min(state.shield, dmg);
    state.shield -= absorbed;
    dmg -= absorbed;
    state.shieldDelay = 3.2;
  }
  if (dmg > 0) {
    state.armor -= dmg;
    $('dmgflash').classList.add('hit');
    setTimeout(() => $('dmgflash').classList.remove('hit'), 160);
    audio.hurt();
    if (state.armor <= 25) toast(t('toast.lowArmor'), null, 1.2);
  }
  if (state.armor <= 0) {
    state.armor = 0;
    endGame(false);
  }
}

function destroyBeacon(bc) {
  bc.alive = false;
  bc.group.visible = false;
  state.beaconsDown++;
  burst(bc.pos.clone(), 0xff7a1a, 22);
  audio.explode();
  if (state.beaconsDown === 1) toast(t('toast.beacon'), t('toast.beaconSub'));
  if (state.beaconsDown >= beacons.length) {
    setStage('return');
    toast(t('toast.return'), t('toast.returnSub'));
  }
}

function toast(main, sub, dur = 2.6) {
  const el = $('toast');
  el.innerHTML = main + (sub ? '<small>' + sub + '</small>' : '');
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), dur * 1000);
}

// ---------------------------------------------------------------- input
function setupInput() {
  const stick = $('stick');
  const knob = $('knob');
  let stickId = null;
  const R = 52;

  const stickMove = (e) => {
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(1, len / R);
    dx = (dx / len) * clamped; dy = (dy / len) * clamped;
    input.move.x = dx;
    input.move.y = -dy;
    knob.style.transform = `translate(${dx * R * 0.7}px,${dy * R * 0.7}px)`;
  };
  stick.addEventListener('pointerdown', (e) => {
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    stickMove(e);
    e.preventDefault();
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) stickMove(e); });
  const stickEnd = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    input.move.x = 0; input.move.y = 0;
    knob.style.transform = 'translate(0,0)';
  };
  stick.addEventListener('pointerup', stickEnd);
  stick.addEventListener('pointercancel', stickEnd);

  // action buttons
  document.querySelectorAll('.tbtn').forEach((btn) => {
    const act = btn.dataset.act;
    const down = (e) => {
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      if (act === 'fire') input.fire = true;
      else input[act] = true;
      btn.classList.add('on');
    };
    const up = (e) => {
      if (act === 'fire') input.fire = false;
      btn.classList.remove('on');
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
  });

  // camera drag on the 3D canvas
  let lookId = null, lastX = 0;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    lookId = e.pointerId; lastX = e.clientX;
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    input.camYaw -= dx * 0.006 * state.sens;
    input.manualCam = 1.6;
  });
  const lookEnd = () => { lookId = null; };
  renderer.domElement.addEventListener('pointerup', lookEnd);
  renderer.domElement.addEventListener('pointercancel', lookEnd);

  // keyboard (desktop testing)
  const keys = {};
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space') input.jump = true;
    if (e.code === 'ShiftLeft') input.dash = true;
    if (e.code === 'KeyQ') input.transform = true;
    if (e.code === 'KeyE') input.target = true;
    if (e.code === 'KeyF') input.fire = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'KeyF') input.fire = false;
  });
  setInterval(() => {
    if (state.mode !== 'play') return;
    let x = 0, y = 0;
    if (keys['KeyA'] || keys['ArrowLeft']) x -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) x += 1;
    if (keys['KeyW'] || keys['ArrowUp']) y += 1;
    if (keys['KeyS'] || keys['ArrowDown']) y -= 1;
    if (x || y || (input.move.x === 0 && input.move.y === 0)) { input.move.x = x; input.move.y = y; }
  }, 33);
}

// ---------------------------------------------------------------- camera
const camTarget = new THREE.Vector3();
function updateCamera(dt) {
  const car = player.modeT > 0.5;
  if (input.manualCam > 0) input.manualCam -= dt;
  else {
    // auto-follow behind the unit
    let d = player.yaw - input.camYaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    input.camYaw += d * Math.min(1, dt * 2.4);
  }
  const yaw = input.camYaw;
  const dist = car ? 13.5 : 11.2;
  const height = car ? 5.8 : 6.4;
  const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  camTarget.copy(player.pos).addScaledVector(fwd, -dist);
  camTarget.y = player.pos.y + height;
  const k = 1 - Math.exp(-7 * dt);
  camera.position.lerp(camTarget, k);
  const shake = player.shakeT > 0 ? player.shakeT * 0.7 : 0;
  camera.position.x += (Math.random() - 0.5) * shake;
  camera.position.y += (Math.random() - 0.5) * shake;
  const look = new THREE.Vector3().copy(player.pos).addScaledVector(fwd, 4.5);
  look.y = player.pos.y + 2.4;
  camera.lookAt(look);
  const targetFov = car ? 66 : 58;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- combat
let fireCooldown = 0, overheat = false, carFireWarn = 0;
function tryFire(dt) {
  fireCooldown -= dt;
  if (!input.fire) return;
  if (player.modeT > 0.2) {
    if (carFireWarn <= 0) { toast(t('toast.carFire'), null, 1.2); carFireWarn = 2.5; }
    carFireWarn -= dt;
    return;
  }
  if (overheat || fireCooldown > 0 || state.ammo <= 0) {
    if (state.ammo <= 0 && fireCooldown <= 0) { toast(t('toast.noAmmo'), null, 1.2); fireCooldown = 1.5; }
    return;
  }
  fireCooldown = 0.115;
  state.ammo--;
  state.heat = Math.min(110, state.heat + 7.5);
  const from = player.muzzleWorld(new THREE.Vector3());
  const dir = new THREE.Vector3();
  const locked = state.locked && state.locked.alive ? state.locked : null;
  if (locked) dir.subVectors(locked.pos, from).normalize();
  else player.forward(dir);
  spawnBullet(from, dir, locked);
  player.flashAt(from);
  audio.shoot();
}

function tryTarget() {
  let best = null, bestD = 80;
  for (const d of drones) {
    if (!d.alive) continue;
    const dist = d.pos.distanceTo(player.pos);
    if (dist < bestD) { bestD = dist; best = d; }
  }
  state.locked = best;
  if (best) { audio.lock(); toast(t('toast.locked'), null, 1.0); }
}

// ---------------------------------------------------------------- HUD
function updateHud(dt) {
  const armorPct = Math.max(0, state.armor) / 100;
  const shieldPct = Math.max(0, state.shield) / 60;
  $('armorfill').style.transform = `scaleX(${armorPct})`;
  $('shieldfill').style.transform = `scaleX(${shieldPct})`;
  $('heatfill').style.width = Math.min(100, state.heat) + '%';
  $('heatwrap').classList.toggle('over', overheat);

  hudAcc += dt;
  if (hudAcc < 0.12) return;
  hudAcc = 0;
  $('armornum').textContent = Math.max(0, Math.round(state.armor));
  $('shieldnum').textContent = Math.max(0, Math.round(state.shield));
  $('ammonum').textContent = state.ammo;

  let txt = '';
  const d = Math.round(player.pos.distanceTo(marker.group.position));
  if (state.stage === 'reach') txt = t('obj.reach') + ' · ' + d + 'm';
  else if (state.stage === 'beacons') txt = t('obj.beacons') + ' · ' + (beacons.length - state.beaconsDown) + '/2';
  else if (state.stage === 'return') txt = t('obj.return') + ' · ' + d + 'm';
  else txt = t('obj.done');
  $('objtext').textContent = txt;
  $('objkicker').textContent = t('hud.objective');

  const transLabel = $('transbtn').querySelector('.sub');
  if (transLabel) transLabel.textContent = player.modeT > 0.5 ? 'CAR' : t('btn.transform');
  $('transbtn').classList.toggle('busy', player.transforming || player.energy < 25);
  $('touch').querySelector('.fire').classList.toggle('off', player.modeT > 0.2);
  $('reticle').classList.toggle('locked', !!(state.locked && state.locked.alive));
}

// ---------------------------------------------------------------- mission / loop
function updateMission(dt) {
  const dist = player.pos.distanceTo(marker.group.position);
  if (state.stage === 'reach' && dist < 11) {
    setStage('beacons');
    toast(t('toast.market'), t('toast.marketSub'), 3.4);
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      spawnDrone(Math.cos(a) * 20, 5, 12 + Math.sin(a) * 20);
    }
  } else if (state.stage === 'return' && dist < 10) {
    endGame(true);
  }

  // beacons keep releasing drones while they stand
  for (const bc of beacons) {
    if (!bc.alive) continue;
    bc.spawnT -= dt;
    bc.ring.rotation.z += dt * 1.4;
    bc.core.scale.setScalar(1 + Math.sin(performance.now() * 0.004) * 0.08);
    if (bc.spawnT <= 0 && drones.length < 7 && state.stage !== 'reach') {
      bc.spawnT = 6.5;
      spawnDrone(bc.pos.x + (Math.random() - 0.5) * 4, 5.5, bc.pos.z + (Math.random() - 0.5) * 4);
    }
  }
  if (marker.group.visible) {
    marker.ring.rotation.z += dt * 0.8;
    marker.group.position.y = Math.sin(performance.now() * 0.002) * 0.08;
  }
}

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, clock.getDelta());

  if (state.mode === 'play') {
    state.time += dt;

    // consumable actions
    if (input.transform) {
      input.transform = false;
      if (player.startTransform()) audio.transform();
    }
    if (input.target) { input.target = false; tryTarget(); }
    if (input.dash) {
      input.dash = false;
      if (player.energy >= 20 && player.dashT <= 0) {
        player.energy -= 20;
        player.dashT = 0.34;
        player.shakeT = Math.max(player.shakeT, 0.18);
        audio.ui();
      }
    }

    player.update(dt, input, world.colliders, resolveCollisions);
    tryFire(dt);

    // heat
    state.heat = Math.max(0, state.heat - dt * 22);
    if (state.heat >= 100) overheat = true;
    if (overheat && state.heat < 42) overheat = false;

    // shield regen
    if (state.shieldDelay > 0) state.shieldDelay -= dt;
    else state.shield = Math.min(60, state.shield + dt * 11);

    updateDrones(dt);
    updateBullets(dt);
    updateSparks(dt);
    updateMission(dt);
    if (state.locked && !state.locked.alive) state.locked = null;
    updateCamera(dt);
    updateHud(dt);

    frames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) { fps = frames / fpsTime; frames = 0; fpsTime = 0; if (debug) $('fps').textContent = fps.toFixed(0) + ' fps'; }
  } else {
    updateCamera(dt);
    updateSparks(dt);
    if (marker.group.visible) marker.ring.rotation.z += dt * 0.5;
  }
  renderer.render(scene, camera);
  if (debug) {
    frames2++;
    if (frames2 % 20 === 0) {
      const info = renderer.info.render;
      const txt = fps.toFixed(0) + 'fps tris=' + info.triangles + ' calls=' + info.calls +
        ' cam=' + camera.position.toArray().map((n) => n.toFixed(1)).join(',') +
        ' ply=' + player.pos.toArray().map((n) => n.toFixed(1)).join(',');
      $('fps').textContent = txt;
      document.title = txt;
    }
  }
}
let frames2 = 0;

let debug = false;

// ---------------------------------------------------------------- lifecycle
function clearDynamic() {
  drones.forEach((d) => scene.remove(d.root));
  drones = [];
  bullets.forEach((b) => { b.alive = false; b.mesh.visible = false; });
  ebullets.forEach((b) => { b.alive = false; b.mesh.visible = false; });
  sparks.forEach((s) => { scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); });
  sparks = [];
}

function resetGame() {
  clearDynamic();
  state.kills = 0;
  state.beaconsDown = 0;
  state.time = 0;
  state.armor = 100;
  state.shield = 60;
  state.shieldDelay = 0;
  state.ammo = 240;
  state.heat = 0;
  state.over = false;
  state.locked = null;
  overheat = false;
  player.pos.set(0, 0, -58);
  player.vel.set(0, 0, 0);
  player.yaw = 0;
  player.mode = 'mech';
  player.modeT = 0;
  player.transforming = false;
  player.energy = 100;
  player.applyPose(0);
  input.camYaw = 0;
  camera.position.set(0, 6.6, -69);
  beacons.forEach((bc) => {
    bc.alive = true;
    bc.hp = bc.maxHp;
    bc.group.visible = true;
    bc.spawnT = 4 + Math.random() * 3;
  });
  setStage('reach');
  // two drones waiting on the street so the first fight is close
  spawnDrone(-6, 5, -34);
  spawnDrone(7, 5.5, -26);
}

function startGame() {
  audio.start();
  audio.resume();
  $('menu').classList.add('hidden');
  $('settings').classList.add('hidden');
  $('end').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('touch').classList.remove('hidden');
  $('pausebtn').classList.remove('hidden');
  state.mode = 'play';
  resetGame();
  clock.getDelta();
  toast(t('toast.engine'), t('toast.engineSub'), 3.2);
}

function endGame(win) {
  if (state.over) return;
  state.over = true;
  state.mode = 'end';
  input.fire = false;
  $('verdict').textContent = win ? t('verdict.win') : t('verdict.fail');
  $('verdict').classList.toggle('fail', !win);
  $('endtitle').textContent = t('mission.name');
  $('sttime').textContent = Math.floor(state.time / 60) + ':' + String(Math.floor(state.time % 60)).padStart(2, '0');
  $('stkills').textContent = state.kills;
  $('starmor').textContent = Math.round(state.armor);
  $('stbeacons').textContent = state.beaconsDown + '/' + beacons.length;
  $('end').classList.remove('hidden');
  $('touch').classList.add('hidden');
  $('pausebtn').classList.add('hidden');
  if (win) audio.win(); else audio.fail();
}

function toMenu() {
  state.mode = 'menu';
  state.over = false;
  $('end').classList.add('hidden');
  $('settings').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('pausebtn').classList.add('hidden');
  $('menu').classList.remove('hidden');
}

// ---------------------------------------------------------------- UI wiring
function setQuality(q) {
  state.quality = q;
  document.querySelectorAll('#gfxseg button').forEach((b) => b.classList.toggle('on', b.dataset.gfx === q));
  if (renderer) {
    const preset = QUALITY[q];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.dpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (scene.fog) scene.fog.far = preset.fogFar;
  }
  try { localStorage.setItem('pz.quality', q); } catch (e) {}
}

function wireUi() {
  $('startbtn').addEventListener('click', () => { audio.start(); audio.ui(); startGame(); });
  $('settingsbtn').addEventListener('click', () => { audio.ui(); $('settings').classList.remove('hidden'); });
  $('howbtn').addEventListener('click', () => {
    audio.ui();
    toast(t('btn.transform') + ' · ' + t('btn.fire'), t('menu.hint'), 4);
  });
  $('settingsclose').addEventListener('click', () => { audio.ui(); $('settings').classList.add('hidden'); if (state.mode === 'paused') { state.mode = 'play'; } });
  $('pausebtn').addEventListener('click', () => {
    if (state.mode === 'play') { state.mode = 'paused'; $('settings').classList.remove('hidden'); audio.ui(); }
    else if (state.mode === 'paused') { state.mode = 'play'; $('settings').classList.add('hidden'); }
  });
  $('againbtn').addEventListener('click', () => { audio.ui(); startGame(); });
  $('menubtn').addEventListener('click', () => { audio.ui(); toMenu(); });

  document.querySelectorAll('.langbar button, #langseg button').forEach((b) => {
    b.addEventListener('click', () => {
      setLang(b.dataset.lang);
      document.querySelectorAll('.langbar button, #langseg button').forEach((x) => x.classList.toggle('on', x.dataset.lang === b.dataset.lang));
      try { localStorage.setItem('pz.lang', b.dataset.lang); } catch (e) {}
      $('objtext').textContent = '';
      audio.ui();
    });
  });
  document.querySelectorAll('#gfxseg button').forEach((b) => b.addEventListener('click', () => setQuality(b.dataset.gfx)));
  document.querySelectorAll('#sndseg button').forEach((b) => {
    b.addEventListener('click', () => {
      const on = b.dataset.snd === 'on';
      audio.setOn(on);
      document.querySelectorAll('#sndseg button').forEach((x) => x.classList.toggle('on', x === b));
    });
  });
  const sens = $('sens');
  sens.addEventListener('input', () => { state.sens = parseFloat(sens.value); });
}

// ---------------------------------------------------------------- boot
function boot() {
  debug = /[?&]debug/.test(location.search);
  window.addEventListener('error', (e) => {
    const box = $('err');
    box.style.display = 'block';
    box.textContent = 'ERR: ' + (e.message || e.error) + ' @ ' + (e.filename || '') + ':' + (e.lineno || '');
  });
  initScene();
  setupInput();
  wireUi();
  applyStatic();
  try {
    const q = localStorage.getItem('pz.quality');
    if (q && QUALITY[q]) setQuality(q);
    const l = localStorage.getItem('pz.lang');
    if (l) { setLang(l); document.querySelectorAll('.langbar button, #langseg button').forEach((x) => x.classList.toggle('on', x.dataset.lang === l)); }
  } catch (e) {}
  clock = new THREE.Clock();
  if (/[?&]free/.test(location.search)) {
    camera.position.set(46, 62, 46);
    camera.lookAt(0, 0, 0);
    scene.fog = null;
  }
  if (debug) window.__THREE = THREE;
  if (debug) window.__pz = { player, state, beacons, get drones() { return drones; }, spawnDrone, input, setStage, endGame, startGame, camera, scene, renderer };
  if (/[?&]autostart/.test(location.search)) startGame();
  tick();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
