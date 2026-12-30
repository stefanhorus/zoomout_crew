import * as THREE from "three";
import { Builder, GLASS, LIGHT, NIGHT_LIGHT, WINDOWS, type Look } from "./builder";
import { sign } from "./city-kit";
import { TOWER_BRIDGE, towerDeck } from "./city-london";
import { ledWall } from "./fx";
import { Puppet, STAND, limbTo, mixPose, type Outfit, type Pose } from "./figure";
import { ROAD_CAR, SPOTS, TUNNEL_HILL, VIADUCT, polar } from "./layout";
import { DEG, TAU, clamp, damp, smooth } from "./math";
import { bike, roadHeight, wheel } from "./props";
import { S, circuit, pick, type Shot, type Stage, type V3 } from "./stage";

// Londra: reclama One Society (bicicleta, autobuzul, pista, rolele, metroul) și noaptea de la Ministry of Sound

const TRACK = { turn: -27 * DEG + Math.PI / 2, half: 21, radius: 17.5, lane: 1.22, lanes: 8 };
function paintTrack(ctx: CanvasRenderingContext2D) {
  const t = TRACK;
  const oval = (r: number, fill?: string) => {
    ctx.beginPath();
    ctx.arc(t.half, 0, r, -Math.PI / 2, Math.PI / 2);
    ctx.arc(-t.half, 0, r, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.closePath();
    if (!fill) return;
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ctx.save();
  ctx.translate(SPOTS.track.x, SPOTS.track.z);
  ctx.rotate(-t.turn);
  const outer = t.radius + t.lanes * t.lane;
  oval(outer + 7, "#7f7a70");
  oval(outer, "#a63c28");
  oval(t.radius, "#4f6b38");
  ctx.save();
  oval(t.radius);
  ctx.clip();
  ctx.fillStyle = "rgba(120,150,80,.35)";
  for (let x = -48; x < 48; x += 8) ctx.fillRect(x, -30, 4, 60);
  ctx.restore();
  ctx.strokeStyle = "rgba(245,240,230,.85)";
  ctx.lineWidth = 0.35;
  ctx.strokeRect(-19, -13, 38, 26);
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(0, 13);
  ctx.moveTo(4.5, 0);
  ctx.arc(0, 0, 4.5, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = "#f5f0e6";
  ctx.fillRect(-18.6, t.radius, 0.6, t.lanes * t.lane); // linia de start
  ctx.restore();
}

// Linia de start (reclama One Society de pe pista de atletism)
export function track(stage: Stage) {
  const { builder: b, lamps } = stage.city;
  const p = SPOTS.track;
  const turn = TRACK.turn;
  stage.open(p, 320);
  stage.light(p, 58, "rgba(222,232,255,.78)", 0.5);
  stage.paint((q) => paintTrack(q.ctx));
  const r = stage.r;
  const lane = (n: number) => TRACK.radius + (n + 0.5) * TRACK.lane;
  b.at(p.x, 0, p.z, () => {
    // liniile culoarelor
    const white: Look = { c: "#f5f0e6" };
    for (let n = 0; n <= TRACK.lanes; n++) {
      const rad = TRACK.radius + n * TRACK.lane;
      const at = (k: number, rr: number): V3 => {
        const seg = k / 36;
        if (seg <= 1) return [TRACK.half + Math.sin(seg * Math.PI) * rr, 0.05, Math.cos(seg * Math.PI) * rr];
        return [-TRACK.half - Math.sin((seg - 1) * Math.PI) * rr, 0.05, -Math.cos((seg - 1) * Math.PI) * rr];
      };
      const ring = Array.from({ length: 73 }, (_, k) => (k <= 36 ? k : k)).map((k) => [at(k === 36 ? 36 : k, rad - 0.08), at(k === 36 ? 36 : k, rad + 0.08)] as const);
      const second = at(36.0001, rad - 0.08);
      const second2 = at(36.0001, rad + 0.08);
      for (let k = 0; k < 36; k++) b.quad(ring[k][0], ring[k][1], ring[k + 1][1], ring[k + 1][0], white);
      b.quad(ring[36][0], ring[36][1], second2, second, white);
      b.quad(second, second2, ring[37][1], ring[37][0], white);
      for (let k = 37; k < 72; k++) b.quad(ring[k][0], ring[k][1], ring[k + 1][1], ring[k + 1][0], white);
      b.quad(ring[72][0], ring[72][1], ring[0][1], ring[0][0], white);
    }
    b.box(-18.5, 0, TRACK.radius + (TRACK.lanes * TRACK.lane) / 2, 0.4, 0.06, TRACK.lanes * TRACK.lane, white);
    // tribuna, spre lac
    for (let i = 0; i < 6; i++) b.box(0, 0, 33.4 + i * 1.7, 40, 0.9 + i * 0.95, 1.7, { c: "#8f887c", top: "#c9c0b0" });
    b.box(0, 11, 39, 44, 0.4, 11.6, { c: "#efe7d8" });
    for (let i = 0; i < 6; i++) b.box(-20 + i * 8, 0, 44, 0.5, 11.2, 0.5, { c: "#4a515a" });
    // nocturna
    for (const [x, z] of [[-40, -27], [40, -27], [-40, 33], [40, 33]]) {
      for (const [dx, dz] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) b.bar([x + dx, 0, z + dz], [x + dx * 0.5, 22, z + dz * 0.5], 0.16, { c: "#4a515a" }, 4);
      b.at(x, 22, z, () => {
        b.box(0, 0, 0, 0.5, 4, 6.6, { c: "#2b2f36" });
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.box(0.3, 0.45 + j * 1.2, -2.4 + i * 1.6, 0.2, 0.8, 1.1, { c: "#e4edff", kind: NIGHT_LIGHT, power: 5 });
      }, Math.atan2(z, -x));
      const w = stage.world(p, turn, x * 0.985, 24, z * 0.985);
      lamps.add(w.x, w.y, w.z, "#dfe9ff", 9, 1.5);
    }
    // garduri, blocstarturi, porți
    for (let i = 0; i < 6; i++) {
      for (const n of [7, 6]) {
        const x = -12 + i * 6;
        b.box(x, 0, lane(n), 0.12, 1.5, 0.12, { c: "#d9d2c4" });
        b.box(x, 1.35, lane(n), 0.14, 0.4, 1.9, { c: "#f4efe5" });
      }
    }
    for (const n of [4, 5, 6]) b.box(-19.6, 0, lane(n), 1.5, 0.3, 0.6, { c: "#1b1b1f" });
    for (const s of [1, -1]) {
      b.bar([s * 19, 0, 3.4], [s * 19, 3.4, 3.4], 0.09, { c: "#f4efe5" }, 5);
      b.bar([s * 19, 0, -3.4], [s * 19, 3.4, -3.4], 0.09, { c: "#f4efe5" }, 5);
      b.bar([s * 19, 3.4, 3.4], [s * 19, 3.4, -3.4], 0.09, { c: "#f4efe5" }, 5);
    }
    const crouch: Pose = { hip: 0.66, lean: 78, armR: [6, 10, 2], armL: [6, 10, 2], legR: [72, 4, 108], legL: [22, 4, 74] };
    stage.person(b, -20.4, 0, lane(4), 0, { top: "#3a3f58", pants: "#3a3f58", hair: "#2b211c", sleeves: "#3a3f58" }, crouch);
    stage.person(b, -20.4, 0, lane(6), 0, { top: "#c9c0b0", pants: "#26262b", hair: "#7a4b2c", sleeves: "#c9c0b0" }, crouch);
    stage.operator(b, -12, 0, 30.6, 2.3);
    // bicicleta verde
    b.at(-31, 0, 31, () => bike(b), 0.4, S);
  }, turn);
  stage.crowd(44, "down", ["#ff4a2b", "#f2eee6", "#3a3f58", "#ffc23d", "#5fbf74", "#8f887c"], (i) => {
    const row = i % 6;
    return { p: stage.world(p, turn, r.range(-18, 18), 0.9 + row * 0.95, 33.4 + row * 1.7), yaw: turn + Math.PI / 2, scale: S * 0.86, energy: 0.35 };
  });
  const hero = new Puppet({ top: "#8d9096", sleeves: "#8d9096", pants: "#4a4d55", hair: "#1d1714", skin: "#9c6b4c", shoes: "#ff4a2b" }, stage.lit, S);
  stage.add(hero.group);
  stage.casts.push(hero.group);
  const set: Pose = { hip: 0.66, lean: 76, armR: [6, 10, 2], armL: [6, 10, 2], legR: [72, 4, 108], legL: [22, 4, 74] };
  const ready: Pose = { hip: 0.8, lean: 86, armR: [10, 10, 2], armL: [10, 10, 2], legR: [58, 4, 72], legL: [14, 4, 40] };
  const R = lane(5);
  const straight = TRACK.half * 2;
  const lap = straight * 2 + TAU * R;
  const shot: Shot = {
    ...pick("track"),
    focus: new THREE.Vector3(), size: 4.4, near: 9.5, far: 60, lift: 3,
    still: { yaw: 0, dist: 12, lift: 0.2, fov: 46, drop: -1.7 },
  };
  let yaw = 0;
  let s = 0;
  let clock = 0;
  let speed = 0;
  const tick = (time: number, dt: number) => {
    clock += dt;
    let pose: Pose;
    if (clock < 4.2) {
      pose = mixPose(set, ready, smooth(3, 3.6, clock));
      speed = 0;
      s = 0;
    } else {
      const left = lap - s;
      speed = damp(speed, left < 26 ? 4 : 14.5, left < 26 ? 1.2 : 2.6, dt);
      s += speed * dt;
      const run = time * (4.2 + speed * 0.55);
      const k = clamp(speed / 12);
      const a = Math.sin(run);
      const c = Math.sin(run + Math.PI);
      const stride = (v: number): [number, number, number] => [v * 52 * k + 14 * k, 2, (0.5 - v * 0.5) * 92 * k + 12];
      pose = { hip: 0.9 - 0.05 * k + Math.abs(Math.cos(run)) * 0.09 * k, lean: 16 * k + 2, armR: [c * 62 * k, 6, 82 * k + 10], armL: [a * 62 * k, 6, 82 * k + 10], legR: stride(a), legL: stride(c) };
      pose = mixPose(ready, pose, smooth(4.2, 4.9, clock));
      if (s >= lap - 0.4) clock = 1.4;
    }
    hero.pose(pose);
    // poziția pe tur: linia dreaptă, turnanta, linia opusă, turnanta
    let d = (s + lap) % lap;
    const x0 = -20.4;
    d += x0 + TRACK.half;
    if (d < 0) d += lap;
    d %= lap;
    let x: number;
    let z: number;
    let h: number;
    const bend = Math.PI * R;
    if (d < straight) [x, z, h] = [-TRACK.half + d, R, 0];
    else if (d < straight + bend) {
      const a = (d - straight) / R;
      [x, z, h] = [TRACK.half + Math.sin(a) * R, Math.cos(a) * R, a];
    } else if (d < straight * 2 + bend) [x, z, h] = [TRACK.half - (d - straight - bend), -R, Math.PI];
    else {
      const a = (d - straight * 2 - bend) / R;
      [x, z, h] = [-TRACK.half - Math.sin(a) * R, -Math.cos(a) * R, Math.PI + a];
    }
    yaw = turn + h;
    hero.group.position.copy(stage.world(p, turn, x, 0.02, z));
    hero.group.rotation.y = yaw;
    shot.focus.copy(hero.group.position).setY(clock < 4.4 ? 2 : 2.4);
    shot.still.yaw = (yaw / DEG) + 42;
  };
  stage.animate(({ time, dt }) => tick(time, dt));
  shot.prepare = () => {
    const was = [clock, s, speed];
    [clock, s, speed] = [6.4, 24, 13.5];
    tick(3.1, 0);
    return () => ([clock, s, speed] = was);
  };
  stage.shots.push(shot);
}

const REST: Pose = { hip: 0.92, lean: 3, armR: [10, 10, 24], armL: [-6, 10, 22], legR: [5, 4, 4], legL: [-5, 4, 4] };
const walk = (k: number, sway = 1): Pose => ({
  hip: 0.92 - Math.abs(Math.sin(k)) * 0.02, lean: 4,
  armR: [-Math.sin(k) * 26 * sway, 8, 16], armL: [Math.sin(k) * 26 * sway, 8, 16],
  legR: [Math.sin(k) * 26 + 2, 2, Math.max(0, Math.cos(k)) * 34 + 4], legL: [-Math.sin(k) * 26 + 2, 2, Math.max(0, -Math.cos(k)) * 34 + 4],
});

// Bicicleta verde: peste Tower Bridge spre sud, apoi înapoi pe inel, prin fața roții
export function ride(stage: Stage) {
  const x = TOWER_BRIDGE.x + 1.7;
  const ring = (z: number): [number, number] => [-Math.sqrt((ROAD_CAR + 5) ** 2 - z * z), z];
  const path = circuit([
    [x, -58], [x, -36], [x, -12], [x, 12], [x, 36], [x, 58], [x + 5, 70], [x + 18, 77], [x + 34, 77], ring(66), ring(48), ring(28), ring(0),
    ring(-28), ring(-48), ring(-66), [x + 34, -77], [x + 18, -77], [x + 5, -70],
  ]);
  const length = path.length;
  const level = (px: number, z: number) => (px < -210 ? towerDeck(z) + 0.12 : roadHeight(px, z));
  stage.paint((q) => {
    for (const s of [1, -1]) {
      const pts = [[x - 1.7, s * 60], [x + 3.4, s * 70], [x + 17, s * 76], [x + 33, s * 76], [x + 52, s * 62]] as Array<[number, number]>;
      q.line(pts, 8.6, "#a3a098");
      q.line(pts, 6, "#4e4e55");
    }
  });
  const group = new THREE.Group();
  group.rotation.order = "YZX";
  const frame = new Builder();
  bike(frame);
  frame.box(-0.34, 0.82, 0, 0.05, 0.08, 0.08, { c: "#ff2414", kind: LIGHT, power: 3 });
  frame.box(0.56, 0.96, 0, 0.06, 0.08, 0.1, { c: "#fff2d8", kind: LIGHT, power: 3 });
  const body = new THREE.Mesh(frame.build(), stage.lit);
  body.scale.setScalar(S);
  const rider = new Puppet({ top: "#9a9da3", sleeves: "#9a9da3", pants: "#2f333b", hair: "#1d1714", skin: "#9c6b4c", shoes: "#f2eee6" }, stage.lit, S);
  rider.group.position.set(-0.22 * S, 0, 0);
  group.add(body, rider.group);
  stage.add(group, true);
  const shot: Shot = {
    ...pick("bike"),
    focus: new THREE.Vector3(), size: 3.6, near: 9, far: 66, lift: 3.6,
    still: { yaw: 246, dist: 11.5, lift: 0.9, fov: 50, drop: -2.6 },
  };
  let s = 0;
  const tick = (dt: number) => {
    s = (s + dt * 7.2) % length;
    const q = path.at(s);
    const y = level(q.x, q.z);
    group.position.set(q.x, y, q.z);
    group.rotation.set(0, q.yaw, Math.atan2(level(q.nx, q.nz) - y, 1.2));
    const a = -s * 1.05;
    const leg = (k: number) => limbTo("leg", 0.17 + Math.cos(k) * 0.16, -0.62 + Math.sin(k) * 0.16, 3);
    rider.pose({ hip: 1.0, lean: 32 + Math.sin(a * 2) * 1.5, roll: Math.sin(a) * 2, armR: limbTo("arm", 0.36, -0.34, 6), armL: limbTo("arm", 0.36, -0.34, 6), legR: leg(a), legL: leg(a + Math.PI) });
    shot.focus.set(q.x, y + 2.3, q.z);
  };
  const start = () => (s = (58 - 9.2 * 7.2 + length) % length); // ajunge în mijlocul podului când vii prin roată
  start();
  stage.onReset(start);
  stage.animate(({ dt }) => tick(dt));
  shot.prepare = () => {
    const was = s;
    s = 50;
    tick(0);
    return () => {
      s = was;
      tick(0);
    };
  };
  stage.shots.push(shot);
  stage.onRoad.push(group.position);
  // turiști pe trotuarul podului
  stage.open({ x, z: 0 });
  const r = stage.r;
  stage.crowd(16, "down", ["#c9c0b0", "#3a3f58", "#d9a23c", "#5f7d8f", "#8d3a4a", "#f2eee6"], (i) => {
    const z = (i % 2 ? 1 : -1) * r.range(24, 44);
    return { p: new THREE.Vector3(TOWER_BRIDGE.x + (i % 4 < 2 ? 2.9 : -2.9), towerDeck(z) + 0.1, z), yaw: r.range(0, TAU), scale: S * 0.88, energy: 0.12 };
  });
}

// Autobuzul roșu cu etaj, pe inel
function doubleDecker(b: Builder) {
  const red: Look = { c: "#d1202b" };
  const glass: Look = { c: "#ffd9a0", kind: NIGHT_LIGHT, power: 0.9 };
  b.box(0, 0.42, 0, 10.8, 4.05, 2.56, red);
  b.box(0, 4.47, 0, 10.5, 0.14, 2.3, { c: "#e8e2d6" });
  b.box(0, 0.3, 0, 10.9, 0.3, 2.6, { c: "#26262b" });
  for (const s of [1, -1]) {
    for (let i = 0; i < 7; i++) {
      b.box(-4.2 + i * 1.4, 3.05, s * 1.29, 1.26, 0.86, 0.04, glass);
      if (i < 6) b.box(-4.2 + i * 1.4, 1.35, s * 1.29, 1.26, 0.95, 0.04, glass);
    }
    b.box(4.3, 0.62, s * 1.29, 1.1, 1.75, 0.05, { c: "#1b1f26" });
    b.at(0, 0, 0, () => sign(b, "ZOOMOUT", [1.3, 2.46, 0], 0.092, { c: "#f6f2ea" }, 0.05), (-s * Math.PI) / 2);
    for (const x of [3.3, -3.1]) wheel(b, x, 0.5, s * 1.16, 0.5, 0.3, s);
    b.box(5.42, 0.85, s * 0.95, 0.08, 0.2, 0.34, { c: "#fff2d8", kind: LIGHT, power: 3 });
    b.box(-5.42, 0.95, s * 1, 0.08, 0.3, 0.2, { c: "#ff2414", kind: LIGHT, power: 2.2 });
  }
  b.box(5.42, 1.15, 0, 0.06, 1.25, 2.3, { c: "#1b1f26" });
  b.box(5.42, 3.0, 0, 0.06, 0.95, 2.3, glass);
  b.box(5.45, 2.52, 0, 0.06, 0.36, 1.7, { c: "#17171a" });
  sign(b, "360", [5.49, 2.58, 0.1], 0.05, { c: "#ffb02e", kind: LIGHT, power: 2.4 }, 0.03);
  b.box(-5.42, 3.05, 0, 0.06, 0.8, 2.1, glass);
}
export function bus(stage: Stage) {
  const b = new Builder();
  b.shiny = true;
  doubleDecker(b);
  const mesh = new THREE.Mesh(b.build(), stage.lit);
  mesh.scale.setScalar(1.62);
  stage.add(mesh, true);
  const shot: Shot = {
    ...pick("bus"),
    focus: new THREE.Vector3(), size: 7.6, near: 14, far: 70, lift: 4.6,
    still: { yaw: 0, dist: 19, lift: -1, fov: 40, drop: -1 },
  };
  let deg = 128;
  stage.onReset(() => (deg = 128));
  stage.animate(({ dt }) => {
    deg = (deg - ((10 * dt) / ROAD_CAR) / DEG + 360) % 360; // pe stânga, în sensul acelor de ceasornic
    const rad = ROAD_CAR + 2.7;
    const q = polar(deg, rad);
    const ahead = polar(deg - 1.2, rad);
    const y = roadHeight(q.x, q.z);
    const yaw = Math.atan2(-(ahead.z - q.z), ahead.x - q.x);
    mesh.position.set(q.x, y + 0.05, q.z);
    mesh.rotation.set(0, yaw, Math.atan2(roadHeight(ahead.x, ahead.z) - y, 3.9), "YZX");
    shot.focus.set(q.x, y + 4.2, q.z);
    shot.still.yaw = yaw / DEG + 13;
  });
  stage.shots.push(shot);
  stage.onRoad.push(mesh.position);
}

// Rolele de noapte, în piața din fața primăriei de sticlă
export function skates(stage: Stage) {
  const { builder: b, lamps, solids, footprints } = stage.city;
  const p = SPOTS.skates;
  const face = -42;
  const turn = face * DEG;
  const r = stage.r;
  stage.open(p);
  stage.light(p, 34, "rgba(150,196,255,.62)", 0.2);
  stage.paint((q) => {
    q.disc(p.x, p.z, 27, "#8f8d8a");
    q.disc(p.x, p.z, 25.6, "#a9a7a2");
    const c = stage.world(p, turn, 3, 0, 0);
    q.disc(c.x, c.z, 13.6, "#5a5c66");
    q.disc(c.x, c.z, 12.8, "#6b6e7a");
  });
  b.at(p.x, 0, p.z, () => {
    // clădirea-ou, aplecată pe spate
    const n = 11;
    const rad = (k: number) => 9.4 * Math.sqrt(Math.max(0.03, 1 - ((k / n - 0.4) / 0.62) ** 2));
    for (let k = 0; k < n; k++) {
      const a = rad(k);
      b.cyl(-15.5 - k * 0.72, k * 1.95, 0, a, 1.96, { c: "#5d7482", kind: GLASS, seed: 0.13 + k, top: "#8fa3ad" }, 26, rad(k + 1) / a);
      b.cyl(-15.5 - k * 0.72, k * 1.95, 0, a + 0.14, 0.2, { c: "#dfe6ea" }, 26);
    }
    // inelele de lumină din pardoseală
    for (const [rr, w, c, power] of [[13.2, 0.22, "#6fd0ff", 2.4], [8.4, 0.12, "#ffffff", 1.2]] as const) {
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * TAU;
        const e = ((i + 1) / 48) * TAU;
        b.bar([3 + Math.cos(a) * rr, 0.06, Math.sin(a) * rr], [3 + Math.cos(e) * rr, 0.06, Math.sin(e) * rr], w, { c, kind: LIGHT, power }, 4);
      }
    }
    // stâlpi de lumină și bănci
    for (let i = 0; i < 7; i++) {
      const a = -1.5 + i * 0.5;
      const [x, z] = [3 + Math.cos(a) * 17.6, Math.sin(a) * 17.6];
      b.box(x, 0, z, 0.24, 5.4, 0.24, { c: "#2b2b30" });
      b.box(x, 1.4, z, 0.3, 3.8, 0.3, { c: "#bfe6ff", kind: LIGHT, power: 1.5 });
      const w = stage.world(p, turn, x, 0, z);
      lamps.add(w.x, 5, w.z, "#a9dcff", 1.9, 1.5, 1);
      if (i % 2) b.at(x - Math.cos(a) * 2.4, 0, z - Math.sin(a) * 2.4, () => b.box(0, 0, 0, 1, 0.8, 4.4, { c: "#3b3d45", top: "#b9b4aa" }), -a);
    }
    // boxa și prietenii
    b.at(-3.6, 0, 11.6, () => {
      b.box(0, 0, 0, 1.6, 2.4, 3.4, { c: "#17171a" });
      b.rotate("z", -Math.PI / 2, () => {
        for (const z of [0.85, -0.85]) b.cyl(-1.2, 0.8, z, 0.66, 0.08, { c: "#ff4a2b", kind: LIGHT, power: 1 }, 14);
      });
    }, 0.7);
    const looks: Outfit[] = [{ top: "#d9a23c", pants: "#26262b", hair: "#1d1714", style: "bun" }, { top: "#3a3f58", pants: "#4b5a78", hair: "#2b211c", cap: "#f2eee6" }, { top: "#f2eee6", pants: "#26262b", hair: "#c9995c", style: "long" }];
    looks.forEach((o, i) => stage.person(b, -4.4 + i * 1.8, 0, -14.6 + (i % 2), -Math.PI / 2 + 0.3 * (i - 1), o, i ? REST : STAND, 1.95));
    stage.operator(b, 13.6, 0, 9.4, Math.PI + 0.5);
  }, turn);
  const e = stage.world(p, turn, -18, 0, 0);
  solids.cylinder(e.x, e.z, 10.4, 21);
  footprints.push({ x: e.x, z: e.z, w: 13, d: 13, turn });
  const skaters = [
    new Puppet({ top: "#ff5a8a", pants: "#26262b", hair: "#1d1714", style: "long", skin: "#8a5a3e", shoes: "#f2eee6" }, stage.lit, S),
    new Puppet({ top: "#f2eee6", sleeves: "#f2eee6", pants: "#3f6fa8", hair: "#1d1714", skin: "#c98f6b", cap: "#33c24d", shoes: "#f2eee6" }, stage.lit, S),
  ];
  skaters.forEach((k) => stage.add(k.group, true));
  const TRAIL = 30;
  const glow = new Builder();
  glow.box(0, 0, 0, 0.5, 0.05, 0.16, { c: "#ffffff", kind: LIGHT, power: 2.2 });
  const trail = new THREE.InstancedMesh(glow.build(), stage.lit, skaters.length * TRAIL);
  trail.frustumCulled = false;
  stage.add(trail);
  for (let i = 0; i < skaters.length * TRAIL; i++) trail.setColorAt(i, new THREE.Color(i < TRAIL ? "#ff5a9a" : "#6fd0ff"));
  const eight = (a: number): [number, number] => [3 + 4.7 * Math.sin(2 * a), 8.7 * Math.sin(a)];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const focus = new THREE.Vector3();
  const shot: Shot = {
    ...pick("skates"), focus, size: 5.6, near: 11, far: 58, lift: 3,
    still: { yaw: face - 14, dist: 13.5, lift: 0.2, fov: 52, drop: -2.2 },
  };
  const tick = (time: number) => {
    skaters.forEach((k, i) => {
      const a = time * 0.62 + (i * Math.PI) / 2;
      const [x, z] = eight(a);
      const [nx, nz] = eight(a + 0.05);
      const yaw = turn + Math.atan2(-(nz - z), nx - x);
      k.group.position.copy(stage.world(p, turn, x, 0.12, z));
      k.group.rotation.y = yaw;
      const push = Math.sin(time * 3.4 + i);
      k.pose({
        hip: 0.84 + Math.abs(push) * 0.03, lean: 20, roll: push * 8,
        armR: [push * 34, 30, 24], armL: [-push * 34, 30, 24],
        legR: [12 - Math.max(0, push) * 26, 5 + Math.max(0, push) * 24, 34 - Math.max(0, push) * 14], legL: [12 - Math.max(0, -push) * 26, 5 + Math.max(0, -push) * 24, 34 - Math.max(0, -push) * 14],
      });
      for (let j = 0; j < TRAIL; j++) {
        const b0 = a - 0.03 - j * 0.028;
        const [tx, tz] = eight(b0);
        const [ux, uz] = eight(b0 + 0.02);
        const s = 1 - j / TRAIL;
        trail.setMatrixAt(i * TRAIL + j, m.compose(stage.world(p, turn, tx, 0.1, tz), q.setFromAxisAngle(up, turn + Math.atan2(-(uz - tz), ux - tx)), new THREE.Vector3(1.1, 1, 0.2 + s * 1.4)));
      }
    });
    trail.instanceMatrix.needsUpdate = true;
    focus.copy(stage.world(p, turn, 3, 2.2, 0));
  };
  stage.animate(({ time }) => tick(time));
  shot.prepare = () => {
    tick(2.9);
    return () => {};
  };
  stage.shots.push(shot);
  stage.crowd(16, "down", ["#c9c0b0", "#3a3f58", "#d9a23c", "#5f7d8f", "#8d3a4a"], () => {
    const a = r.range(0.7, 1.5) * (r.chance(0.5) ? 1 : -1);
    return { p: stage.world(p, turn, 3 + Math.cos(a) * 15.4, 0, Math.sin(a) * 15.4), yaw: turn - a + Math.PI, scale: S * 0.9, energy: 0.35 };
  });
}

// Metroul pe viaductul de cărămidă: din stație în dealul din nord și înapoi
export function train(stage: Stage) {
  const { builder: b, lamps, solids } = stage.city;
  const R = VIADUCT;
  const top = 8.4;
  const from = 6;
  const portal = TUNNEL_HILL.deg - 6.6;
  const brick: Look = { c: "#9a6248" };
  const pale: Look = { c: "#d3c4a6" };
  const half = 3.5;
  const step = 2.02; // un arc la fiecare 9,2 m
  const pt = (deg: number, rad: number, y: number): V3 => {
    const q = polar(deg, rad);
    return [q.x, y, q.z];
  };
  for (let deg = from; deg < portal; deg += step) {
    // pilonul
    const m = polar(deg, R);
    b.at(m.x, 0, m.z, () => {
      b.box(0, -1, 0, half * 2, 1 + top - 1.2, 2, brick);
      b.box(0, 3.6, 0, half * 2 + 0.4, 0.4, 2.4, pale);
    }, deg * DEG);
    solids.box(m.x, m.z, half * 2, 2.2, top, deg * DEG);
    // arcul dintre doi piloni: zidul de deasupra lui, pe ambele fețe, și bolta
    const pad = 0.22;
    const n = 7;
    const arch = (k: number) => 4 + Math.sin(k * Math.PI) * 3;
    for (let i = 0; i < n; i++) {
      const [k0, k1] = [i / n, (i + 1) / n];
      const d0 = deg + pad + (step - pad * 2) * k0;
      const d1 = deg + pad + (step - pad * 2) * k1;
      b.quad(pt(d0, R + half, arch(k0)), pt(d0, R + half, top), pt(d1, R + half, top), pt(d1, R + half, arch(k1)), brick);
      b.quad(pt(d1, R - half, arch(k1)), pt(d1, R - half, top), pt(d0, R - half, top), pt(d0, R - half, arch(k0)), brick);
      b.quad(pt(d0, R - half, arch(k0)), pt(d0, R + half, arch(k0)), pt(d1, R + half, arch(k1)), pt(d1, R - half, arch(k1)), { c: "#7d4d3a", dark: 0.35 });
    }
    // calea de rulare și parapetul
    const e = deg + step;
    b.quad(pt(deg, R - half, top), pt(deg, R + half, top), pt(e, R + half, top), pt(e, R - half, top), { c: "#6b655d" });
    for (const s of [1, -1]) {
      const wall = [pt(deg, R + s * half, top), pt(e, R + s * half, top)];
      b.bar([wall[0][0], top + 0.42, wall[0][2]], [wall[1][0], top + 0.42, wall[1][2]], 0.42, pale, 4);
      b.bar([...pt(deg, R + s * 0.85, top + 0.1)], [...pt(e, R + s * 0.85, top + 0.1)], 0.09, { c: "#c9c4ba" }, 4);
    }
    const mid = polar(deg + step / 2, R);
    solids.box(mid.x, mid.z, half * 2, 9.4, top + 1, (deg + step / 2) * DEG, 7);
    if (Math.round((deg - from) / step) % 3 === 0) {
      const q = polar(deg, R - half - 0.2);
      lamps.add(q.x, top + 2.8, q.z, "#ffd9a0", 1.2, 1.3);
      b.box(q.x, top, q.z, 0.16, 2.8, 0.16, { c: "#2b2b30" });
    }
  }
  // gura tunelului
  const g = polar(portal + 0.6, R);
  b.at(g.x, 0, g.z, () => {
    for (const s of [1, -1]) b.box(s * 4.7, 0, 0, 3.2, 17, 5, brick);
    b.box(0, 15.2, 0, 12.6, 3.4, 5, brick);
    b.box(0, 18.6, 0, 13.4, 0.7, 5.6, pale);
    b.box(0, top, -1.4, 6.4, 7, 0.3, { c: "#0d0d0f" });
    for (const s of [1, -1]) b.box(s * 2.9, top, 2.6, 0.2, 6.6, 0.2, { c: "#ffd9a0", kind: LIGHT, power: 1.6 });
  }, (portal + 0.6) * DEG);
  // stația: peroane cu copertină și semnul cu ochiul roșu
  for (let deg = from + 1; deg < from + 17; deg += 2.02) {
    const m = polar(deg, R);
    b.at(m.x, 0, m.z, () => {
      for (const s of [1, -1]) {
        b.box(s * 5.6, 0, 0, 3.8, top + 1.1, 9.3, { c: "#8d5a44", top: "#b9b2a4" });
        b.box(s * 6.9, top + 1.1, 0, 0.3, 4.2, 0.3, { c: "#26456b" });
        b.box(s * 5.9, top + 5.2, 0, 4.4, 0.3, 9.3, { c: "#f0ebe0" });
        b.box(s * 5.9, top + 5.1, 0, 3.6, 0.1, 6, { c: "#ffe2b4", kind: LIGHT, power: 1.1 });
      }
    }, deg * DEG);
    solids.box(m.x, m.z, 15.4, 9.4, top + 5.6, deg * DEG);
    lamps.add(m.x, top + 4.6, m.z, "#ffd9a0", 2.4, 1.2, 1);
  }
  const at = polar(from + 9, R - 8.4);
  b.at(at.x, top + 6.4, at.z, () => {
    b.box(0.2, -1.4, 0, 0.3, 2, 0.3, { c: "#26262b" });
    const ring = new THREE.TorusGeometry(1.9, 0.34, 8, 32).rotateY(Math.PI / 2);
    b.at(0, 2.3, 0, () => {
      b.add(ring, { c: "#ff4a2b", kind: LIGHT, power: 1.5 });
      b.ball(0, 0, 0, 0.62, { c: "#ff4a2b", kind: LIGHT, power: 1.9 }, 12, 8);
    });
  }, (from + 9) * DEG + Math.PI);
  // garnitura: patru vagoane
  const LONG = 13.4;
  const wagon = (front: number) => {
    const w = new Builder();
    w.box(0, 0.5, 0, LONG - 0.5, 3.9, 4.3, { c: "#eceae4", top: "#8d9196" });
    w.box(0, 0.5, 0, LONG - 0.46, 0.9, 4.36, { c: "#2b4a8c" });
    w.box(0, 0.1, 0, LONG - 1.4, 0.5, 3.6, { c: "#1b1b1f" });
    for (const s of [1, -1]) {
      for (let i = 0; i < 6; i++) w.box(-5 + i * 2, 1.9, s * 2.17, i % 3 === 1 ? 1.3 : 1.7, i % 3 === 1 ? 2 : 1.4, 0.05, { c: "#ffe9c0", kind: NIGHT_LIGHT, power: 0.8 });
      for (const i of [1, 4]) w.box(-5 + i * 2, 1.4, s * 2.18, 1.6, 0.5, 0.05, { c: "#d1202b" });
    }
    if (front) {
      w.box(front * (LONG / 2 - 0.2), 0.5, 0, 0.3, 3.9, 4.3, { c: "#d1202b" });
      w.box(front * (LONG / 2 - 0.03), 2.2, 0, 0.1, 1.5, 3.3, { c: "#12161c" });
      for (const s of [1, -1]) w.box(front * (LONG / 2 - 0.02), 1, s * 1.5, 0.12, 0.36, 0.5, { c: front > 0 ? "#fff2d8" : "#ff2414", kind: LIGHT, power: 4 });
    }
    return new THREE.Mesh(w.build(), stage.lit);
  };
  const cars = [wagon(1), wagon(0), wagon(0), wagon(-1)];
  cars.forEach((c) => stage.add(c, true));
  const gap = LONG / R / DEG;
  const start = from + 14.6;
  const end = portal + 4 * gap + 2;
  const shot: Shot = {
    ...pick("train"),
    focus: new THREE.Vector3(), size: 7.6, near: 15, far: 76, lift: 4,
    still: { yaw: 0, dist: 23, lift: 1.2, fov: 50, drop: 1.4 },
  };
  // dus 24 s, pauză în tunel, întors 24 s, oprire în stație
  const run = (t: number) => {
    const c = ((t % 58) + 58) % 58;
    const ease = (k: number) => (k < 0.16 ? (k * k) / 0.32 : k > 0.84 ? 1 - ((1 - k) * (1 - k)) / 0.32 - 0.16 + 0.16 : k - 0.08) / 1;
    const norm = (k: number) => clamp((ease(k) - ease(0)) / (ease(1) - ease(0)));
    if (c < 24) return norm(c / 24);
    if (c < 27) return 1;
    if (c < 51) return 1 - norm((c - 27) / 24);
    return 0;
  };
  let clock = 0;
  const place = () => {
    const head = start + (end - start) * run(clock);
    cars.forEach((c, i) => {
      const deg = head - i * gap;
      const q = polar(deg, R);
      c.position.set(q.x, top + 0.15, q.z);
      c.rotation.y = deg * DEG + Math.PI / 2;
      c.visible = deg < portal + 3;
    });
    // se filmează vagonul din față: primul la dus, ultimul la întors (schimbul se face în tunel și în stație)
    const c = ((clock % 58) + 58) % 58;
    const lead = 3 * (smooth(25, 26, c) - smooth(52, 57, c));
    const seen = clamp(head - lead * gap, 0, portal - 1);
    const f = polar(seen, R);
    shot.focus.set(f.x, top + 2.8, f.z);
    shot.still.yaw = seen + 180 - 52;
  };
  stage.onReset(() => (clock = -8));
  stage.animate(({ dt }) => {
    clock += dt;
    place();
  });
  shot.prepare = () => {
    const was = clock;
    clock = 11;
    place();
    return () => {
      clock = was;
      place();
    };
  };
  stage.shots.push(shot);
}

// Sosirea la club: covorul roșu, duba neagră, blițurile
export function arrival(stage: Stage) {
  const { builder: b, lamps, solids, footprints } = stage.city;
  const p = SPOTS.arrival;
  const face = 79;
  const turn = face * DEG;
  const r = stage.r;
  stage.open(p);
  stage.light(p, 30, "rgba(255,196,120,.75)", 0.15);
  stage.paint((q) => q.yard(p, 46, 44, turn, "#5d5b5e", () => {
    q.ctx.fillStyle = "#a8201f";
    q.ctx.fillRect(-9, -1.9, 21, 3.8);
  }));
  b.at(p.x, 0, p.z, () => {
    // fațada art-deco
    b.box(-14.6, 0, 0, 10, 14, 30, { c: "#b9a486", top: "#6a645e", kind: WINDOWS, seed: 0.24 });
    b.box(-9.9, 0, 0, 0.8, 17, 13, { c: "#d3bf9d" });
    for (const [i, h] of [[0, 21], [1, 19.4], [2, 17.8]] as const) for (const s of i ? [1, -1] : [1]) b.box(-9.5, 5, s * i * 2.2, 0.9, h - 5, 1.1, { c: "#e6d6b6" });
    for (const s of [1, -1]) b.box(-9.44, 5.4, s * 5.6, 0.1, 10.4, 0.24, { c: "#ff5a3a", kind: LIGHT, power: 2.2 });
    // copertina cu becuri și literele ei
    b.box(-7, 5, 0, 5.4, 1.7, 14, { c: "#f4eee2" });
    b.box(-7, 4.9, 0, 5.2, 0.12, 13.6, { c: "#ffd9a0", kind: LIGHT, power: 1.6 });
    sign(b, "TONIGHT", [-4.26, 5.3, 0], 0.22, { c: "#d1202b" }, 0.06);
    for (let i = 0; i < 24; i++) for (const y of [5.02, 6.66]) b.box(-4.2, y, -6.8 + i * 0.59, 0.16, 0.16, 0.16, { c: "#ffe2b4", kind: LIGHT, power: 3 });
    // firma verticală
    b.box(-8.6, 7.6, 9.6, 0.7, 10.6, 2.4, { c: "#241c2a" });
    [..."CLUB"].forEach((ch, i) => sign(b, ch, [-8.16, 15.6 - i * 2.4, 9.6], 0.34, { c: "#ff5a3a", kind: LIGHT, power: 2.2 }, 0.1));
    // ușile
    b.box(-9.4, 0, 0, 0.3, 4.4, 5.2, { c: "#ffb163", kind: LIGHT, power: 0.8 });
    b.box(-9.2, 0, 0, 0.3, 4.4, 0.24, { c: "#17171a" });
    // covorul și cordoanele
    b.box(1.5, 0.04, 0, 21, 0.06, 3.8, { c: "#b3201f" });
    for (const s of [1, -1]) {
      for (let i = 0; i < 8; i++) {
        const x = -6 + i * 2.2;
        b.cyl(x, 0, s * 2.7, 0.1, 1.7, { c: "#d9b25a" }, 6);
        b.ball(x, 1.78, s * 2.7, 0.17, { c: "#e8c46a" }, 6, 5);
        if (i === 7) continue;
        b.bar([x, 1.5, s * 2.7], [x + 1.1, 1.12, s * 2.7], 0.08, { c: "#8d1a1a" }, 5);
        b.bar([x + 1.1, 1.12, s * 2.7], [x + 2.2, 1.5, s * 2.7], 0.08, { c: "#8d1a1a" }, 5);
      }
      // bodyguarzii
      stage.person(b, -8, 0, s * 3.8, 0, { top: "#17171a", sleeves: "#17171a", pants: "#17171a", hair: "#17171a", shades: true, skin: "#8a5a3e" }, { hip: 0.94, lean: 0, armR: [22, -14, 60], armL: [22, -14, 60], legR: [3, 9, 2], legL: [-3, 9, 2] }, 2.35);
    }
    // fotografii
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1;
      const x = -2 + Math.floor(i / 2) * 3.4;
      stage.person(b, x, 0, s * 4.4, s > 0 ? Math.PI / 2 : -Math.PI / 2, { top: r.pick(["#3a3f58", "#6b5f52", "#26262b"]), pants: "#26262b", hair: r.pick(["#2b211c", "#7a4b2c"]) }, { hip: 0.88, lean: 10, armR: [82, 6, 62], armL: [82, 6, 62], legR: [10, 5, 16], legL: [-8, 5, 10] }, 2);
      b.box(x, 3.1, s * 3.5, 0.5, 0.36, 0.4, { c: "#121214" });
    }
    // duba
    b.at(13.6, 0, 1.4, () => {
      b.box(0, 0.7, 0, 8.6, 3.1, 3.5, { c: "#17171b" });
      b.box(4.7, 0.7, 0, 1.6, 1.7, 3.4, { c: "#17171b" }, 0.94);
      b.box(3.3, 2.3, 0, 2, 1.1, 3.56, { c: "#2a3440" });
      b.box(-1, 2.3, 0, 5, 1.05, 3.56, { c: "#2a3440" });
      b.box(0, 0.62, 0, 8.7, 0.14, 3.56, { c: "#c9ced2" });
      for (const x of [3.4, -2.8]) for (const s of [1, -1]) wheel(b, x, 0.75, s * 1.5, 0.75, 0.5, s);
      for (const s of [1, -1]) b.box(5.5, 1.3, s * 1.2, 0.1, 0.3, 0.7, { c: "#fff2d8", kind: LIGHT, power: 3.6 });
      b.box(-0.6, 0.9, -1.8, 2.4, 2.5, 0.1, { c: "#ffd9a0", kind: LIGHT, power: 0.7 });
    }, Math.PI / 2 - 0.12);
    stage.operator(b, 3.4, 0, -4.9, Math.PI / 2 + 0.5);
  }, turn);
  const star = new Puppet({ top: "#1b1b1f", sleeves: "#1b1b1f", pants: "#1b1b1f", hair: "#17120f", shades: true, skin: "#c98f6b", shoes: "#f2eee6" }, stage.lit, S * 1.05);
  stage.add(star.group, true);
  const flash = new Builder();
  flash.ball(0, 0, 0, 0.62, { c: "#ffffff", kind: LIGHT, power: 9 }, 7, 5);
  const flashes = new THREE.InstancedMesh(flash.build(), stage.lit, 6);
  flashes.frustumCulled = false;
  stage.add(flashes);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const ray = stage.beams.take(4);
  const focus = new THREE.Vector3();
  const tick = (time: number) => {
    const t = time % 13;
    // coboară din dubă, se oprește la jumătatea covorului, salută, apoi intră
    const x = 11 - smooth(0.2, 4, t) * 10 - smooth(8, 11.4, t) * 9.6;
    const moving = (t > 0.6 && t < 3.7) || (t > 8.3 && t < 11.2);
    const around = smooth(3.7, 4.5, t) * (1 - smooth(7.4, 8.3, t));
    const wave = smooth(4.3, 5, t) * (1 - smooth(6.8, 7.4, t));
    star.group.position.copy(stage.world(p, turn, x, 0.1, 0));
    star.group.rotation.y = turn + Math.PI * (1 - around);
    star.group.visible = t < 11.4;
    const pose = moving ? walk(time * 5.4, 0.8) : { ...REST };
    if (wave > 0) pose.armR = [pose.armR[0] * (1 - wave) + 20 * wave, 8 + 120 * wave, 20 + 40 * wave + Math.sin(time * 9) * 16 * wave];
    star.pose(pose);
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1;
      const k = Math.pow(Math.max(0, Math.sin(time * (2.6 + i * 0.37) + i * 2.1)), 40);
      flashes.setMatrixAt(i, m.compose(stage.world(p, turn, -2 + Math.floor(i / 2) * 3.4, 3.3, s * 3.2), q, new THREE.Vector3(k + 0.001, k + 0.001, k + 0.001)));
    }
    flashes.instanceMatrix.needsUpdate = true;
    const night = 0.15 + 0.85 * stage.u.uNight.value;
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? 1 : -1;
      stage.beams.set(ray + i, stage.world(p, turn, i < 2 ? -8 : 16, 0.6, s * (i < 2 ? 13 : 9)), turn + s * 0.9 + Math.sin(time * 0.5 + i) * 0.7, 1.05 + Math.sin(time * 0.37 + i * 2) * 0.24, 74, 4.4, "#ffe2b4", 0.42 * night);
    }
  };
  stage.animate(({ time }) => tick(time));
  const colors = ["#26262b", "#c9c0b0", "#3a3f58", "#8d3a4a", "#f2eee6", "#5f7d8f", "#d9a23c"];
  for (const arms of ["up", "down"] as const) {
    stage.crowd(24, arms, colors, (i) => {
      const s = i % 2 ? 1 : -1;
      return { p: stage.world(p, turn, r.range(-6, 10), 0, s * r.range(5.6, 9.6)), yaw: turn + (s > 0 ? Math.PI / 2 : -Math.PI / 2) + r.range(-0.4, 0.4), scale: S * 0.9, energy: arms === "up" ? 1 : 0.4 };
    });
  }
  for (const s of [1, -1]) for (const x of [-4, 4, 11]) {
    const w = stage.world(p, turn, x, 0, s * 11);
    lamps.add(w.x, 4.4, w.z, "#ffb163", 2, 1.3);
  }
  const w = stage.world(p, turn, -14.6, 0, 0);
  solids.box(w.x, w.z, 10.4, 30.4, 15, turn);
  const f = stage.world(p, turn, -8.6, 0, 0);
  solids.box(f.x, f.z, 3, 14, 20, turn);
  footprints.push({ x: w.x, z: w.z, w: 10, d: 30, turn });
  focus.copy(stage.world(p, turn, -0.6, 2.9, 0));
  stage.shots.push({
    ...pick("arrival"),
    focus, size: 6.4, near: 10.5, far: 60, lift: 2.6,
    still: { yaw: face + 16, dist: 12.6, lift: 0.4, fov: 54, drop: -2.6 },
    prepare: () => {
      tick(5.6);
      return () => {};
    },
  });
}

// Noaptea din club (Ministry of Sound): lasere, fum și firma de neon cu pălărie
export function ministry(stage: Stage) {
  const { builder: b, lamps, solids } = stage.city;
  const p = SPOTS.ministry;
  const face = 114;
  const turn = face * DEG;
  const r = stage.r;
  const [L, W, H] = [36, 31, 9];
  stage.open(p);
  stage.light(p, 36, "rgba(40,190,255,.6)", 0.1);
  stage.paint((q) => q.yard(p, 60, 54, turn, "#39383d", () => {
    for (let i = 0; i < 34; i++) q.soft(q.r.range(-28, 28), q.r.range(-26, 26), q.r.range(1.5, 6), "rgba(18,18,22,.4)", 0.1);
  }));
  const brick: Look = { c: "#7c5a45" };
  const cap: Look = { c: "#b9ad98" };
  const cyan = (power: number): Look => ({ c: "#39d3ff", kind: LIGHT, power });
  b.at(p.x, 0, p.z, () => {
    b.box(0, 0, 0, L, 0.35, W, { c: "#141418", top: "#1b1c22" });
    for (const [x, z, w, d] of [[0, W / 2, L, 1], [0, -W / 2, L, 1], [-L / 2, 0, 1, W], [L / 2, 11, 1, 9], [L / 2, -11, 1, 9]]) {
      b.box(x, 0, z, w, H, d, brick);
      b.box(x, H, z, w + 0.5, 0.5, d + 0.5, cap);
    }
    b.box(L / 2, 7, 0, 1, 2, 13, brick);
    b.box(L / 2, H, 0, 1.5, 0.5, 13, cap);
    for (const s of [1, -1]) {
      b.box(0, 0.35, s * (W / 2 - 0.56), L - 1, H - 0.4, 0.1, { c: "#17171b" });
      for (let i = 0; i < 7; i++) b.box(-14.4 + i * 4.8, 1.2, s * (W / 2 - 0.66), 0.16, H - 2, 0.06, cyan(1.8));
      for (let i = 0; i < 6; i++) b.box(-12 + i * 4.8, 3.4, s * (W / 2 + 0.53), 2.4, 3.4, 0.06, { c: "#39d3ff", kind: NIGHT_LIGHT, power: 0.7 });
    }
    b.box(-L / 2 + 0.56, 0.35, 0, 0.1, H - 0.4, W - 1, { c: "#17171b" });
    b.box(L / 2 + 0.56, 6.9, 0, 0.14, 0.18, 13, cyan(2.4));
    for (const s of [1, -1]) b.box(L / 2 + 0.56, 0.3, s * 6.4, 0.14, 6.7, 0.18, cyan(2.4));
    // cabina DJ-ului, înconjurată de boxe
    b.box(-13, 0.35, 0, 7, 1.5, 18, { c: "#141418", top: "#23242b" });
    b.box(-9.44, 0.9, 0, 0.08, 0.26, 18, cyan(2.8));
    b.box(-11.2, 1.85, 0, 1.6, 2, 6.6, { c: "#101014" });
    for (const z of [7.6, -7.6]) for (let k = 0; k < 3; k++) {
      b.box(-11.6, 1.85 + k * 2, z, 2, 1.9, 2.8, { c: "#101014" });
      b.rotate("z", -Math.PI / 2, () => b.cyl(-(2.8 + k * 2), -10.6, z, 0.66, 0.06, { c: "#2f3a40" }, 12));
    }
    // grinda cu proiectoare
    for (const z of [-9, 9]) {
      for (const y of [H + 0.2, H + 1.3]) b.bar([-L / 2, y, z], [L / 2, y, z], 0.12, { c: "#2b2b30" }, 4);
      for (let i = 0; i < 16; i++) b.bar([-L / 2 + i * 2.25, i % 2 ? H + 1.3 : H + 0.2, z], [-L / 2 + (i + 1) * 2.25, i % 2 ? H + 0.2 : H + 1.3, z], 0.07, { c: "#2b2b30" }, 3);
      for (const x of [-9, -3, 3, 9]) b.box(x, H - 0.5, z, 0.6, 0.7, 0.6, { c: "#101014" });
    }
    // firma: fața cu pălărie melon și mustață
    b.at(-L / 2 - 0.4, H + 1, 0, () => {
      for (const s of [1, -1]) b.box(-0.5, -1, s * 3.6, 0.3, 11, 0.3, { c: "#2b2b30" });
      const neon = (pts: Array<[number, number]>, c: string, tube = 0.17, power = 3) => {
        for (let i = 0; i < pts.length - 1; i++) b.bar([0, pts[i][1], pts[i][0]], [0, pts[i + 1][1], pts[i + 1][0]], tube, { c, kind: LIGHT, power }, 6);
      };
      const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i): [number, number] => {
        const a = (a0 + ((a1 - a0) * i) / n) * DEG;
        return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
      });
      neon(arc(0, 3.6, 2.9, 3.4, 145, 395, 26), "#fff2dc");
      neon(arc(0, 6, 4.6, 0.7, 0, 360, 30), "#39d3ff");
      neon(arc(0, 6.4, 2.7, 3, 0, 180, 16), "#39d3ff");
      neon([[-2.7, 7.1], [2.7, 7.1]], "#ff4a2b", 0.2);
      for (const s of [1, -1]) {
        neon(arc(s * 1.15, 4.4, 0.34, 0.42, 0, 360, 10), "#fff2dc");
        neon([[0, 2.9], [s * 0.7, 3.05], [s * 1.5, 2.5], [s * 2, 2.9]], "#ff4a2b", 0.18);
      }
      neon(arc(0, 2.3, 0.9, 0.5, 200, 340, 8), "#fff2dc");
    });
    for (let i = 0; i < 8; i++) stage.person(b, L / 2 + 5 + i * 2.1, 0, -8.6 + Math.sin(i * 1.3) * 0.7, Math.PI + r.range(-0.5, 0.5), { top: r.pick(["#26262b", "#c9c0b0", "#39a0c9", "#3a3f58", "#8d3a4a"]), pants: r.pick(["#26262b", "#4b5a78"]), hair: r.pick(["#2b211c", "#7a4b2c", "#c79a5a"]), style: r.pick(["short", "long", "bun"]) }, STAND, 1.9);
    stage.operator(b, 7, 0.35, 11, Math.PI + 0.4);
  }, turn);
  const led = ledWall(6, 1.5, stage.u);
  stage.place(led, p, turn, -10.36, 2.85, 0, Math.PI / 2);
  const dj = new Puppet({ top: "#1b1b1f", pants: "#26262b", phones: true, shades: true, skin: "#c98f6b", hair: "#17120f" }, stage.lit, S);
  stage.place(dj.group, p, turn, -12.7, 1.85, 0);
  const colors = ["#26262b", "#f2eee6", "#39a0c9", "#3a3f58", "#8d3a4a", "#c9c0b0", "#26262b", "#6c5a7a"];
  for (const arms of ["up", "down"] as const) {
    stage.crowd(62, arms, colors, (i) => ({ p: stage.world(p, turn, -7.6 + Math.pow(r.next(), 0.8) * 22, 0.35, r.range(-12.6, 12.6)), yaw: turn + Math.PI + r.range(-0.5, 0.5), scale: 1.92 + (i % 3) * 0.06, energy: arms === "up" ? 1.5 : 1 }));
  }
  const ray = stage.beams.take(22);
  stage.animate(({ time }) => {
    const beat = Math.abs(Math.sin(time * 3.05));
    dj.pose({ hip: 0.9 - beat * 0.04, lean: 13 + beat * 7, armR: Math.sin(time * 0.43) > 0.1 ? [160, 20, 10 + beat * 14] : [48, 12, 30], armL: [46 + Math.sin(time * 2) * 8, 16, 34], legR: [6, 6, 8], legL: [-4, 6, 6] });
    const k = 0.2 + 0.8 * stage.u.uNight.value;
    const hit = Math.pow(1 - ((time * 1.94) % 1), 2);
    const sweep = Math.sin(time * 0.45);
    // evantaiul de lasere din spatele DJ-ului
    for (let i = 0; i < 14; i++) {
      const a = (i - 6.5) / 6.5;
      stage.beams.set(ray + i, stage.world(p, turn, -14, 7.4, 0), turn + a * (0.95 + 0.25 * sweep), -0.06 + Math.sin(time * 0.9 + i * 0.35) * 0.12, 33, 0.34, i % 2 ? "#4dffb8" : "#39d3ff", k * (0.9 + hit * 1.4));
    }
    for (let i = 0; i < 8; i++) {
      const from = stage.world(p, turn, -9 + (i % 4) * 6, H - 0.6, i < 4 ? -9 : 9);
      stage.beams.set(ray + 14 + i, from, turn + time * 0.6 + i, -1.15 + Math.sin(time * 0.8 + i) * 0.3, 11, 2.3, i % 3 ? "#39d3ff" : "#f2f6ff", k * (0.5 + hit * 0.8));
    }
  });
  for (const [x, z] of [[-6, -10], [-6, 10], [2, -11], [2, 11], [11, -10], [11, 10]]) {
    const w = stage.world(p, turn, x, 4.6, z);
    lamps.add(w.x, w.y, w.z, "#39c6ff", 5, 0.5, 1);
  }
  stage.fog(p, turn, { x: [-11, 14], y: [0.8, 4.6], z: [-12, 12] }, 36, "#2ab4ff", 0.05);
  for (const [x, z, w, d] of [[0, W / 2, L, 1], [0, -W / 2, L, 1], [-L / 2, 0, 1.4, W], [L / 2, 11, 1, 9], [L / 2, -11, 1, 9]]) {
    const c = stage.world(p, turn, x, 0, z);
    solids.box(c.x, c.z, w, d, H + 0.4, turn);
  }
  const n = stage.world(p, turn, -L / 2 - 0.4, 0, 0);
  solids.box(n.x, n.z, 1.2, 9.6, H + 11, turn);
  stage.shots.push({
    ...pick("ministry"),
    focus: stage.world(p, turn, -4, 3.6, 0), size: 8.4, near: 13, far: 68, lift: 14,
    still: { yaw: face - 5, dist: 18, lift: 3.4, fov: 62, drop: -3.4 },
  });
}
