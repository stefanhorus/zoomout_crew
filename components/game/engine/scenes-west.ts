import * as THREE from "three";
import { Builder, LIGHT, NIGHT_LIGHT, type Look } from "./builder";
import { sign } from "./city-kit";
import { Spray, Wake } from "./fx";
import { RED_BRIDGE, SPHERE } from "./city-west";
import { Puppet, STAND, bake, limbTo, mixPose, shoulderAt, type Outfit, type Pose } from "./figure";
import { DECK_Y, ROAD_CAR, SPOTS, WATER_Y, groundHeight, polar } from "./layout";
import { DEG, TAU, damp, smooth } from "./math";
import { camper, roadHeight, wheel } from "./props";
import { COMMON } from "./shaders";
import { S, circuit, pick, type Shot, type Stage, type V3 } from "./stage";

// America: turul Wild West (San Francisco, Route 66, canionul, lacul Powell, Las Vegas)

const CHEER: Pose = { hip: 0.92, lean: -4, armR: [152, 22, 12], armL: [148, 26, 14], legR: [4, 5, 4], legL: [-4, 5, 4] };
const SIT: Pose = { hip: 0.42, lean: 4, armR: [38, 8, 46], armL: [34, 8, 50], legR: [84, 6, 80], legL: [82, 6, 84] };

// Rulota cu steagul, peste podul roșu
export function crossing(stage: Stage) {
  const x = RED_BRIDGE.x;
  const lane = 2.1;
  const loop = (s: number): Array<[number, number]> => [[x - s * 5.6, s * 103], [x - s * 7.2, s * 111], [x, s * 118.4], [x + s * 7.2, s * 111], [x + s * 5.6, s * 103]];
  const path = circuit([
    [x + lane, 94], [x + lane, 50], [x + lane, 0], [x + lane, -50], [x + lane, -94], ...loop(-1),
    [x - lane, -94], [x - lane, -50], [x - lane, 0], [x - lane, 50], [x - lane, 94], ...loop(1),
  ]);
  stage.paint((q) => {
    for (const s of [1, -1]) {
      const pts = [[x, s * 96], ...loop(s), [x, s * 96]] as Array<[number, number]>;
      q.line(pts, 9, "#a68a68");
      q.line(pts, 6.4, "#575158");
    }
  });
  const body = new Builder();
  camper(body);
  const van = new THREE.Group();
  van.rotation.order = "YZX";
  van.add(new THREE.Mesh(body.build(), stage.lit));
  // steagul, prins de o prăjină pe acoperiș
  const pole = new Builder();
  pole.cyl(-3.4, 5, 0, 0.09, 4.6, { c: "#d9d2c4" }, 6);
  van.add(new THREE.Mesh(pole.build(), stage.lit));
  const cloth = new Builder();
  for (let i = 0; i < 7; i++) cloth.box(-1.7, i * 0.32, 0, 3.4, 0.32, 0.05, { c: i % 2 ? "#f6f2ea" : "#c8302a" });
  cloth.box(-0.72, 0.96, 0, 1.46, 1.28, 0.08, { c: "#2b4a8c" });
  for (let i = 0; i < 6; i++) cloth.box(-0.26 - (i % 3) * 0.46, 1.24 + Math.floor(i / 3) * 0.52, 0, 0.16, 0.16, 0.12, { c: "#f6f2ea" });
  const flag = new THREE.Mesh(cloth.build(), stage.lit);
  flag.position.set(-3.4, 7.2, 0);
  van.add(flag);
  const friend = new Puppet({ top: "#ffc23d", pants: "#26262b", hair: "#5a3524", style: "long" }, stage.lit, S * 0.94);
  friend.group.position.set(-1.4, 1.4, 1.5);
  van.add(friend.group);
  stage.add(van, true);
  const shot: Shot = {
    ...pick("bridge"),
    focus: new THREE.Vector3(), size: 6.6, near: 12, far: 72, lift: 5,
    still: { yaw: 101, dist: 17, lift: -0.9, fov: 58, drop: -5 },
  };
  let s = 0;
  const tick = (time: number, dt: number) => {
    s += dt * 12.5;
    const q = path.at(s);
    const y = Math.max(DECK_Y - 0.12, groundHeight(q.x, q.z) + 0.12);
    van.position.set(q.x, y, q.z);
    van.rotation.set(Math.sin(time * 6) * 0.004, q.yaw, 0);
    flag.rotation.set(Math.sin(time * 9) * 0.1, Math.sin(time * 5.2) * 0.22, Math.sin(time * 3.7) * 0.06);
    const wave = Math.sin(time * 6);
    friend.pose({ hip: 0.92, lean: 8, roll: 44 + wave * 5, armR: [150 + wave * 16, 30, 14], armL: [140 - wave * 14, 34, 18], legR: [0, 0, 0], legL: [0, 0, 0] });
    shot.focus.set(q.x, y + 3.4, q.z);
  };
  const start = () => (s = 94 - 9.4 * 12.5); // la mijlocul podului când vii prin arcadă
  start();
  stage.onReset(start);
  stage.animate(({ time, dt }) => tick(time, dt));
  shot.prepare = () => {
    const was = s;
    s = 62;
    tick(2.2, 0);
    return () => (s = was);
  };
  stage.shots.push(shot);
}

// Marginea canionului: fata pe stâncă, privind apusul
export function canyon(stage: Stage) {
  const { builder: b, lamps, solids } = stage.city;
  const p = SPOTS.canyon;
  const face = 196;
  stage.open(p);
  const turn = face * DEG;
  const r = stage.r;
  const strata = ["#c26a42", "#d98d5c", "#a9573a", "#e3a56f", "#b8603c", "#8f4c34", "#cf7d50"];
  const mesa = (x: number, z: number, rad: number, h: number, flare = 1) => {
    const w = stage.world(p, turn, x, 0, z);
    let y = groundHeight(w.x, w.z) - 1.5;
    const top = y + h;
    const n = r.int(9, 11);
    const spin = r.range(0, TAU);
    const base = Array.from({ length: n }, () => r.range(0.84, 1.12));
    let k = r.int(0, 6);
    while (y < top - 0.01) {
      const t = Math.min(r.range(1.5, 3.8), top - y);
      const f = (y + t) / top;
      const grow = rad * (1.22 - 0.3 * f + (f > 0.86 ? 0.12 * flare : 0)) * r.range(0.93, 1.05);
      const pts = base.map((v, i): [number, number] => {
        const a = spin - (i / n) * TAU;
        const q = grow * v * r.range(0.96, 1.04);
        return [x + Math.cos(a) * q, z + Math.sin(a) * q];
      });
      const c = strata[k++ % strata.length];
      b.prism(pts, y, y + t, { c, top: "#dba274" }, r.range(0.94, 1));
      y += t;
    }
    solids.cylinder(w.x, w.z, rad * 1.05, top);
    return top;
  };
  let ledge = 0;
  b.at(p.x, 0, p.z, () => {
    ledge = mesa(0, 0, 6.2, 27, 1.9);
    mesa(-20, 13, 12, 36);
    mesa(-17, -17, 11, 31);
    mesa(-33, -2, 13, 47);
    mesa(8, 27, 6.4, 13);
    mesa(-6, 33, 8, 24);
    mesa(-2, -33, 9, 15);
    // arcada prin care se poate zbura
    const top = Math.max(mesa(17, -19, 4.2, 15), mesa(17, -36, 4.6, 15.5));
    for (let i = 0; i < 5; i++) b.box(17 + r.range(-0.3, 0.3), top - 1.2 + i * 0.95, -27.5 + r.range(-0.4, 0.4), 6.4 - i * 0.5, 1, 22 - i * 2.4, { c: strata[(i * 2) % 7], top: "#dba274" });
    for (let i = 0; i < 24; i++) b.ball(r.range(-22, 24), groundHeight(p.x, p.z) - 0.2, r.range(-30, 34), r.range(0.4, 1.5), { c: r.pick(strata) }, 6, 4, 0.7);
    // rulota și focul de tabără
    const v = stage.world(p, turn, 27, 0, 27);
    const gy = groundHeight(v.x, v.z);
    b.at(27, gy, 27, () => {
      camper(b);
      b.at(1, 0, 5.4, () => {
        for (let i = 0; i < 5; i++) b.bar([Math.cos(i) * 0.7, 0.1, Math.sin(i) * 0.7], [0, 0.8, 0], 0.13, { c: "#5a3b27" }, 5);
        b.cyl(0, 0.1, 0, 0.42, 1.5, { c: "#ff8a2b", kind: LIGHT, power: 2.6 }, 6, 0);
      });
      stage.person(b, -1.6, 0, 6.2, 0.4, { top: "#3aa0c9", pants: "#4b5a78", calves: "#d9a27e", cap: "#f2eee6" }, { hip: 0.42, lean: 10, armR: [40, 8, 50], armL: [40, 8, 50], legR: [82, 8, 92], legL: [82, 8, 92] });
      stage.person(b, 2.4, 0, 7.6, 2.2, { top: "#ffc23d", pants: "#2b2f38", hair: "#5a3524", style: "bun" }, { hip: 0.42, lean: 14, armR: [48, 8, 40], armL: [48, 8, 40], legR: [82, 8, 92], legL: [82, 8, 92] });
    }, -0.7);
    lamps.add(v.x, gy + 2, v.z, "#ffae5e", 4, 1.6);
  }, turn);
  const seat = stage.world(p, turn, 6.6, ledge, 0.4);
  const girl = new Builder();
  bake(girl, { top: "#f4efe5", pants: "#6c8fb8", calves: "#e0ae8a", hat: "#b9895c", hair: "#2b211c", style: "long", skin: "#e0ae8a" }, { hip: 0.1, lean: -16, armR: [-44, 12, 4], armL: [-40, 14, 6], legR: [78, 5, 66], legL: [96, 4, 88] });
  const sit = new THREE.Mesh(girl.build(), stage.lit);
  sit.scale.setScalar(S);
  sit.position.copy(seat);
  sit.rotation.y = turn - 0.35;
  stage.add(sit, true);
  stage.shots.push({
    ...pick("canyon"),
    focus: seat.clone().add(new THREE.Vector3(0, 1.2, 0)), size: 4.6, near: 9.5, far: 58, lift: 1.6,
    still: { yaw: face + 30, dist: 12.5, lift: 0.3, fov: 46, drop: -2.2 },
  });
}

// Camioneta veche, ruginită
function pickup(b: Builder) {
  const rust: Look = { c: "#6f9a94" };
  const worn: Look = { c: "#a5613c" };
  const dark: Look = { c: "#17191c" };
  b.box(0, 0.5, 0, 5, 0.3, 1.7, dark);
  b.box(1.45, 0.62, 0, 1.5, 0.75, 1.24, rust, 0.92);
  b.box(2.2, 0.62, 0, 0.12, 0.7, 1.16, { c: "#c9c4ba" });
  for (let i = 0; i < 5; i++) b.box(2.27, 0.7, -0.4 + i * 0.2, 0.05, 0.5, 0.09, dark);
  b.box(0.15, 0.55, 0, 1.3, 0.95, 1.66, rust);
  b.box(0.1, 1.5, 0, 1.16, 0.62, 1.5, { c: "#1b2229" }, 0.86);
  b.box(0.08, 2.1, 0, 1.06, 0.12, 1.36, rust);
  for (const s of [1, -1]) for (const x of [-0.46, 0.62]) b.bar([x, 1.48, s * 0.74], [x * 0.9, 2.12, s * 0.65], 0.05, rust, 4);
  for (const s of [1, -1]) {
    b.box(-1.55, 0.75, s * 0.8, 2, 0.6, 0.1, worn);
    b.box(-1.55, 0.6, s * 0.93, 1, 0.42, 0.2, rust, 0.8);
    b.rotate("x", Math.PI / 2, () => b.cyl(1.5, s * 0.72 - 0.16, -0.62, 0.52, 0.32, worn, 14));
    wheel(b, 1.5, 0.4, s * 0.78, 0.4, 0.24, s);
    wheel(b, -1.6, 0.4, s * 0.78, 0.4, 0.24, s);
    b.rotate("z", -Math.PI / 2, () => b.cyl(-1.02, 2.12, s * 0.62, 0.15, 0.12, { c: "#fff0d2", kind: LIGHT, power: 1.8 }, 12));
  }
  b.box(-2.55, 0.75, 0, 0.1, 0.6, 1.6, worn);
  b.box(-1.55, 0.72, 0, 1.96, 0.08, 1.5, { c: "#7a5236" });
  b.box(2.44, 0.42, 0, 0.12, 0.16, 1.8, { c: "#c9c4ba" });
}

// Route 66: zidul pictat, camioneta și fata cu pălărie
export function route(stage: Stage) {
  const { builder: b, lamps, solids, footprints } = stage.city;
  const p = SPOTS.route;
  const face = 146;
  const turn = face * DEG;
  stage.open(p);
  stage.light(p, 26, "rgba(255,140,80,.45)", 0.1);
  stage.paint((q) => {
    q.yard(p, 56, 46, turn, "#c08f62", () => {
      for (let i = 0; i < 30; i++) q.soft(q.r.range(-26, 26), q.r.range(-22, 22), q.r.range(2, 7), "rgba(150,96,60,.3)", 0.1);
      q.ctx.fillStyle = "#55504f";
      q.ctx.fillRect(8, -34, 9, 68);
      q.ctx.fillStyle = "#e0b04a";
      q.ctx.fillRect(12.2, -34, 0.24, 68);
      q.ctx.fillRect(12.7, -34, 0.24, 68);
    });
  });
  const y0 = groundHeight(p.x, p.z);
  b.at(p.x, y0, p.z, () => {
    // garajul cu zidul pictat
    b.box(-9, -2, 0, 10, 10.4, 25, { c: "#e4d3b4", top: "#a58e72" });
    b.box(-9, 8.4, 0, 10.6, 0.6, 25.6, { c: "#c8542f" });
    b.box(-3.9, 0, 0, 0.2, 7.8, 24, { c: "#efe2c8" });
    // scutul: alb pe negru
    const shield = (k: number, x: number, c: string) => {
      const pts: Array<[number, number]> = [[-2.9, 3.4], [-2.2, 3.7], [-1.2, 3.35], [0, 3.8], [1.2, 3.35], [2.2, 3.7], [2.9, 3.4], [2.55, 2.3], [2.9, 0.4], [2.2, -1.7], [0, -3.3], [-2.2, -1.7], [-2.9, 0.4], [-2.55, 2.3]];
      for (let i = 0; i < pts.length; i++) {
        const [az, ay] = pts[i];
        const [bz, by] = pts[(i + 1) % pts.length];
        b.quad([x, 4.1, 0], [x, 4.1 + ay * k, -az * k], [x, 4.1 + by * k, -bz * k], [x, 4.1, 0], { c });
      }
    };
    shield(1.04, -3.76, "#17171a");
    shield(0.95, -3.72, "#f6f2ea");
    shield(0.89, -3.68, "#17171a");
    shield(0.84, -3.64, "#f6f2ea");
    sign(b, "ROUTE", [-3.56, 5.7, 0], 0.15, { c: "#17171a" }, 0.08);
    sign(b, "66", [-3.56, 2.1, 0], 0.5, { c: "#17171a" }, 0.08);
    // dungile de apus din spatele scutului
    ["#e8a23c", "#e0782f", "#c8452c", "#8d2f3a"].forEach((c, i) => {
      for (const s of [1, -1]) b.box(-3.78, 1.1 + i * 1.3, s * 7.8, 0.06, 1.1, 8, { c });
    });
    // pompa, cauciucurile, panoul de benzinărie
    for (const z of [-15.4, -18]) {
      b.box(-2, 0, z, 1.3, 3.2, 1.2, { c: "#c8302a" });
      b.box(-1.32, 1.9, z, 0.06, 0.8, 0.9, { c: "#fff2d8", kind: LIGHT, power: 0.7 });
      b.ball(-2, 3.8, z, 0.62, { c: "#fff2d8", kind: NIGHT_LIGHT, power: 1.6 }, 10, 7);
    }
    b.box(-4.5, 5.6, -16.8, 8.6, 0.6, 8, { c: "#f4ecdd" });
    b.box(-4.5, 5.5, -16.8, 7.8, 0.1, 7, { c: "#ffe2b4", kind: LIGHT, power: 0.8 });
    for (const z of [-13.6, -20]) b.box(-1.2, 0, z, 0.4, 5.6, 0.4, { c: "#c8302a" });
    b.box(4, 0, -20.5, 0.5, 12, 0.5, { c: "#8b8f92" });
    b.box(4, 9.2, -20.5, 0.6, 3.4, 7.4, { c: "#241c2a" });
    sign(b, "GAS", [4.36, 9.8, -20.5], 0.4, { c: "#ff5a3a", kind: LIGHT, power: 2 }, 0.1);
    for (let i = 0; i < 3; i++) b.cyl(-1.6, i * 0.5, 14.4, 1.1, 0.5, { c: "#1b1b1f" }, 14);
    b.cyl(-1.4, 0, 16.8, 0.9, 2.5, { c: "#4f7f92" }, 12);
    // camioneta și lumea din jurul ei
    b.shiny = true;
    b.at(2.6, 0, -6.4, () => pickup(b), 0.62, 2);
    b.shiny = false;
    stage.person(b, 1.6, 0, 9.4, -0.5, { top: "#26262b", pants: "#3f5a78", hair: "#2b211c", hat: "#5a3b27" }, { hip: 0.92, lean: 0, armR: [14, -8, 40], armL: [20, 10, 60], legR: [3, 8, 2], legL: [-3, 8, 2] });
    stage.operator(b, 13.4, 0, 6.4, Math.PI + 0.35);
    for (const [x, z, k] of [[16, -13, 0.9], [-14, 20, 1.2], [19.6, 14, 1]]) b.at(x, 0.7, z, () => {
      for (let i = 0; i < 9; i++) b.rotate("y", i * 0.7, () => b.rotate("x", i * 1.1, () => b.bar([-0.8 * k, 0, 0.3], [0.8 * k, 0.2, -0.3], 0.05, { c: "#a07a4a" }, 4)));
    });
  }, turn);
  const girl = new Puppet({ top: "#f4efe5", pants: "#5f86b5", calves: "#e0ae8a", hat: "#e2cfa6", hair: "#c9995c", style: "long", skin: "#e0ae8a", shoes: "#7a4a2c" }, stage.lit, S);
  stage.place(girl.group, p, turn, 4.6, y0, 4.4);
  stage.casts.push(girl.group);
  const cool: Pose = { hip: 0.92, lean: -3, armR: [18, -10, 62], armL: [64, 24, 104], legR: [6, 7, 4], legL: [-12, 6, 26] };
  const spin: Pose = { hip: 0.92, lean: 2, armR: [70, 74, 10], armL: [70, 74, 10], legR: [8, 8, 10], legL: [-8, 8, 10] };
  stage.animate(({ time }) => {
    const k = smooth(0.35, 0.75, Math.sin(time * 0.5));
    girl.pose(mixPose(cool, spin, k));
    girl.group.rotation.y = turn - 0.1 + k * Math.sin(time * 1.6) * 0.7;
  });
  const wall = stage.world(p, turn, -9, 0, 0);
  solids.box(wall.x, wall.z, 10.6, 25.6, y0 + 9, turn);
  const roof = stage.world(p, turn, -4.5, 0, -16.8);
  solids.box(roof.x, roof.z, 8.6, 8, y0 + 6.2, turn, y0 + 5.2);
  footprints.push({ x: wall.x, z: wall.z, w: 10, d: 25, turn });
  const g = stage.world(p, turn, 5, 0, -20);
  lamps.add(g.x, y0 + 10, g.z, "#ff5a3a", 4, 1.2);
  for (const z of [-6, 6]) {
    const w = stage.world(p, turn, -2, 0, z);
    lamps.add(w.x, y0 + 8.6, w.z, "#ffd9a0", 1.6, 1.3);
  }
  stage.shots.push({
    ...pick("route"),
    focus: stage.world(p, turn, 3.4, y0 + 2.9, 0), size: 5.4, near: 10, far: 58, lift: 2.2,
    still: { yaw: face - 4, dist: 14, lift: 0, fov: 50, drop: -1.2 },
  });
}

const arcPoints = (from: number, to: number, r0: number, r1: number, n = 7): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const p = polar(from + ((to - from) * i) / n, r0);
    out.push([p.x, p.z]);
  }
  for (let i = n; i >= 0; i--) {
    const p = polar(from + ((to - from) * i) / n, r1);
    out.push([p.x, p.z]);
  }
  return out;
};

// Pontonul cu prieteni, care trage colacul pe lac
export function boat(stage: Stage) {
  const path = circuit(arcPoints(100, 150, 323, 346));
  const mid = polar(125, 334);
  stage.open(mid, 420);
  const b = new Builder();
  b.shiny = true;
  const metal: Look = { c: "#c4ccd2" };
  for (const s of [1, -1]) b.rotate("z", -Math.PI / 2, () => {
    b.cyl(-0.15, -3.7, s * 1.05, 0.42, 7.2, metal, 12);
    b.cyl(-0.15, 3.5, s * 1.05, 0.42, 0.9, metal, 12, 0.2);
  });
  b.box(0, 0.5, 0, 7.4, 0.24, 2.9, { c: "#2b4a8c", top: "#b98d63" });
  for (const s of [1, -1]) {
    b.box(-0.3, 1.26, s * 1.4, 6.2, 0.08, 0.06, metal);
    b.box(-0.3, 0.74, s * 1.42, 6.2, 0.42, 0.04, { c: "#f4efe5" });
    for (let i = 0; i < 6; i++) b.box(-3.3 + i * 1.2, 0.74, s * 1.4, 0.06, 0.56, 0.06, metal);
    b.box(1.7, 0.74, s * 1.02, 2, 0.42, 0.55, { c: "#efe7d8" });
    for (const x of [-2.4, 0.6]) b.box(x, 0.74, s * 1.3, 0.07, 2.2, 0.07, metal);
  }
  b.box(-0.9, 2.94, 0, 3.6, 0.12, 2.9, { c: "#ff5a3a" });
  b.box(-0.9, 3.06, 0, 0.8, 0.05, 2.9, { c: "#f4efe5" });
  b.box(-1, 0.74, 0.7, 0.5, 0.8, 0.6, { c: "#efe7d8" });
  b.box(-3.9, 0.1, 0, 0.6, 1.1, 0.5, { c: "#17171a" });
  const hull = new THREE.Mesh(b.build(), stage.lit);
  const crew = new THREE.Group();
  crew.rotation.order = "YZX";
  hull.scale.setScalar(1.75);
  crew.add(hull);
  const people: Array<[Outfit, number, number, number]> = [
    [{ top: "#f2eee6", pants: "#3f6fa8", calves: "#d9a27e", cap: "#26262b", shades: true }, -2.6, 1.3, 0],
    [{ top: "#d9a27e", pants: "#ff5a3a", calves: "#d9a27e", hair: "#2b211c", shades: true }, 2.4, -0.6, -0.4],
    [{ top: "#ffc23d", pants: "#26262b", calves: "#e0ae8a", hair: "#c9995c", style: "long", skin: "#e0ae8a" }, 4.4, 0.8, 0.5],
    [{ top: "#3aa0c9", pants: "#f2eee6", calves: "#c98f6b", hair: "#1d1714", style: "bun", skin: "#c98f6b" }, 1, 1.1, 0.2],
  ];
  const puppets = people.map(([o, x, z, yaw]) => {
    const k = new Puppet(o, stage.lit, 1.9);
    k.group.position.set(x, 1.3, z);
    k.group.rotation.y = yaw;
    crew.add(k.group);
    return k;
  });
  stage.add(crew);
  // colacul și omul de pe el
  const ringB = new Builder();
  ringB.add(new THREE.TorusGeometry(1.5, 0.62, 9, 20).rotateX(Math.PI / 2), { c: "#ffc22e" });
  ringB.box(0, -0.1, 0, 2, 0.2, 2, { c: "#e0452c" });
  const tube = new THREE.Group();
  tube.rotation.order = "YXZ";
  tube.add(new THREE.Mesh(ringB.build(), stage.lit));
  const rider = new Puppet({ top: "#ff5a3a", pants: "#26262b", calves: "#e0ae8a", hair: "#7a4b2c", skin: "#e0ae8a" }, stage.lit, 1.9);
  rider.group.position.set(-0.7, 0.2, 0);
  tube.add(rider.group);
  stage.add(tube);
  const line = new Builder();
  line.box(0.5, 0, 0, 1, 0.05, 0.05, { c: "#f4efe5" });
  const rope = new THREE.Mesh(line.build(), stage.lit);
  stage.add(rope);
  const foam = [new Wake(26, 3.2, stage.u), new Wake(18, 2, stage.u)];
  foam.forEach((f) => stage.add(f.mesh));
  const shot: Shot = {
    ...pick("boat"),
    focus: new THREE.Vector3(), size: 7, near: 13, far: 80, lift: 5,
    still: { yaw: 0, dist: 24, lift: 4, fov: 50, drop: 0.4 },
  };
  let s = 40;
  const tick = (time: number, dt: number) => {
    s += dt * 10.5;
    const q = path.at(s);
    crew.position.set(q.x, WATER_Y + 0.55 + Math.sin(time * 2.1) * 0.12, q.z);
    crew.rotation.set(Math.sin(time * 1.3) * 0.03, q.yaw, 0.05 + Math.sin(time * 1.9) * 0.02);
    const [ax, ay] = shoulderAt(8);
    puppets[0].pose({ hip: 0.5, lean: 8, armR: limbTo("arm", 0.62 - ax, 0.36 - ay, 6), armL: limbTo("arm", 0.62 - ax, 0.36 - ay, 6), legR: [84, 6, 84], legL: [82, 6, 84] });
    puppets.slice(1).forEach((k, i) => {
      const beat = Math.sin(time * 5 + i * 1.7);
      k.pose({ ...CHEER, hip: 0.92 - Math.abs(beat) * 0.05, roll: beat * 6, armR: [150 + beat * 14, 24, 14], armL: i === 1 ? [40, 20, 50] : [146 - beat * 14, 26, 16], legR: [6, 6, 10 + Math.abs(beat) * 12], legL: [-4, 6, 8 + Math.abs(beat) * 12] });
    });
    const t = path.at(s - 19);
    const slide = Math.sin(time * 0.9) * 4.4;
    const tx = t.x + Math.sin(t.yaw) * slide;
    const tz = t.z + Math.cos(t.yaw) * slide;
    const hop = Math.max(0, Math.sin(time * 3.1)) * 0.7;
    tube.position.set(tx, WATER_Y + 0.5 + hop, tz);
    tube.rotation.set(Math.cos(time * 0.9) * 0.24, t.yaw - Math.cos(time * 0.9) * 0.3, 0.12 + hop * 0.2);
    rider.pose({ hip: 0.12, lean: -6 + hop * 10, armR: Math.sin(time * 0.7) > 0 ? [150, 26, 12] : [20, 30, 20], armL: [18, 34, 16], legR: [92, 14, 18], legL: [90, 14, 22] });
    const back = new THREE.Vector3(q.x - Math.cos(q.yaw) * 6.6, WATER_Y + 1.6, q.z + Math.sin(q.yaw) * 6.6);
    const to = new THREE.Vector3(tx + Math.cos(t.yaw) * 1.9, WATER_Y + 0.8 + hop, tz - Math.sin(t.yaw) * 1.9);
    rope.position.copy(back);
    rope.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), to.clone().sub(back).normalize());
    rope.scale.set(back.distanceTo(to), 1, 1);
    foam[0].update((d) => path.at(s - 5 - d), 1.7, WATER_Y + 0.12);
    foam[1].update((d) => {
      const f = path.at(s - 20.4 - d);
      const o = Math.sin((time - d / 10.5) * 0.9) * 4.4;
      return { x: f.x + Math.sin(f.yaw) * o, z: f.z + Math.cos(f.yaw) * o, yaw: f.yaw };
    }, 1.3, WATER_Y + 0.14);
    const c = path.at(s - 7);
    shot.focus.set(c.x, WATER_Y + 3, c.z);
    shot.still.yaw = q.yaw / DEG + 52;
  };
  stage.onReset(() => (s = 40));
  stage.animate(({ time, dt }) => tick(time, dt));
  shot.prepare = () => {
    tick(3.4, 0);
    return () => {};
  };
  stage.shots.push(shot);
}

// Skijet pe valuri
export function jetski(stage: Stage) {
  const points: Array<[number, number]> = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    const p = polar(-94 + Math.sin(a) * 19, 336 + Math.sin(2 * a) * 13); // un opt întins de-a lungul malului
    points.push([p.x, p.z]);
  }
  const path = circuit(points);
  stage.open(polar(-94, 334), 420);
  const make = (color: string, outfit: Outfit) => {
    const b = new Builder();
    b.shiny = true;
    b.box(0, 0.1, 0, 3, 0.5, 1.1, { c: "#f4efe5" }, 0.86);
    b.box(0.2, 0.55, 0, 2.3, 0.4, 0.8, { c: color }, 0.8);
    b.bar([1, 0.35, 0], [1.95, 0.62, 0], 0.5, { c: color }, 7, 0.12);
    b.box(-0.55, 0.92, 0, 1.3, 0.22, 0.44, { c: "#17171a" });
    b.bar([0.55, 0.9, 0], [0.42, 1.42, 0], 0.08, { c: "#17171a" }, 5);
    b.bar([0.4, 1.42, 0.42], [0.4, 1.42, -0.42], 0.05, { c: "#17171a" }, 5);
    const g = new THREE.Group();
    g.rotation.order = "YZX";
    const mesh = new THREE.Mesh(b.build(), stage.lit);
    mesh.scale.setScalar(S * 0.92);
    const rider = new Puppet(outfit, stage.lit, S * 0.92);
    rider.group.position.set(-0.45 * S, 0.42 * S, 0);
    g.add(mesh, rider.group);
    stage.add(g);
    const foam = new Wake(24, 2.2, stage.u);
    stage.add(foam.mesh);
    return { g, rider, foam };
  };
  const skis = [
    make("#ff4a2b", { top: "#ffc22e", sleeves: "#d3a17e", pants: "#26262b", calves: "#d3a17e", hair: "#1d1714", shades: true, skin: "#d3a17e", shoes: "#d3a17e" }),
    make("#3aa0c9", { top: "#33c28a", sleeves: "#e0ae8a", pants: "#26262b", calves: "#e0ae8a", hair: "#c9995c", style: "long", skin: "#e0ae8a", shoes: "#e0ae8a" }),
  ];
  const spray = new Spray(70, stage.u);
  stage.add(spray.mesh);
  const shot: Shot = {
    ...pick("jetski"),
    focus: new THREE.Vector3(), size: 4.6, near: 10.5, far: 74, lift: 3.4,
    still: { yaw: 0, dist: 12.5, lift: 0.8, fov: 46, drop: -0.6 },
  };
  let s = 0;
  let bank = 0;
  const tick = (time: number, dt: number) => {
    s += dt * 16;
    skis.forEach(({ g, rider, foam }, i) => {
      const at = s - i * 24;
      const q = path.at(at);
      const n = path.at(at + 5);
      let curve = n.yaw - q.yaw;
      curve = Math.atan2(Math.sin(curve), Math.cos(curve));
      if (!i) bank = damp(bank, curve, 5, Math.max(dt, 0.001));
      const jump = Math.max(0, Math.sin(time * 1.7 + i * 2)) ** 3;
      g.position.set(q.x, WATER_Y + 0.35 + jump * 1.5 + Math.sin(time * 5 + i) * 0.08, q.z);
      g.rotation.set(-curve * 0.9, q.yaw, 0.1 + jump * 0.24 + Math.sin(time * 4.4) * 0.04);
      const lean = 24 - jump * 10;
      const [ax, ay] = shoulderAt(lean);
      const reach = limbTo("arm", 0.87 - ax, 0.36 - ay, 8);
      rider.pose({ hip: 0.62 + jump * 0.16, lean, armR: reach, armL: reach, legR: [46 - jump * 16, 12, 72 - jump * 26], legL: [46 - jump * 16, 12, 72 - jump * 26] });
      foam.update((d) => path.at(at - 2.2 - d), 1.5, WATER_Y + 0.12);
      if (i) return;
      shot.focus.set(q.x, WATER_Y + 2.6 + jump * 1.1, q.z);
      shot.still.yaw = q.yaw / DEG + 38;
      for (let k = 0; k < spray.count; k++) {
        const life = (time * 1.7 + k * 0.618) % 1;
        const side = k % 2 ? 1 : -1;
        const out = 0.5 + life * (1.6 + (k % 7) * 0.4);
        const back = 1.4 + life * 6 + (k % 5) * 0.3;
        spray.set(
          k, q.x - Math.cos(q.yaw) * back + Math.sin(q.yaw) * out * side, WATER_Y + 0.2 + Math.sin(Math.min(1, life * 1.15) * Math.PI) * (0.9 + (k % 6) * 0.42),
          q.z + Math.sin(q.yaw) * back + Math.cos(q.yaw) * out * side, 0.5 + life * 1.5, 0.75 * (1 - life)
        );
      }
    });
    spray.commit();
  };
  stage.onReset(() => (s = 0));
  stage.animate(({ time, dt }) => tick(time, dt));
  shot.prepare = () => {
    tick(0.72, 0);
    return () => {};
  };
  stage.shots.push(shot);
}

// Decapotabila roșie, cu mâinile în aer
function convertible(b: Builder) {
  const red: Look = { c: "#d4281f" };
  const seat: Look = { c: "#f0e2c8" };
  const chrome: Look = { c: "#d5d9dc" };
  b.box(0, 0.34, 0, 5.3, 0.46, 1.92, red);
  b.box(1.65, 0.8, 0, 1.9, 0.2, 1.84, red, 0.95);
  b.box(-1.95, 0.8, 0, 1.4, 0.24, 1.84, red, 0.93);
  for (const s of [1, -1]) {
    b.box(-0.25, 0.8, s * 0.9, 2.1, 0.2, 0.12, red);
    b.box(-2.3, 0.98, s * 0.82, 0.9, 0.24, 0.14, red, 0.6); // aripile din spate
    b.box(0, 0.6, s * 0.97, 5, 0.05, 0.02, chrome);
    for (const x of [1.62, -1.6]) wheel(b, x, 0.37, s * 0.86, 0.37, 0.24, s);
    b.box(2.62, 0.58, s * 0.66, 0.08, 0.17, 0.4, { c: "#fff0d2", kind: LIGHT, power: 3 });
    b.box(-2.67, 0.62, s * 0.7, 0.06, 0.16, 0.36, { c: "#ff2414", kind: LIGHT, power: 2.2 });
    b.bar([0.86, 0.94, s * 0.82], [0.52, 1.42, s * 0.74], 0.04, chrome, 4);
  }
  b.box(0.52, 1.4, 0, 0.05, 0.05, 1.5, chrome);
  b.quad([0.84, 0.98, 0.8], [0.84, 0.98, -0.8], [0.53, 1.4, -0.72], [0.53, 1.4, 0.72], { c: "#9fb8c4" });
  b.box(-0.2, 0.62, 0, 1.9, 0.16, 1.6, { c: "#5a2a22" });
  for (const x of [0.05, -1.05]) {
    b.box(x, 0.7, 0, 0.6, 0.2, 1.5, seat);
    b.box(x - 0.34, 0.76, 0, 0.18, 0.52, 1.5, seat);
  }
  b.box(2.66, 0.4, 0, 0.1, 0.18, 1.8, chrome);
  b.box(-2.68, 0.4, 0, 0.1, 0.18, 1.8, chrome);
}
export function cruise(stage: Stage) {
  const b = new Builder();
  b.shiny = true;
  convertible(b);
  const car = new THREE.Group();
  car.rotation.order = "YZX";
  const body = new THREE.Mesh(b.build(), stage.lit);
  body.scale.setScalar(1.86);
  car.add(body);
  const cast: Array<[Outfit, number, number]> = [
    [{ top: "#f2eee6", pants: "#26262b", hair: "#1d1714", shades: true, skin: "#d3a17e" }, 0.1, -0.86],
    [{ top: "#3aa0c9", pants: "#26262b", hair: "#c9995c", style: "long", shades: true, skin: "#e0ae8a" }, 0.1, 0.86],
    [{ top: "#ffc23d", pants: "#26262b", hair: "#5a3524", style: "long", skin: "#e0ae8a" }, -2, -0.8],
    [{ top: "#26262b", pants: "#26262b", hat: "#e2cfa6", hair: "#2b211c", skin: "#c98f6b" }, -2, 0.8],
  ];
  const people = cast.map(([o, x, z], i) => {
    const k = new Puppet(o, stage.lit, 1.72);
    k.group.position.set(x, i < 2 ? 0.98 : 1.32, z);
    car.add(k.group);
    return k;
  });
  stage.add(car, true);
  const shot: Shot = {
    ...pick("road"),
    focus: new THREE.Vector3(), size: 5.6, near: 11, far: 66, lift: 4.2,
    still: { yaw: 0, dist: 14, lift: 1.3, fov: 42, drop: 0 },
  };
  let deg = 250;
  const tick = (time: number, dt: number) => {
    deg = (deg - ((15 * dt) / ROAD_CAR) / DEG + 360) % 360;
    const rad = ROAD_CAR - 2.7;
    const q = polar(deg, rad);
    const ahead = polar(deg - 0.5, rad);
    const y = roadHeight(q.x, q.z);
    const yaw = Math.atan2(-(ahead.z - q.z), ahead.x - q.x);
    car.position.set(q.x, y + 0.08, q.z);
    car.rotation.set(0, yaw, Math.atan2(roadHeight(ahead.x, ahead.z) - y, 1.6));
    const [ax, ay] = shoulderAt(4);
    const hold = limbTo("arm", 0.5 - ax, 0.4 - ay, 5);
    const sway = Math.sin(time * 4.4);
    people[0].pose({ ...SIT, hip: 0.2, armR: hold, armL: hold });
    people[1].pose({ ...SIT, hip: 0.2, armR: [150 + sway * 16, 24, 14], armL: [30, 10, 40] });
    people[2].pose({ ...CHEER, hip: 0.5, lean: 2 + sway * 4, roll: sway * 6, armR: [152 + sway * 12, 22, 12], legR: [40, 6, 70], legL: [36, 6, 70] });
    people[3].pose({ ...CHEER, hip: 0.5, lean: 4 - sway * 4, roll: -sway * 6, armL: [150 - sway * 14, 26, 12], legR: [40, 6, 70], legL: [36, 6, 70] });
    shot.focus.set(q.x, y + 2.6, q.z);
    shot.still.yaw = yaw / DEG + 30;
  };
  stage.onReset(() => (deg = 250));
  stage.animate(({ time, dt }) => tick(time, dt));
  shot.prepare = () => {
    tick(1.2, 0);
    return () => {};
  };
  stage.shots.push(shot);
  stage.onRoad.push(car.position);
}

// Piscina motelului, văzută de sus: flamingo, șezlonguri, neon
export function pool(stage: Stage) {
  const { builder: b, lamps, solids, footprints, trees } = stage.city;
  const p = SPOTS.pool;
  const face = 88;
  const turn = face * DEG;
  const r = stage.r;
  stage.open(p);
  stage.light(p, 32, "rgba(255,110,170,.5)", 0.15);
  const y0 = groundHeight(p.x, p.z);
  // conturul bazinului, ca un bob de fasole
  const edge = (a: number, grow = 0): [number, number] => {
    const k = 1 + 0.2 * Math.cos(2 * a) - 0.17 * Math.sin(a);
    return [4 + Math.cos(a) * (6 * k + grow), Math.sin(a) * (10.4 * k + grow)];
  };
  stage.paint((q) => q.yard(p, 54, 52, turn, "#cfae88", () => {
    q.ctx.fillStyle = "#e6d6bb";
    q.ctx.beginPath();
    q.ctx.roundRect(-8, -18, 24, 36, 6);
    q.ctx.fill();
  }));
  b.at(p.x, y0, p.z, () => {
    b.prism([[-9, -19], [17, -19], [17, 19], [-9, 19]].reverse() as Array<[number, number]>, -2, 0.12, { c: "#cbb795", top: "#e4d4b8" });
    const n = 40;
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(i / n) * TAU, ((i + 1) / n) * TAU];
      const [p0, p1, q0, q1] = [edge(a0), edge(a1), edge(a0, 0.9), edge(a1, 0.9)];
      b.quad([p1[0], 0.34, p1[1]], [p0[0], 0.34, p0[1]], [q0[0], 0.34, q0[1]], [q1[0], 0.34, q1[1]], { c: "#f6f2ea" });
      b.quad([q1[0], 0.1, q1[1]], [q1[0], 0.34, q1[1]], [q0[0], 0.34, q0[1]], [q0[0], 0.1, q0[1]], { c: "#e2dac8" });
    }
    // motelul în L, cu două etaje
    const wing = (x: number, z: number, long: number, spin: number) => b.at(x, 0, z, () => {
      b.box(0, -1, 0, 8, 8.2, long, { c: "#e9a9a0", top: "#b58e80" });
      b.box(4.9, 3.4, 0, 2, 0.3, long, { c: "#f6ece0" });
      b.box(4.4, 7.2, 0, 11, 0.5, long + 1, { c: "#f6ece0" });
      b.box(9.92, 7.24, 0, 0.12, 0.3, long + 1, { c: "#35e0ff", kind: LIGHT, power: 1.8 });
      const rooms = Math.floor(long / 5);
      for (let i = 0; i < rooms; i++) for (const y of [0.1, 3.7]) {
        const z0 = -long / 2 + (i + 0.5) * (long / rooms);
        b.box(4.05, y, z0 - 1, 0.12, 2.6, 1.3, { c: ["#3aa0a0", "#ffc23d", "#ff6a4a"][(i + (y > 1 ? 1 : 0)) % 3] });
        b.box(4.05, y + 0.9, z0 + 0.9, 0.12, 1.3, 1.7, { c: "#ffd9a0", kind: NIGHT_LIGHT, power: 0.9 });
      }
      for (let i = 0; i <= rooms; i++) b.box(5.8, 0, -long / 2 + i * (long / rooms), 0.18, 7.2, 0.18, { c: "#f6ece0" });
      for (let i = 0; i < rooms * 5; i++) b.box(5.84, 3.7, -long / 2 + i * (long / (rooms * 5)), 0.06, 1, 0.06, { c: "#35a0a0" });
      b.box(5.84, 4.7, 0, 0.1, 0.1, long, { c: "#35a0a0" });
    }, spin);
    wing(-16.5, 0, 38, 0);
    wing(-0.6, -25.4, 24, -Math.PI / 2);
    // firma
    b.box(17.4, 0, 20, 0.7, 14, 0.7, { c: "#8b8f92" });
    b.box(17.4, 0, 24, 0.7, 10, 0.7, { c: "#8b8f92" });
    b.box(17.4, 9.4, 21.6, 0.8, 3.6, 12.6, { c: "#2a1c30" });
    sign(b, "MOTEL", [17.9, 9.95, 21.6], 0.42, { c: "#ff5aa0", kind: LIGHT, power: 2.2 }, 0.1);
    b.box(17.4, 7.6, 21, 0.7, 1.4, 6.6, { c: "#2a1c30" });
    sign(b, "OPEN", [17.82, 7.85, 21], 0.18, { c: "#35e0ff", kind: LIGHT, power: 2 }, 0.08);
    // săgeata cu becuri, spre motel
    for (let i = 0; i < 12; i++) {
      const a = 0.3 + (i / 11) * 2.2;
      b.ball(17.4, 11.6 + Math.sin(a) * 3.8, 23 + Math.cos(a) * 7.6, 0.24, { c: "#ffd48a", kind: LIGHT, power: 3 }, 6, 5);
    }
    // șezlonguri și umbrele
    const looks: Outfit[] = [
      { top: "#ff5a3a", pants: "#e0ae8a", calves: "#e0ae8a", skin: "#e0ae8a", hair: "#c9995c", style: "long", shades: true, shoes: "#e0ae8a" }, { top: "#d3a17e", pants: "#3aa0c9", calves: "#d3a17e", skin: "#d3a17e", hair: "#1d1714", shades: true, shoes: "#d3a17e" },
      { top: "#26262b", pants: "#c98f6b", calves: "#c98f6b", skin: "#c98f6b", hair: "#1d1714", style: "bun", shoes: "#c98f6b" },
    ];
    [-13, -8, 9, 14].forEach((z, i) => {
      b.at(-5.4, 0.12, z, () => {
        b.box(0, 0.45, 0, 3.4, 0.16, 1.4, { c: "#f6f2ea" });
        b.at(-1.7, 0.5, 0, () => b.rotate("z", 0.9, () => b.box(-0.7, 0, 0, 1.6, 0.16, 1.4, { c: "#f6f2ea" })));
        for (const x of [1.4, -1.2]) for (const s of [0.55, -0.55]) b.box(x, 0, s, 0.12, 0.5, 0.12, { c: "#d9cdb8" });
        if (i !== 1) stage.person(b, -0.9, 0.1, 0, 0, looks[i % 3], { hip: 0.34, lean: -44, armR: [-20, 20, 40], armL: [150, 30, 110], legR: [88, 5, 4], legL: [100, 5, 40] }, 1.85);
      });
      if (i % 2) b.at(-5.8, 0.12, z + 2.6, () => {
        b.cyl(0, 0, 0, 0.09, 4.2, { c: "#f6f2ea" }, 6);
        for (let k = 0; k < 8; k++) {
          const [a0, a1] = [(k / 8) * TAU, ((k + 1) / 8) * TAU];
          b.quad([0, 4.5, 0], [Math.cos(a1) * 2.5, 3.6, Math.sin(a1) * 2.5], [Math.cos(a0) * 2.5, 3.6, Math.sin(a0) * 2.5], [0, 4.5, 0], { c: k % 2 ? "#ff6a8a" : "#f6f2ea" });
        }
      });
    });
    stage.person(b, 13.4, 0.12, -6, Math.PI, { top: "#ffc23d", pants: "#26262b", calves: "#e0ae8a", hair: "#7a4b2c" }, CHEER, 2);
    stage.operator(b, 14.6, 0.12, 9, Math.PI + 0.4);
  }, turn);
  // apa: luminată din interior, cu valuri de lumină pe fund
  const shape = new THREE.Shape(Array.from({ length: 48 }, (_, i) => {
    const [x, z] = edge((i / 48) * TAU, 0.05);
    return new THREE.Vector2(x, -z);
  }));
  const water = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: stage.u,
    vertexShader: "varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying vec3 vW;
      void main() {
        vec2 p = vW.xz * .055;
        float a = texture(uNoise, p + vec2(uTime * .021, uTime * .013)).b, b = texture(uNoise, p * 1.37 - vec2(uTime * .017, -uTime * .019)).b;
        float web = pow(clamp(1. - abs(a - b) * 5.5, 0., 1.), 5.);
        vec3 v = normalize(cameraPosition - vW);
        vec3 c = mix(vec3(.02, .42, .5), vec3(.1, .78, .8), a) + web * vec3(.4, .62, .56);
        c *= (uSkyAmb * .55 + uSunCol * .26 * uShadowOn) + uNight * vec3(.62, .8, .84);
        c = mix(c, env(reflect(-v, normalize(vec3((a - .5) * .3, 1., (b - .5) * .3))), 1.), .06 + .5 * pow(1. - max(v.y, 0.), 4.));
        gl_FragColor = vec4(withFog(c, vW), 1.);
      }`,
  }));
  stage.place(water, p, turn, 0, y0 + 0.2, 0);
  // flamingo gonflabil, colaci și înotători
  const bird = stage.prop((k) => {
    const pink: Look = { c: "#ff6fa0" };
    k.add(new THREE.TorusGeometry(1.35, 0.55, 9, 20).rotateX(Math.PI / 2).translate(0, 0.35, 0), pink);
    const neck: V3[] = [[1.35, 0.6, 0], [1.9, 1.5, 0], [1.5, 2.5, 0], [1.75, 3.2, 0], [2.3, 3.2, 0]];
    for (let i = 0; i < 4; i++) k.bar(neck[i], neck[i + 1], 0.32 - i * 0.03, pink, 8);
    k.ball(2.2, 3.2, 0, 0.4, pink, 9, 7);
    k.bar([2.5, 3.2, 0], [2.95, 2.8, 0], 0.17, { c: "#17171a" }, 6, 0.06);
    k.bar([-1.5, 0.6, 0], [-2.3, 1.5, 0], 0.4, pink, 7, 0.1);
  }, 1.25);
  const floater = new Puppet({ top: "#f2eee6", pants: "#3aa0c9", calves: "#e0ae8a", hair: "#2b211c", shades: true, skin: "#e0ae8a", shoes: "#e0ae8a" }, stage.lit, 1.9);
  bird.add(floater.group);
  floater.group.scale.setScalar(1.9 / 1.25);
  floater.group.position.set(-0.7, 0.35, 0);
  const rings = ["#ffc22e", "#f6f2ea"].map((c) => stage.prop((k) => {
    k.add(new THREE.TorusGeometry(1.1, 0.42, 8, 18).rotateX(Math.PI / 2).translate(0, 0.2, 0), { c });
  }, 1));
  const swimmer = new Puppet({ top: "#d3a17e", pants: "#ff5a3a", calves: "#d3a17e", hair: "#1d1714", skin: "#d3a17e", shoes: "#d3a17e" }, stage.lit, 1.9);
  stage.add(swimmer.group);
  stage.animate(({ time }) => {
    const [fx, fz] = [4.6 + Math.sin(time * 0.21) * 1.7, -1 + Math.sin(time * 0.17 + 1) * 4.4];
    bird.position.copy(stage.world(p, turn, fx, y0 + 0.22 + Math.sin(time * 1.5) * 0.06, fz));
    bird.rotation.set(Math.sin(time * 1.2) * 0.04, turn + Math.sin(time * 0.13) * 1.2, Math.sin(time * 1.6) * 0.04);
    floater.pose({ hip: 0.12, lean: -26, armR: [-10, 40, 30], armL: Math.sin(time * 0.6) > 0.2 ? [150, 24, 20] : [10, 44, 20], legR: [92, 16, 26], legL: [90, 16, 30] });
    rings.forEach((k, i) => {
      k.position.copy(stage.world(p, turn, 3 + i * 2.6 + Math.sin(time * 0.2 + i * 3), y0 + 0.2, (i ? 7.6 : -7.4) + Math.cos(time * 0.16 + i) * 1.1));
      k.rotation.y = time * 0.1 + i;
    });
    const a = time * 0.34;
    const [sx, sz] = [4 + Math.cos(a) * 3.6, Math.sin(a) * 7.4];
    swimmer.group.position.copy(stage.world(p, turn, sx, y0 - 1.0 + Math.sin(time * 2.4) * 0.05, sz));
    swimmer.group.rotation.set(0, turn - Math.atan2(Math.cos(a) * 7.4, -Math.sin(a) * 3.6), 0);
    const stroke = time * 3.2;
    swimmer.pose({ hip: 0.52, lean: 78, armR: [90 + Math.sin(stroke) * 80, 14, 10], armL: [90 - Math.sin(stroke) * 80, 14, 10], legR: [-72 + Math.sin(stroke * 2) * 12, 3, 8], legL: [-72 - Math.sin(stroke * 2) * 12, 3, 8] });
  });
  // șiruri de becuri peste piscină
  for (const s of [1, -1]) for (let i = 0; i <= 14; i++) {
    const k = i / 14;
    const w = stage.world(p, turn, -8 + k * 24, 0, s * (4 + k * 12));
    lamps.add(w.x, y0 + 6.4 - Math.sin(k * Math.PI) * 1.6, w.z, i % 2 ? "#ffd48a" : "#ff7ab0", 0.6, 1.3, 1);
  }
  for (const [x, z] of [[-10.6, -9], [-10.6, 3], [-10.6, 15], [-2, -19.6], [8, -19.6]]) {
    const w = stage.world(p, turn, x, 0, z);
    lamps.add(w.x, y0 + 3, w.z, "#ffc890", 0.8, 0.55);
  }
  const c = stage.world(p, turn, 4, 0, 0);
  lamps.add(c.x, y0 + 0.6, c.z, "#35e0e8", 3, 0.7);
  const sg = stage.world(p, turn, 18.4, 0, 21.6);
  lamps.add(sg.x, y0 + 9, sg.z, "#ff5aa0", 5, 1);
  for (const [x, z, w, d] of [[-14, 0, 14, 38.6], [-0.6, -23, 24.6, 13]]) {
    const w0 = stage.world(p, turn, x, 0, z);
    solids.box(w0.x, w0.z, w, d, y0 + 7.8, turn);
    footprints.push({ x: w0.x, z: w0.z, w, d, turn });
  }
  solids.box(sg.x, sg.z, 1.4, 12.6, y0 + 14.6, turn);
  for (const [x, z] of [[14.6, -15], [-7, 17.4], [15, 15.6], [-7.6, -16.6], [21, 0], [20, -9]]) {
    const w = stage.world(p, turn, x, 0, z);
    trees.push({ x: w.x, y: y0, z: w.z, size: r.range(0.9, 1.15), kind: "palm", tint: r.next() });
  }
  stage.shots.push({
    ...pick("pool"),
    focus: stage.world(p, turn, 3.4, y0 + 1.4, 0), size: 8, near: 11, far: 64, lift: 14,
    still: { yaw: face - 24, dist: 13, lift: 12.5, fov: 56, drop: 0.4 },
  });
}

// Fântâna care dansează, în fața sferei
const FOUNTAIN = { x: 87, z: -15.4, r: 7 };
function fountain(stage: Stage) {
  const { builder: b, lamps } = stage.city;
  const f = FOUNTAIN;
  for (let i = 0; i < 30; i++) {
    const [a, c] = [(i / 30) * TAU, ((i + 1) / 30) * TAU];
    b.bar([f.x + Math.cos(a) * f.r, 0.3, f.z + Math.sin(a) * f.r], [f.x + Math.cos(c) * f.r, 0.3, f.z + Math.sin(c) * f.r], 0.4, { c: "#d9ccb4" }, 5);
  }
  const jets = Array.from({ length: 13 }, (_, i) => (i ? { x: f.x + Math.cos((i / 12) * TAU) * 4.7, z: f.z + Math.sin((i / 12) * TAU) * 4.7 } : f));
  for (const j of jets) lamps.add(j.x, 0.5, j.z, "#6fd0ff", 0.9, 0.9, 1);
  const spray = new Spray(jets.length * 9, stage.u);
  stage.add(spray.mesh);
  stage.animate(({ time }) => {
    jets.forEach((j, i) => {
      const h = i ? 2.4 + 3.2 * Math.max(0, Math.sin(time * 1.5 + i * 1.05)) : 6.5 + 3.4 * Math.sin(time * 0.9);
      for (let k = 0; k < 9; k++) {
        const t = (time * 0.8 + k / 9 + i * 0.13) % 1;
        const y = h * 4 * t * (1 - t); // urcă și cade înapoi
        spray.set(i * 9 + k, j.x + Math.cos(i * 2.4) * t * 0.9, 0.4 + y, j.z + Math.sin(i * 2.4) * t * 0.9, 0.55 + t * 0.9, 0.62 * (1 - t * 0.7));
      }
    });
    spray.commit();
  });
}

// Interviul de pe Strip (Las Vegas), cu sfera de leduri în spate: ochiul de pe ea se uită după dronă
export function vegas(stage: Stage) {
  const { builder: b, lamps } = stage.city;
  const p = { x: 100, z: 0 };
  const face = -27;
  const turn = face * DEG;
  stage.open(null);
  const u = { ...stage.u, uLook: { value: new THREE.Vector3(1, 0, 0) }, uOpen: { value: 1 } };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(SPHERE.r, 72, 48), new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: "varying vec3 vW, vD; void main() { vD = normalize(position); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying vec3 vW, vD;
      uniform vec3 uLook;
      uniform float uOpen;
      void main() {
        // ledurile: puncte pe paralele și meridiane
        float lat = asin(clamp(vD.y, -1., 1.)), lon = atan(vD.z, vD.x);
        float rows = 150., row = floor(lat * rows / 3.14159) + .5;
        float cols = max(8., floor(rows * 2. * cos(row * 3.14159 / rows)));
        vec2 cell = vec2(fract(lon / 6.28318 * cols), fract(lat * rows / 3.14159)) - .5;
        float l0 = row * 3.14159 / rows, o0 = (floor(lon / 6.28318 * cols) + .5) / cols * 6.28318;
        float far = smoothstep(60., 150., distance(cameraPosition, vW));
        vec3 d = normalize(mix(vec3(cos(l0) * cos(o0), sin(l0), cos(l0) * sin(o0)), vD, far));
        vec3 right = normalize(cross(vec3(0., 1., 0.), uLook)), up = cross(uLook, right);
        float x = dot(d, right), y = dot(d, up), z = dot(d, uLook);
        float r = acos(clamp(z, -1., 1.));
        vec3 red = vec3(1., .16, .07), paper = vec3(1., .92, .82);
        float lid = .62 * (1. - x * x * 1.06) * uOpen;
        float inside = smoothstep(.02, -.02, abs(y) - lid) * step(0., z);
        float iris = smoothstep(.6, .57, r), pupil = smoothstep(.25, .22, r);
        float blades = .55 + .45 * step(.5, fract(atan(y, x) / 6.28318 * 7. + r * .9 + uTime * .02));
        vec3 eye = mix(paper * (.52 - .2 * r), red * (.45 + .75 * blades) * (.55 + r * .8), iris);
        eye = mix(eye, vec3(.012), pupil);
        eye += paper * smoothstep(.075, .045, length(vec2(x + .14, y - .16))) * .9;
        eye = mix(eye, vec3(.05, .006, .004), smoothstep(.03, .01, abs(r - .585)));
        // în jurul ochiului: inelele obiectivului, care pulsează
        float ring = smoothstep(.42, .5, abs(fract(r * 3.2 - uTime * .22) - .5));
        vec3 skin = mix(vec3(.07, .01, .014), red * .5, ring * smoothstep(3.1, .7, r));
        vec3 c = mix(skin, eye, inside) + red * smoothstep(.05, .0, abs(abs(y) - lid)) * step(0., z) * 1.3;
        c *= mix(smoothstep(.66, .28, length(cell)) * 1.5, 1., far) * (.34 + .66 * max(uNight, .2)) * 1.25;
        gl_FragColor = vec4(withFog(c + .004, vW), 1.);
      }`,
  }));
  ball.position.set(SPHERE.x, SPHERE.y, SPHERE.z);
  stage.add(ball);
  stage.paint((q) => {
    q.disc(p.x, p.z, 5.2, "#8a7a68");
    q.disc(p.x, p.z, 4.6, "#b7a48e");
    q.disc(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r + 1.4, "#8a7a68");
    q.disc(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r, "#0f5566");
  });
  fountain(stage);
  stage.light(SPHERE, 46, "rgba(255,84,48,.5)", 0.3);
  stage.paint((q) => {
    q.disc(SPHERE.x, SPHERE.z, SPHERE.r + 4.6, "#8a7a68");
    q.disc(SPHERE.x, SPHERE.z, SPHERE.r + 3.4, "#4a4048");
  });
  const to = new THREE.Vector3();
  stage.animate(({ time, dt, camera }) => {
    to.set(camera.x - SPHERE.x, (camera.y - SPHERE.y) * 0.9, camera.z - SPHERE.z).normalize();
    to.y = Math.max(-0.25, Math.min(0.7, to.y));
    u.uLook.value.lerp(to.normalize(), 1 - Math.exp(-2.2 * Math.max(dt, 0.0001))).normalize();
    const blink = (time * 0.23) % 1;
    u.uOpen.value = blink > 0.965 ? Math.abs(blink - 0.9825) / 0.0175 : 1;
  });

  stage.open(p);
  const host = new Puppet({ top: "#f2eee6", sleeves: "#f2eee6", pants: "#26262b", hair: "#2b211c", skin: "#d3a17e" }, stage.lit, S);
  const guest = new Puppet({ top: "#8d2f3a", pants: "#26262b", hair: "#1d1714", hat: "#17171a", shades: true, skin: "#8a5a3e", shoes: "#d9a23c" }, stage.lit, S);
  stage.place(host.group, p, turn, 0, 0.05, 1.3, 0.9);
  stage.place(guest.group, p, turn, 0, 0.05, -1.3, -0.9);
  stage.casts.push(host.group, guest.group);
  const mic = stage.prop((k) => {
    k.cyl(0, 0, 0, 0.03, 0.26, { c: "#17171a" }, 7);
    k.ball(0, 0.3, 0, 0.062, { c: "#2b2b30" }, 7, 5);
    k.box(0, 0.15, 0, 0.13, 0.09, 0.13, { c: "#ff4a2b" });
  }, S, false);
  stage.animate(({ time }) => {
    const talk = Math.sin(time * 0.6 + 1) > 0;
    const nod = Math.sin(time * 5.2) * 2.4;
    host.pose({ hip: 0.92, lean: 4 + (talk ? nod : 0), armR: [28, 6, 76], armL: [54, talk ? 6 : -14, talk ? 74 : 34], legR: [4, 4, 3], legL: [-3, 4, 3] });
    guest.pose({ hip: 0.92, lean: 1 + (talk ? 0 : nod), armR: talk ? [10, 8, 30] : [44 + nod * 6, 26, 62], armL: talk ? [8, 8, 26] : [38 - nod * 5, 30, 70], legR: [4, 6, 3], legL: [-4, 6, 3] });
    const hand = stage.world(p, turn, 0.95, 0, talk ? 0.6 : -0.32);
    mic.position.set(hand.x, talk ? 2.68 : 2.56, hand.z);
    mic.rotation.set(0, turn, talk ? -0.3 : 0.25, "YXZ");
  });
  b.at(p.x, 0, p.z, () => {
    stage.operator(b, 6.4, 0.05, -5.4, Math.PI - 0.7);
    b.box(3.4, 0, 6.6, 0.14, 4.4, 0.14, { c: "#2b2b30" });
    b.at(3.4, 4.4, 6.6, () => b.rotate("z", 0.4, () => {
      b.box(0, 0, 0, 0.4, 1.4, 2, { c: "#17171a" });
      b.box(-0.24, 0.1, 0, 0.06, 1.2, 1.8, { c: "#fff2d8", kind: LIGHT, power: 1.6 });
    }), -0.3);
    // trecători
    const looks: Outfit[] = [{ top: "#ff5a8a", pants: "#26262b", hair: "#c9995c", style: "long" }, { top: "#3aa0c9", pants: "#4b5a78", hair: "#2b211c" }, { top: "#ffc23d", pants: "#26262b", hair: "#5a3524", style: "bun" }];
    looks.forEach((o, i) => stage.person(b, -7 - i * 2.6, 0.05, -0.6 + (i % 2) * 1.6, i % 2 ? 0.2 : Math.PI, o, STAND, 1.95));
  }, turn);
  const w = stage.world(p, turn, 3, 0, 0);
  lamps.add(w.x, 4.6, w.z, "#ffe2b4", 1.6, 0.6);
  stage.shots.push({
    ...pick("vegas"),
    focus: new THREE.Vector3(p.x, 2.8, p.z), size: 4, near: 8.5, far: 54, lift: 2.4,
    still: { yaw: face - 2, dist: 9.4, lift: 0.1, fov: 56, drop: -2.2 },
  });
}
