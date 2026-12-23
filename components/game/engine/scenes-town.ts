import * as THREE from "three";
import { Builder, CHROME, GLASS, LIGHT, WINDOWS, type Look } from "./builder";
import { sign } from "./city-kit";
import { Puppet, STAND, bake, mixPose, type Outfit, type Pose } from "./figure";
import { CANAL, IN_TOWN, SPOTS, WATER_Y, eyeZ } from "./layout";
import { DEG, TAU, smooth } from "./math";
import { S, pick, type Spot, type Stage, type V3 } from "./stage";

// Cluj, partea a doua: scenele din oraș și cele de noapte, făcute după restul proiectelor din portofoliu

const SIT: Pose = { hip: 0.46, lean: 6, armR: [44, 8, 46], armL: [40, 8, 50], legR: [84, 6, 88], legL: [82, 6, 86] };

// Cursa de rățuște (Rotaract): sute de rațe galbene pe canal, cu publicul pe mal
export function ducks(stage: Stage) {
  const { builder: b, lamps } = stage.city;
  const r = stage.r;
  const centre: Spot = { x: 40, z: eyeZ(40) };
  stage.open(centre);
  const db = new Builder();
  const yellow: Look = { c: "#ffc91f" };
  db.ball(0, 0.32, 0, 0.52, yellow, 9, 6, 0.78);
  db.bar([-0.3, 0.42, 0], [-0.66, 0.72, 0], 0.2, yellow, 6, 0.05);
  db.ball(0.3, 0.88, 0, 0.32, yellow, 8, 6);
  db.box(0.66, 0.76, 0, 0.26, 0.1, 0.28, { c: "#ff7a1f" });
  for (const s of [1, -1]) db.box(0.53, 0.92, s * 0.17, 0.06, 0.09, 0.07, { c: "#17171a" });
  const count = 150;
  const mesh = new THREE.InstancedMesh(db.build(), stage.lit, count);
  mesh.frustumCulled = false;
  const flock = Array.from({ length: count }, () => ({ s: r.next(), lane: (r.next() + r.next() - 1) * (CANAL - 1.2), k: r.range(0.9, 1.12), size: r.range(1.3, 1.75), spin: r.range(-0.6, 0.6) }));
  stage.add(mesh, true);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const from = 86;
  const length = 79;
  stage.animate(({ time }) => {
    flock.forEach((d, i) => {
      const x = from - ((d.s * length + time * 1.9 * d.k) % length);
      const lane = d.lane + Math.sin(time * 0.5 + i) * 0.4;
      const bend = Math.atan2(eyeZ(x - 1) - eyeZ(x), -1);
      e.set(Math.sin(time * 2.1 + i) * 0.1, -bend + Math.sin(time * 0.7 + i * 2) * 0.5 + d.spin, Math.sin(time * 1.7 + i * 3) * 0.08, "YXZ");
      mesh.setMatrixAt(i, m.compose(v.set(x, WATER_Y + 0.02 + Math.sin(time * 2.3 + i * 1.7) * 0.07, eyeZ(x) + lane), q.setFromEuler(e), new THREE.Vector3(d.size, d.size, d.size)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  // poarta de sosire, în carouri, peste canal
  const gx = 11;
  const gz = eyeZ(gx);
  for (const s of [1, -1]) b.box(gx, WATER_Y, gz + s * (CANAL + 1), 0.6, 10.6, 0.6, { c: "#f4efe5" });
  for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) b.box(gx, 5.4 + j * 0.95, gz - CANAL - 0.9 + (i + 0.5) * 0.94, 0.4, 0.95, 0.94, { c: (i + j) % 2 ? "#17171a" : "#f4efe5" });
  lamps.add(gx, 5, gz, "#ffd9a0", 2, 1.2);
  const colors = ["#ff4a2b", "#f2eee6", "#3aa0c9", "#ffc23d", "#5fbf74", "#8a6bd6"];
  for (const arms of ["up", "down"] as const) {
    stage.crowd(24, arms, colors, () => {
      const x = r.range(15, 74);
      return { p: new THREE.Vector3(x, 0, eyeZ(x) + CANAL + r.range(1.6, 4.4)), yaw: Math.PI / 2 + r.range(-0.5, 0.5), scale: S * 0.9, energy: 0.8 };
    });
  }
  for (let i = 0; i < 9; i++) {
    const [x, z] = [18 + i * 6.6, eyeZ(18 + i * 6.6) + CANAL + 5.6];
    b.ball(x, 6.4 + (i % 2), z, 0.8, { c: i % 3 ? "#ffc91f" : "#ff4a2b" }, 8, 6, 1.15);
    b.box(x, 0, z, 0.06, 5.8 + (i % 2), 0.06, { c: "#f4efe5" });
  }
  stage.shots.push({
    ...pick("ducks"),
    focus: new THREE.Vector3(centre.x, WATER_Y + 1, centre.z), size: 5.4, near: 8, far: 56, lift: 13,
    still: { yaw: 196, dist: 9.5, lift: 7.6, fov: 52, drop: 0.4 },
  });
}

// Interviul din piață (BAcademia): microfonul, foile cu întrebări și biserica în spate
export function interview(stage: Stage) {
  const { builder: b, lamps } = stage.city;
  const p = IN_TOWN.interview;
  const face = 146;
  const turn = face * DEG;
  const r = stage.r;
  stage.open(p);
  stage.paint((q) => {
    q.disc(p.x, p.z, 11.5, "#a89d8a");
    q.disc(p.x, p.z, 10.6, "#c0b5a1");
    q.disc(p.x, p.z, 5, "#b3a793");
  });
  const host: Outfit = { top: "#f6f2ea", sleeves: "#f6f2ea", pants: "#1b1b1f", hair: "#1f1713", style: "long", skin: "#dca583" };
  const guest: Outfit = { top: "#1b1b1f", pants: "#1b1b1f", calves: "#ecc0a0", hair: "#c9995c", style: "long", skin: "#ecc0a0" };
  const a = new Puppet(host, stage.lit, S);
  const g = new Puppet(guest, stage.lit, S);
  stage.place(a.group, p, turn, 0, 0, 1.35, 0.95);
  stage.place(g.group, p, turn, 0, 0, -1.35, -0.95);
  stage.casts.push(a.group, g.group);
  const mic = stage.prop((k) => {
    k.cyl(0, 0, 0, 0.03, 0.26, { c: "#17171a" }, 7);
    k.ball(0, 0.3, 0, 0.062, { c: "#2b2b30" }, 7, 5);
    k.box(0, 0.15, 0, 0.13, 0.09, 0.13, { c: "#ff4a2b" });
  }, S, false);
  stage.animate(({ time }) => {
    const talk = Math.sin(time * 0.55) > 0; // pe rând: una întreabă, cealaltă răspunde
    const nod = Math.sin(time * 5) * 2;
    a.pose({ hip: 0.92, lean: 4 + (talk ? nod : 0), armR: [30, 6, 78], armL: [52, talk ? 6 : -14, talk ? 72 : 34], legR: [4, 3, 3], legL: [-3, 3, 3] });
    g.pose({ hip: 0.92, lean: 2 + (talk ? 0 : nod), armR: talk ? [8, 8, 20] : [30 + nod * 4, 16, 60], armL: talk ? [6, 8, 18] : [24 - nod * 3, 20, 70], legR: [3, 3, 2], legL: [-4, 4, 4] });
    const hand = stage.world(p, turn, 0.95, 0, talk ? 0.62 : -0.35);
    mic.position.set(hand.x, talk ? 2.62 : 2.5, hand.z);
    mic.rotation.set(0, turn, talk ? -0.3 : 0.25, "YXZ");
  });
  b.at(p.x, 0, p.z, () => {
    // foile cu întrebări, teancul uriaș de culegeri, rucsacuri
    b.at(0.7, 1.95, 1.9, () => b.box(0, 0, 0, 0.5, 0.06, 0.66, { c: "#ffffff" }), 0.6);
    ["#2f64ae", "#ff8a2b", "#f4efe5", "#5fbf74"].forEach((c, i) => {
      b.at(-1.2, i * 0.62, -5.4, () => {
        b.box(0, 0, 0, 2.5, 0.56, 3.3, { c: "#f4efe5" });
        b.box(0, 0.52, 0, 2.6, 0.1, 3.4, { c });
        b.box(0, 0, 0, 2.6, 0.1, 3.4, { c });
        b.box(-1.27, 0, 0, 0.1, 0.62, 3.4, { c });
      }, i * 0.22);
    });
    const looks: Outfit[] = [
      { top: "#3a3f58", pants: "#4b5a78", hair: "#5a3524", style: "bun" }, { top: "#c9c0b0", pants: "#26262b", hair: "#2b211c" },
      { top: "#ff4a2b", pants: "#26262b", hair: "#7a4b2c", style: "long" }, { top: "#5f7d8f", pants: "#6b5f52", hair: "#1d1714", cap: "#26262b" },
    ];
    looks.forEach((o, i) => stage.person(b, -4.6 - (i % 2) * 1.1, 0, 0.4 + i * 1.75, 0.2 - i * 0.12, o, STAND, 1.95));
    stage.operator(b, 7.6, 0, -3.3, Math.PI - 0.42);
    for (let i = 0; i < 12; i++) {
      const [x, z] = [r.range(-8, 8), r.range(-8.6, 8.6)];
      if (Math.hypot(x, z) < 3.4) continue;
      b.at(x, 0, z, () => {
        b.ball(0, 0.22, 0, 0.2, { c: "#8f97a3" }, 6, 4, 0.8);
        b.ball(0.18, 0.4, 0, 0.1, { c: "#5a6672" }, 5, 4);
      }, r.range(0, TAU));
    }
  }, turn);
  for (const s of [1, -1]) {
    const w = stage.world(p, turn, -2, 0, s * 9.4);
    b.box(w.x, 0, w.z, 0.2, 4.4, 0.2, { c: "#2b2b30" });
    lamps.add(w.x, 4.7, w.z, "#ffb163", 1.4, 1.5);
  }
  stage.shots.push({
    ...pick("interview"),
    focus: new THREE.Vector3(p.x, 2.9, p.z), size: 3.8, near: 8.5, far: 50, lift: 2.4,
    still: { yaw: face - 2, dist: 9, lift: 0.2, fov: 46, drop: -0.9 },
  });
}

// Pe blocuri (CJ's - Efort): băiatul în hanorac albastru, pe acoperiș, cu orașul în spate
export function hoodie(stage: Stage) {
  const { builder: b, lamps, solids, footprints } = stage.city;
  const p = IN_TOWN.hoodie;
  const face = 204;
  const turn = face * DEG;
  const top = 34;
  stage.open(p);
  b.at(p.x, 0, p.z, () => {
    b.box(0, 0, 0, 15, top, 17, { c: "#cfc6b6", top: "#7d7770", kind: WINDOWS, seed: 0.42 });
    for (let y = 3.3; y < top - 1; y += 3.2) {
      b.box(7.9, y, -4.6, 1.6, 1.1, 5.4, { c: y % 2 > 1 ? "#d98a5c" : "#8fb0b8" });
      b.box(7.9, y, 4.6, 1.6, 1.1, 5.4, { c: y % 2 > 1 ? "#8fb0b8" : "#e2c48a" });
    }
    for (const [x, z, w, d] of [[7.3, 0, 0.4, 17], [-7.3, 0, 0.4, 17], [0, 8.3, 15, 0.4], [0, -8.3, 15, 0.4]]) b.box(x, top, z, w, 0.9, d, { c: "#e2dacb" });
    b.box(-4.4, top, -4.6, 4.4, 3.4, 5, { c: "#b9ad9a", top: "#8d877e" });
    b.box(-4.6, top, 4.6, 2.6, 1.3, 3.4, { c: "#8b8f92" });
    for (const [x, z, h] of [[-5.6, -4, 5], [-3.4, -5.6, 3.6]]) {
      b.box(x, top + 3.4, z, 0.12, h, 0.12, { c: "#4a515a" });
      for (let i = 0; i < 3; i++) b.box(x, top + 4.6 + i * 0.9, z, 0.08, 0.08, 1.7 - i * 0.3, { c: "#4a515a" });
    }
    for (const z of [1.4, 3.2]) b.at(-2.2, top + 0.4, z - 6.8, () => b.rotate("z", 0.7, () => b.cyl(0, 0, 0, 0.75, 0.14, { c: "#e8e2d6" }, 12, 1.1)));
    // prietenii, pe gura de ventilație, și boxa
    stage.person(b, -3.5, top + 1.3 - 0.84, 3.9, 0.1, { top: "#26262b", pants: "#4b5a78", hair: "#1d1714", cap: "#f2eee6" }, SIT);
    stage.person(b, -3.5, top + 1.3 - 0.84, 5.5, -0.1, { top: "#c9c0b0", sleeves: "#c9c0b0", pants: "#26262b", hair: "#5a3524", shades: true }, SIT);
    b.box(-1.6, top, -1.9, 0.7, 1.1, 2.2, { c: "#1b1b1f" });
    for (const z of [-2.5, -1.3]) b.rotate("z", -Math.PI / 2, () => b.cyl(-(top + 0.55), -1.24, z, 0.36, 0.06, { c: "#4a4a52" }, 10));
    stage.operator(b, 5.8, top, 6.4, Math.PI + 0.8);
  }, turn);
  solids.box(p.x, p.z, 16.6, 17.4, top + 0.8, turn);
  footprints.push({ x: p.x, z: p.z, w: 16, d: 17, turn });
  lamps.add(p.x, top + 9, p.z, "#ff4a2b", 1.5, 1.6, 2);
  const boy = new Puppet({ top: "#2f63cc", sleeves: "#2f63cc", pants: "#26262b", hair: "#1d1714", skin: "#d3a17e", shoes: "#f2eee6" }, stage.lit, S);
  stage.place(boy.group, p, turn, 1.2, top, 0);
  stage.casts.push(boy.group);
  const calm: Pose = { hip: 0.9, lean: 6, armR: [34, 16, 60], armL: [22, 18, 48], legR: [10, 6, 12], legL: [-8, 6, 10] };
  const loud: Pose = { hip: 0.86, lean: 15, armR: [96, 30, 18], armL: [88, 34, 22], legR: [18, 8, 22], legL: [-12, 7, 14] };
  stage.animate(({ time }) => {
    const beat = Math.abs(Math.sin(time * 3.05));
    const pose = mixPose(calm, loud, smooth(0.3, 0.7, Math.sin(time * 0.8) * 0.5 + 0.5));
    pose.lean += beat * 6;
    pose.hip -= beat * 0.04;
    pose.armR[0] += Math.sin(time * 3) * 14;
    boy.pose(pose);
    boy.group.rotation.y = turn + Math.sin(time * 0.6) * 0.35;
  });
  stage.shots.push({
    ...pick("hoodie"),
    focus: new THREE.Vector3(p.x + 1.2 * Math.cos(turn), top + 2.9, p.z - 1.2 * Math.sin(turn)), size: 4.2, near: 9.5, far: 58, lift: 2.2,
    still: { yaw: face + 8, dist: 10.6, lift: 0.3, fov: 42, drop: -0.4 },
  });
}

// Petrecerea de pe acoperiș (Multiverse): căsuțe de lemn, șiruri de becuri și un portal luminos
export function terrace(stage: Stage) {
  const { builder: b, lamps, solids, footprints } = stage.city;
  const p = IN_TOWN.terrace;
  const turn = 50 * DEG;
  const roof = 13;
  const r = stage.r;
  stage.open(p);
  stage.light(p, 30, "rgba(190,120,255,.4)");
  b.at(p.x, 0, p.z, () => {
    b.box(0, 0, 0, 25, roof, 32, { c: "#8f9399", top: "#8a7560", kind: WINDOWS, seed: 0.61 });
    b.box(0, 0, 0, 25.5, 3.4, 32.5, { c: "#33363c", kind: GLASS, seed: 0.2 });
    for (const [x, z, w, d] of [[12.3, 0, 0.3, 32], [-12.3, 0, 0.3, 32], [0, 15.8, 25, 0.3], [0, -15.8, 25, 0.3]]) b.box(x, roof, z, w, 1.4, d, { c: "#dfe5e8" });
    // căsuțele cu băuturi, cu acoperiș în dungi
    for (const [x, z, spin] of [[8.4, -10.5, 0], [8.4, 10.8, 0], [-8, -11, Math.PI]] as const) {
      b.at(x, roof, z, () => {
        b.box(0, 0, 0, 5, 1.7, 7, { c: "#7a5236", top: "#b58a60" });
        b.box(1.9, 1.7, 0, 0.3, 2.2, 6.4, { c: "#ffb163", kind: LIGHT, power: 0.7 });
        for (const cx of [2.3, -2.3]) for (const cz of [3.3, -3.3]) b.box(cx, 0, cz, 0.24, 4.2, 0.24, { c: "#5a3b27" });
        for (let i = 0; i < 9; i++) b.box(0, 4.1 + (i % 2) * 0.04, -3.6 + i * 0.9, 6, 0.24, 0.9, { c: i % 2 ? "#2b2b30" : "#46484f" });
        stage.person(b, 0.6, 0, 0.6, Math.PI, { top: "#f2eee6", sleeves: "#f2eee6", pants: "#26262b", hair: "#2b211c" }, STAND, 1.9);
      }, spin);
    }
    // zidul în carouri și scena
    for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) b.box(-12, roof + j * 1.15, 4.4 + i * 1.15, 0.3, 1.15, 1.15, { c: (i + j) % 2 ? "#17171a" : "#f4efe5" });
    b.box(-9.6, roof, 0.4, 4.6, 0.8, 8, { c: "#1b1b1f" });
    b.box(-8.4, roof + 0.8, 0.4, 1.4, 2, 4.4, { c: "#121214" });
    b.box(-7.68, roof + 1, 0.4, 0.06, 1.3, 3.8, { c: "#a970ff", kind: LIGHT, power: 1.3 });
    // portalul
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      const c = ((i + 1) / 40) * TAU;
      const at = (k: number, rad: number): V3 => [-11, roof + 4.4 + Math.sin(k) * rad, 0.4 + Math.cos(k) * rad];
      b.bar(at(a, 3.7), at(c, 3.7), 0.2, { c: "#b07cff", kind: LIGHT, power: 2.6 }, 5);
      b.bar(at(a, 3.1), at(c, 3.1), 0.08, { c: "#5fe0ff", kind: LIGHT, power: 2.4 }, 4);
    }
    for (let i = 0; i < 7; i++) {
      const [x, z] = [[4.4, -4], [4.8, 3.4], [0.4, 9.6], [-1, -9.6], [3.6, 13], [9.4, 0.4], [-3.6, 13]][i];
      b.cyl(x, roof, z, 0.1, 2.2, { c: "#2b2b30" }, 5);
      b.cyl(x, roof + 2.2, z, 0.95, 0.12, { c: "#f4efe5" }, 12);
    }
  }, turn);
  stage.person(b, 0, -50, 0, 0, { top: "#17171a", pants: "#26262b" }, STAND, 0.01);
  // șirurile de becuri, dintr-un colț în altul
  for (const [x0, z0, x1, z1] of [[11, -15, -11, 15], [11, 15, -11, -15], [11, 0, -11, 0], [0, -15, 0, 15]]) {
    for (let i = 0; i <= 16; i++) {
      const k = i / 16;
      const w = stage.world(p, turn, x0 + (x1 - x0) * k, 0, z0 + (z1 - z0) * k);
      lamps.add(w.x, roof + 6.8 - Math.sin(k * Math.PI) * 1.5, w.z, "#ffc27a", 0.6, 1.5, 1);
    }
  }
  const looks = ["#f2eee6", "#ff4a2b", "#3a3f58", "#a970ff", "#26262b", "#ffc23d", "#c9c0b0", "#3aa0c9"];
  for (const arms of ["up", "down"] as const) {
    stage.crowd(28, arms, looks, () => ({ p: stage.world(p, turn, r.range(-5.6, 6), roof, r.range(-8, 9)), yaw: turn + Math.PI + r.range(-0.9, 0.9), scale: S * 0.9, energy: arms === "up" ? 1.2 : 0.7 }));
  }
  const dj = new Puppet({ top: "#a970ff", pants: "#26262b", phones: true, shades: true, skin: "#c98f6b" }, stage.lit, 2);
  stage.place(dj.group, p, turn, -9.7, roof + 0.8, 0.4);
  stage.animate(({ time }) => {
    const beat = Math.abs(Math.sin(time * 3.05));
    dj.pose({ hip: 0.9 - beat * 0.04, lean: 12 + beat * 6, armR: [46 + Math.sin(time * 2) * 8, 12, 30], armL: Math.sin(time * 0.5) > 0 ? [150, 20, 16] : [44, 16, 34], legR: [6, 6, 8], legL: [-4, 6, 6] });
  });
  solids.box(p.x, p.z, 26, 33, roof + 1.2, turn);
  footprints.push({ x: p.x, z: p.z, w: 25, d: 32, turn });
  stage.shots.push({
    ...pick("terrace"),
    focus: new THREE.Vector3(p.x, roof + 2.2, p.z), size: 8.6, near: 12, far: 66, lift: 13,
    still: { yaw: 50 + 24, dist: 17, lift: 9, fov: 52, drop: 0.6 },
  });
}

// Cina (Casa Numaa): mese albe, lumânări și flacăra bucătarului, în grădina de pe bulevard
export function dinner(stage: Stage) {
  const { builder: b, lamps, solids, footprints, trees } = stage.city;
  const p = IN_TOWN.dinner;
  const turn = Math.PI / 2; // terasa privește spre bulevard
  const r = stage.r;
  stage.open(p);
  stage.light(p, 17, "rgba(255,170,90,.42)", 0.1);
  stage.paint((q) => {
    q.yard(p, 22, 26, turn, "#5f6b43");
    q.yard({ x: p.x, z: p.z - 2.6 }, 13, 21, turn, "#c9b795");
  });
  b.at(p.x, 0, p.z, () => {
    b.at(-8.2, 0, 0, () => {
      b.gable(20, 6.4, 7.6, 3.4, { c: "#efe4d0", kind: WINDOWS, seed: 0.33 }, { c: "#a85a3f" }, 0.7);
      for (let i = 0; i < 5; i++) {
        b.box(-7.6 + i * 3.8, 0.2, 3.86, 2.5, 3.9, 0.12, { c: "#ffb768", kind: LIGHT, power: 0.42 });
        b.rotate("x", Math.PI / 2, () => b.cyl(-7.6 + i * 3.8, 3.8, -4.1, 1.25, 0.12, { c: "#ffb768", kind: LIGHT, power: 0.42 }, 12));
        b.box(-9.5 + i * 3.8, 0, 4, 0.5, 5, 0.4, { c: "#d9ccb4" });
      }
    }, Math.PI / 2);
    // mesele rotunde
    const tables: Array<[number, number]> = [[-1.4, -7], [2.8, -7.6], [-0.8, -2], [3.4, -2.6], [-1.2, 3], [3, 2.6], [1, 7.6]];
    const outfits: Outfit[] = [
      { top: "#26262b", sleeves: "#26262b", pants: "#26262b", hair: "#2b211c" }, { top: "#8d3a4a", pants: "#8d3a4a", calves: "#e8b794", hair: "#7a4b2c", style: "long" },
      { top: "#f2eee6", sleeves: "#f2eee6", pants: "#3a3f58", hair: "#5a3524" }, { top: "#2f5a51", pants: "#2f5a51", calves: "#e8b794", hair: "#c9995c", style: "bun" },
    ];
    tables.forEach(([x, z], i) => {
      b.cyl(x, 0, z, 0.32, 1.5, { c: "#8a7a66" }, 8);
      b.cyl(x, 0.75, z, 1.42, 0.9, { c: "#f6f1e6", top: "#fffaf0" }, 14, 0.94);
      b.cyl(x, 1.65, z, 0.1, 0.36, { c: "#f6f1e6" }, 6);
      b.cyl(x, 2.0, z, 0.07, 0.22, { c: "#ffc266", kind: LIGHT, power: 6 }, 5, 0);
      for (const s of [1, -1]) {
        b.cyl(x + 0.2, 1.65, z + s * 0.72, 0.36, 0.05, { c: "#dfe5e8" }, 10);
        b.ball(x + 0.2, 1.74, z + s * 0.72, 0.15, { c: ["#c8452c", "#6f9440", "#e0a83a"][i % 3] }, 6, 4, 0.7);
        stage.person(b, x, 0, z + s * 2.35, s > 0 ? Math.PI / 2 : -Math.PI / 2, outfits[(i * 2 + (s > 0 ? 0 : 1)) % 4], SIT, 1.95);
        b.box(x, 0, z + s * 2.7, 1, 0.8, 0.9, { c: "#6d4a31" });
      }
      const w = stage.world(p, turn, x, 0, z);
      lamps.add(w.x, 2.2, w.z, "#ffb45e", 0.8, 0.5, 1);
    });
    // plita bucătarului
    b.box(-3.6, 0, 9.8, 1.6, 1.8, 3.8, { c: "#2b2b30", top: "#b9b4aa" });
    stage.person(b, -5.1, 0, 9.8, 0, { top: "#ffffff", sleeves: "#ffffff", pants: "#26262b", hair: "#2b211c", cap: "#ffffff" }, { hip: 0.9, lean: 12, armR: [58, 8, 30], armL: [50, 8, 40], legR: [4, 4, 4], legL: [-3, 4, 4] });
    for (const z of [-10.6, 10.6]) {
      b.cyl(6.4, 0, z, 0.8, 1.1, { c: "#b5744f" }, 10, 1.15);
      b.ball(6.4, 2.5, z, 1.25, { c: "#6b7d48" }, 8, 6);
    }
  }, turn);
  const flame = stage.prop((k) => {
    k.cyl(0, 0, 0, 0.55, 1.5, { c: "#ff8a2b", kind: LIGHT, power: 2.8 }, 7, 0);
    k.cyl(0, 0, 0, 0.32, 1, { c: "#ffe08a", kind: LIGHT, power: 3 }, 6, 0);
  }, 1, false);
  flame.position.copy(stage.world(p, turn, -3.5, 1.85, 9.2));
  const waiter = new Puppet({ top: "#ffffff", sleeves: "#ffffff", pants: "#17171a", hair: "#2b211c" }, stage.lit, S);
  stage.add(waiter.group);
  const tray = stage.prop((k) => {
    k.cyl(0, 0, 0, 0.42, 0.04, { c: "#c9ced2" }, 12);
    for (const [x, z] of [[0.14, 0.1], [-0.15, 0.08], [0, -0.17]]) k.cyl(x, 0.04, z, 0.05, 0.22, { c: "#f3d27a" }, 6, 1.4);
  }, S, false);
  stage.animate(({ time }) => {
    flame.scale.set(1, 0.7 + Math.abs(Math.sin(time * 7)) * 0.5 + Math.abs(Math.sin(time * 1.3)) * 0.7, 1);
    // chelnerul merge printre mese, dus-întors
    const k = Math.abs(((time * 0.09) % 2) - 1);
    const back = (time * 0.09) % 2 < 1;
    const w = stage.world(p, turn, 1.1, 0, -9 + k * 18);
    waiter.group.position.copy(w);
    const yaw = turn + (back ? Math.PI / 2 : -Math.PI / 2);
    waiter.group.rotation.y = yaw;
    const step = Math.sin(time * 7);
    waiter.pose({ hip: 0.92, lean: 2, armR: [82, 14, 86], armL: [-step * 22, 6, 14], legR: [step * 24, 2, Math.max(0, -step) * 30 + 4], legL: [-step * 24, 2, Math.max(0, step) * 30 + 4] });
    tray.position.set(w.x + Math.cos(yaw) * 0.9 + Math.sin(yaw) * 0.6, 3.3, w.z - Math.sin(yaw) * 0.9 + Math.cos(yaw) * 0.6);
  });
  for (const z of [-9, -3, 3, 9]) for (let i = 0; i <= 8; i++) {
    const w = stage.world(p, turn, -4 + i * 1.35, 0, z);
    lamps.add(w.x, 5.6 - Math.sin((i / 8) * Math.PI) * 0.9, w.z, "#ffc27a", 0.5, 0.5, 1);
  }
  for (const [x, z] of [[9, -13.6], [-2, -14], [-2, 14], [9, 13.6]]) {
    const w = stage.world(p, turn, x, 0, z);
    trees.push({ x: w.x, y: 0, z: w.z, size: r.range(0.8, 1), kind: "leaf", tint: r.next() });
  }
  const v = stage.world(p, turn, -8.2, 0, 0);
  solids.box(v.x, v.z, 8.4, 20.6, 9.6, turn);
  footprints.push({ x: v.x, z: v.z, w: 7.6, d: 20, turn });
  stage.shots.push({
    ...pick("dinner"),
    focus: stage.world(p, turn, 0.4, 2.3, 0), size: 5.8, near: 8.5, far: 50, lift: 3.2,
    still: { yaw: 90 - 16, dist: 10.5, lift: 2.2, fov: 52, drop: 0 },
  });
}

// Seara deschiderii (Big Belly): burgerul uriaș de pe acoperiș și lumea din fața ușii
export function opening(stage: Stage) {
  const { builder: b, lamps, solids, footprints } = stage.city;
  const p = IN_TOWN.opening;
  const face = 52;
  const turn = face * DEG;
  const r = stage.r;
  stage.open(p);
  stage.light(p, 21, "rgba(255,120,70,.36)", 0.1);
  stage.paint((q) => q.yard(stage.world(p, turn, 5, 0, 0), 13, 24, turn, "#a89d8a"));
  b.at(p.x, 0, p.z, () => {
    b.box(-6, 0, 0, 11, 6.6, 18, { c: "#232226", top: "#4b4742" });
    b.box(-0.46, 0.4, -4.6, 0.12, 4.4, 7.4, { c: "#ffa552", kind: LIGHT, power: 0.46 });
    b.box(-0.46, 0.4, 5.4, 0.12, 4.4, 5.8, { c: "#ffa552", kind: LIGHT, power: 0.46 });
    b.box(-0.44, 0.1, 1.1, 0.16, 4.2, 2.2, { c: "#ffc680", kind: LIGHT, power: 0.6 });
    for (const z of [-8.4, -5.8, -3.3, -0.8, 2.6, 5.4, 8.4]) b.box(-0.34, 0.2, z, 0.16, 4.9, 0.2, { c: "#121214" });
    b.box(-0.3, 5, 0, 0.6, 0.5, 18, { c: "#ff3a22", kind: LIGHT, power: 1.1 });
    // firma rotundă
    b.rotate("z", -Math.PI / 2, () => {
      b.cyl(-7.4, -0.4, -6, 1.95, 0.4, { c: "#e02a1c", kind: LIGHT, power: 0.8 }, 28);
      b.cyl(-7.4, 0, -6, 1.66, 0.05, { c: "#2a1210" }, 28);
    });
    sign(b, "OPEN", [0.1, 7.06, -6], 0.13, { c: "#fff2e0", kind: LIGHT, power: 1.5 }, 0.08);
    // burgerul de pe acoperiș
    b.at(-6, 6.6, 1, () => {
      b.cyl(0, 0, 0, 3.4, 1.1, { c: "#d9973f" }, 20, 0.97);
      b.cyl(0, 1.1, 0, 3.7, 0.3, { c: "#6fae3a" }, 18, 0.95, 0.2);
      b.cyl(0, 1.4, 0, 3.45, 0.75, { c: "#5b3120" }, 20);
      b.box(0, 2.15, 0, 5.3, 0.16, 5.3, { c: "#ffc22e" });
      b.cyl(0, 2.3, 0, 3.3, 0.35, { c: "#d8402c" }, 18);
      b.cyl(0, 2.65, 0, 3.5, 0.9, { c: "#e2a04a" }, 20, 0.94);
      b.cyl(0, 3.55, 0, 3.29, 0.8, { c: "#e6a852" }, 20, 0.78);
      b.cyl(0, 4.35, 0, 2.57, 0.5, { c: "#eab05c" }, 20, 0.5);
      for (let i = 0; i < 26; i++) {
        const a = r.range(0, TAU);
        const d = r.range(0.2, 2.7);
        b.box(Math.cos(a) * d, 4.9 - (d / 3.2) ** 2 * 1.5, Math.sin(a) * d, 0.24, 0.14, 0.14, { c: "#fff0cc" });
      }
    });
    // arcada de baloane de la intrare
    for (let i = 0; i < 34; i++) {
      const a = (i / 33) * Math.PI;
      b.ball(0.7 + r.range(-0.25, 0.25), Math.sin(a) * 4.9 + 0.5, 1.1 + Math.cos(a) * 2.9, r.range(0.42, 0.66), { c: ["#e02a1c", "#f4efe5", "#26262b", "#ff8a3d"][i % 4] }, 8, 6);
    }
    const looks: Outfit[] = [
      { top: "#f2eee6", pants: "#26262b", hair: "#1f1713", style: "long" }, { top: "#b9785a", sleeves: "#b9785a", pants: "#3a3f58", hair: "#2b211c" },
      { top: "#26262b", pants: "#26262b", hair: "#c9995c", style: "bun" }, { top: "#5f7d8f", pants: "#6b5f52", hair: "#5a3524" },
    ];
    // mese înalte și burgeri în mână
    [[5, -5.6], [6.4, 0.4], [4.8, 6.6]].forEach(([x, z], i) => {
      b.cyl(x, 0, z, 0.12, 2.2, { c: "#2b2b30" }, 6);
      b.cyl(x, 2.2, z, 0.9, 0.12, { c: "#6d4a31" }, 12);
      b.ball(x, 2.5, z, 0.28, { c: "#d9973f" }, 7, 5, 0.8);
      for (const s of [1, -1]) stage.person(b, x, 0, z + s * 1.8, s > 0 ? Math.PI / 2 : -Math.PI / 2, looks[(i + (s > 0 ? 0 : 2)) % 4], { hip: 0.92, lean: 6, armR: [62, 6, 74], armL: [40, 8, 60], legR: [4, 4, 4], legL: [-3, 4, 4] }, 1.95);
    });
    stage.operator(b, 10.6, 0, 3.6, Math.PI + 0.25);
  }, turn);
  stage.crowd(26, "down", ["#f2eee6", "#26262b", "#ff4a2b", "#c9c0b0", "#3a3f58", "#8d3a4a"], () => ({ p: stage.world(p, turn, r.range(1.8, 9.6), 0, r.range(-9.6, 9.6)), yaw: turn + r.range(0, TAU), scale: S * 0.9, energy: 0.35 }));
  stage.crowd(8, "up", ["#ff4a2b", "#ffc23d", "#f2eee6"], () => ({ p: stage.world(p, turn, r.range(2, 5), 0, r.range(-3, 4)), yaw: turn + Math.PI + r.range(-0.6, 0.6), scale: S * 0.9, energy: 0.8 }));
  for (const z of [-6, 1, 6]) {
    const w = stage.world(p, turn, 2.4, 0, z);
    lamps.add(w.x, 3, w.z, "#ff9a5e", 2, 0.5);
  }
  const v = stage.world(p, turn, -6, 0, 0);
  solids.box(v.x, v.z, 11.4, 18.4, 8.4, turn);
  solids.cylinder(stage.world(p, turn, -6, 0, 1).x, stage.world(p, turn, -6, 0, 1).z, 3.6, 11.6);
  footprints.push({ x: v.x, z: v.z, w: 11, d: 18, turn });
  stage.shots.push({
    ...pick("opening"),
    focus: stage.world(p, turn, 0.6, 4, 0.4), size: 6.6, near: 10, far: 58, lift: 3.6,
    still: { yaw: face - 14, dist: 14.5, lift: 0.8, fov: 50, drop: -1.2 },
  });
}

// Zece ani On The Block: globul de crom peste petrecerea dintre blocuri
export function block(stage: Stage) {
  const { builder: b, lamps, solids, footprints } = stage.city;
  const p = SPOTS.block;
  const face = 218;
  const turn = face * DEG;
  const r = stage.r;
  stage.open(p);
  stage.light(p, 38, "rgba(60,90,255,.62)", 0.15);
  stage.paint((q) => q.yard(p, 58, 52, turn, "#4a484c", () => {
    for (let i = 0; i < 30; i++) q.soft(q.r.range(-28, 28), q.r.range(-25, 25), q.r.range(1.5, 6), "rgba(22,20,26,.4)", 0.1);
  }));
  const chrome: Look = { c: "#ffffff", kind: CHROME };
  b.at(p.x, 0, p.z, () => {
    // două blocuri cu balcoane colorate, ca niște culise
    for (const s of [1, -1]) {
      b.at(-6, 0, s * 20, () => {
        b.box(0, 0, 0, 32, 23, 9, { c: s > 0 ? "#c8bda9" : "#b9c0c0", top: "#7d7770", kind: WINDOWS, seed: 0.2 + s * 0.1 });
        for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) b.box(-12.6 + i * 5, 3.3 + j * 3.2, -s * 5, 3.4, 1.1, 1.3, { c: ["#d98a5c", "#8fb0b8", "#e2c48a", "#a8b58f", "#c97a6a"][(i * 2 + j * 3) % 5] });
      });
    }
    // scena, poarta de lumini, cifra 10 din crom
    b.box(-17, 0, 0, 9, 1.6, 20, { c: "#17161a", top: "#26232a" });
    b.box(-12.4, 0.8, 0, 0.1, 0.26, 20, { c: "#3f6bff", kind: LIGHT, power: 2.6 });
    b.box(-15, 1.6, 0, 1.6, 2.2, 7, { c: "#121214" });
    b.box(-14.16, 1.9, 0, 0.06, 1.4, 6.4, { c: "#dfe6ff", kind: LIGHT, power: 0.8 });
    for (const z of [9.4, -9.4]) for (let k = 0; k < 4; k++) b.box(-15.4, 1.6 + k * 1.9, z, 2, 1.8, 2.6, { c: "#121214" });
    for (const z of [11.6, -11.6]) b.box(-14, 0, z, 0.8, 14, 0.8, { c: "#2b2b30" });
    b.box(-14, 13.4, 0, 0.9, 0.9, 24, { c: "#2b2b30" });
    b.at(-19.6, 1.6, 0, () => {
      b.box(0, 0.6, 4.6, 1.4, 9, 2.2, chrome);
      b.box(0, 7.6, 5.9, 1.4, 1.8, 1.4, chrome);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU;
        const c = ((i + 1) / 26) * TAU;
        b.bar([0, 5.1 + Math.sin(a) * 3.7, -2.6 + Math.cos(a) * 2.9], [0, 5.1 + Math.sin(c) * 3.7, -2.6 + Math.cos(c) * 2.9], 0.95, chrome, 9);
      }
    });
    // macaraua care ține globul
    b.box(-21, 0, -11, 1.4, 22, 1.4, { c: "#e0a83a" });
    b.bar([-21, 21, -11], [0, 21, 0], 0.4, { c: "#e0a83a" }, 5);
    b.box(0, 17, 0, 0.12, 4, 0.12, { c: "#2b2b30" });
    stage.operator(b, 7, 0, -10.4, Math.PI - 0.5);
  }, turn);
  const globe = stage.prop((k) => {
    k.add(new THREE.SphereGeometry(3.5, 30, 20), { c: "#cfd6e6", kind: CHROME });
    for (let i = 0; i < 6; i++) k.rotate("y", (i / 6) * Math.PI, () => k.add(new THREE.TorusGeometry(3.6, 0.09, 6, 56), chrome));
    for (const y of [-2, 0, 2]) k.at(0, y, 0, () => k.rotate("x", Math.PI / 2, () => k.add(new THREE.TorusGeometry(Math.sqrt(3.6 ** 2 - y * y), 0.09, 6, 56), chrome)));
    k.rotate("z", 0.4, () => k.rotate("x", Math.PI / 2, () => k.add(new THREE.TorusGeometry(4.9, 0.13, 8, 64), chrome)));
  });
  globe.position.set(p.x, 13, p.z);
  const looks = ["#26262b", "#f2eee6", "#3a3f58", "#2f63cc", "#c9c0b0", "#ff4a2b", "#26262b"];
  for (const arms of ["up", "down"] as const) {
    stage.crowd(50, arms, looks, () => ({ p: stage.world(p, turn, -9 + Math.pow(r.next(), 0.8) * 20, 0, r.range(-12, 12)), yaw: turn + Math.PI + r.range(-0.5, 0.5), scale: 1.95, energy: arms === "up" ? 1.5 : 1 }));
  }
  const dj = new Puppet({ top: "#17171a", pants: "#26262b", phones: true, shades: true, skin: "#d3a17e" }, stage.lit, 2.05);
  stage.place(dj.group, p, turn, -16.6, 1.6, 0);
  const ray = stage.beams.take(8);
  stage.animate(({ time }) => {
    const beat = Math.abs(Math.sin(time * 3.05));
    globe.rotation.y = time * 0.5;
    globe.position.y = 13 + Math.sin(time * 0.7) * 0.3;
    dj.pose({ hip: 0.9 - beat * 0.04, lean: 12 + beat * 7, armR: Math.sin(time * 0.5) > 0.3 ? [158, 16, 12 + beat * 12] : [46, 12, 30], armL: [44, 16, 34], legR: [6, 6, 8], legL: [-4, 6, 6] });
    const k = 0.2 + 0.8 * stage.u.uNight.value;
    const hit = Math.pow(1 - ((time * 1.94) % 1), 2);
    for (let i = 0; i < 8; i++) {
      const z = -10.5 + i * 3;
      stage.beams.set(ray + i, stage.world(p, turn, -13.4, 13.2, z), turn + Math.sin(time * 0.8 + i * 0.9) * 0.5, (i % 2 ? -0.42 : 0.55) + Math.sin(time * 0.6 + i) * 0.24, i % 2 ? 30 : 46, 2.6, i % 3 ? "#4f78ff" : "#ffffff", k * (0.35 + hit * 0.6));
    }
  });
  for (const [x, z] of [[-8, -9], [-8, 9], [2, -10], [2, 10], [10, 0]]) {
    const w = stage.world(p, turn, x, 0, z);
    lamps.add(w.x, 4.6, w.z, "#4f78ff", 5, 0.5, 1);
  }
  stage.fog(p, turn, { x: [-14, 10], y: [0.8, 4], z: [-11, 11] }, 24, "#3f5cff");
  for (const s of [1, -1]) {
    const w = stage.world(p, turn, -6, 0, s * 20);
    solids.box(w.x, w.z, 32.6, 10.4, 23.8, turn);
    footprints.push({ x: w.x, z: w.z, w: 32, d: 9, turn });
  }
  const st = stage.world(p, turn, -18, 0, 0);
  solids.box(st.x, st.z, 11, 24, 12, turn);
  stage.shots.push({
    ...pick("block"),
    focus: stage.world(p, turn, -2, 7.4, 0), size: 8.4, near: 14, far: 70, lift: 5,
    still: { yaw: face + 6, dist: 22, lift: 1.4, fov: 52, drop: -0.6 },
  });
}

// Dansul cu foc (petrecerea Utopic)
export function fire(stage: Stage) {
  const { builder: b, lamps, trees } = stage.city;
  const p = SPOTS.fire;
  const face = 192;
  const turn = face * DEG;
  const r = stage.r;
  stage.open(p);
  stage.light(p, 27, "rgba(255,120,40,.85)", 0.12);
  stage.paint((q) => {
    q.disc(p.x, p.z, 17.5, "#6f6a44");
    q.disc(p.x, p.z, 11.5, "#a08760");
    q.soft(p.x, p.z, 6, "rgba(40,30,24,.6)", 0.2);
  });
  b.at(p.x, 0, p.z, () => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const [x, z] = [Math.cos(a) * 12.4, Math.sin(a) * 12.4];
      if (Math.cos(a) > 0.86) continue; // intrarea
      b.cyl(x, 0, z, 0.12, 3, { c: "#5a3b27" }, 5);
      b.cyl(x, 2.9, z, 0.34, 0.4, { c: "#2b2b30" }, 7, 1.2);
      b.cyl(x, 3.25, z, 0.32, 1.1, { c: "#ff8a2b", kind: LIGHT, power: 3 }, 6, 0);
      const w = stage.world(p, turn, x, 0, z);
      lamps.add(w.x, 3.8, w.z, "#ff9a3e", 2.6, 1.8, 1);
    }
    // corturile întinse
    for (const [x, z, c, k] of [[-17, 6, "#f0e6d2", 1], [-18, -8, "#d9784a", 1.15], [-12, 16, "#5f7d8f", 0.85]] as const) {
      b.cyl(x, 2.2 * k, z, 6.6 * k, 5 * k, { c }, 7, 0.04, k);
      b.cyl(x, 0, z, 0.16, 8 * k, { c: "#8a6b49" }, 5);
      for (let i = 0; i < 7; i++) {
        const a = k - (i / 7) * TAU;
        b.bar([x + Math.cos(a) * 6.5 * k, 2.2 * k, z + Math.sin(a) * 6.5 * k], [x + Math.cos(a) * 8.4 * k, 0, z + Math.sin(a) * 8.4 * k], 0.05, { c: "#e8e0d0" }, 3);
      }
    }
    // focul din mijloc
    for (let i = 0; i < 7; i++) b.bar([-6 + Math.cos(i) * 1.3, 0.1, Math.sin(i) * 1.3], [-6, 1.7, 0], 0.2, { c: "#4a3022" }, 5);
    stage.operator(b, 9.6, 0, 4.6, Math.PI + 0.4);
  }, turn);
  const bonfire = stage.prop((k) => {
    k.cyl(0, 0, 0, 1.1, 3.6, { c: "#ff6a1f", kind: LIGHT, power: 2.4 }, 8, 0);
    k.cyl(0.2, 0, 0.1, 0.7, 2.6, { c: "#ffc04a", kind: LIGHT, power: 3.2 }, 7, 0);
  }, 1, false);
  bonfire.position.copy(stage.world(p, turn, -6, 0.3, 0));
  const dancers = [
    new Puppet({ top: "#17171a", sleeves: "#d3a17e", pants: "#26262b", hair: "#1d1714", style: "bun" }, stage.lit, S),
    new Puppet({ top: "#8d3a2a", pants: "#3a2a24", hair: "#5a3524", style: "long" }, stage.lit, S),
  ];
  const TRAIL = 14;
  const flames = new THREE.InstancedMesh((() => {
    const k = new Builder();
    k.ball(0, 0, 0, 0.42, { c: "#ff9a2e", kind: LIGHT, power: 2 }, 7, 5);
    return k.build();
  })(), stage.lit, dancers.length * 2 * TRAIL);
  flames.frustumCulled = false;
  stage.add(flames);
  dancers.forEach((d) => stage.add(d.group, true));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  stage.animate(({ time }) => {
    bonfire.scale.set(1 + Math.sin(time * 9) * 0.08, 0.85 + Math.abs(Math.sin(time * 6.3)) * 0.35, 1 + Math.cos(time * 7) * 0.08);
    dancers.forEach((d, i) => {
      const side = i ? 1 : -1;
      const z = side * 3.1;
      const yaw = turn + side * -0.25 + Math.sin(time * 0.7 + i) * 0.4;
      d.group.position.copy(stage.world(p, turn, 0.6, 0, z));
      d.group.rotation.y = yaw;
      const w = time * 5.2 + i * 1.4;
      const sway = Math.sin(time * 2.6 + i);
      d.pose({ hip: 0.9 + Math.abs(sway) * 0.03, lean: 4 + sway * 5, roll: sway * 6, armR: [90 + Math.sin(w) * 40, 34, 14], armL: [90 + Math.cos(w) * 40, 34, 14], legR: [8 + sway * 8, 8, 12], legL: [-6 - sway * 8, 8, 12] });
      // două flăcări pe lanț, cu dâra lor
      for (let h = 0; h < 2; h++) {
        for (let k = 0; k < TRAIL; k++) {
          const a = w * (h ? -1 : 1) - k * 0.13 * (h ? -1 : 1);
          const rad = 2.5;
          v.set(0.6 + Math.sin(a * 0.5) * 0.7, 3.2 + Math.sin(a) * rad, (h ? -1.7 : 1.7) + Math.cos(a) * rad);
          const o = new THREE.Vector3(v.x * Math.cos(yaw) + v.z * Math.sin(yaw), v.y, -v.x * Math.sin(yaw) + v.z * Math.cos(yaw)).add(d.group.position);
          const s = (1 - k / TRAIL) ** 1.4 * (k ? 0.78 : 1.25);
          flames.setMatrixAt((i * 2 + h) * TRAIL + k, m.compose(o, q, new THREE.Vector3(s, s, s)));
        }
      }
    });
    flames.instanceMatrix.needsUpdate = true;
  });
  stage.crowd(46, "down", ["#c9c0b0", "#8d3a4a", "#3a3f58", "#ffc23d", "#5f7d8f", "#d9784a", "#26262b"], (i) => {
    const a = 0.62 + (i / 46) * (TAU - 1.24);
    const d = r.range(8.8, 11.4);
    return { p: stage.world(p, turn, Math.cos(a) * d, 0, Math.sin(a) * d), yaw: turn - a + Math.PI, scale: S * 0.9, energy: 0.6 };
  });
  for (let i = 0; i < 40; i++) {
    const o = stage.world(p, turn, -6 + r.range(-1, 1), r.range(1, 3), r.range(-1, 1));
    stage.puffs.add([o.x, o.y, o.z], [r.range(-0.8, 0.8), r.range(2, 4.6), r.range(-0.8, 0.8)], { phase: r.next(), life: r.range(1.6, 3.6), from: 0.3, to: 0.1, color: "#ffb04a", alpha: 1, glow: true });
  }
  for (const [x, z] of [[-24, -16], [-26, 0], [-24, 17], [4, 21], [2, -21], [12, -19]]) {
    const w = stage.world(p, turn, x, 0, z);
    trees.push({ x: w.x, y: 0, z: w.z, size: r.range(1, 1.5), kind: "fir", tint: r.next() });
  }
  stage.shots.push({
    ...pick("fire"),
    focus: stage.world(p, turn, 0.6, 3.2, 0), size: 5.6, near: 10, far: 56, lift: 3.4,
    still: { yaw: face - 8, dist: 13, lift: 1.2, fov: 48, drop: 0.2 },
  });
}

// Camera roșie (Geo$anu - Prrizzaa): decorul de filmare, lumina rotundă și felia de neon
export function redroom(stage: Stage) {
  const { builder: b, lamps, solids } = stage.city;
  const p = SPOTS.redroom;
  const face = 167;
  const turn = face * DEG;
  stage.open(p);
  stage.light(p, 23, "rgba(255,24,20,.85)", 0.15);
  stage.paint((q) => q.yard(p, 38, 34, turn, "#4c4a4d"));
  const dark: Look = { c: "#1f1a1f" };
  b.at(p.x, 0, p.z, () => {
    b.box(-3, 0, 0, 16, 0.4, 18, { c: "#2a2026", top: "#3a1c20" });
    b.box(-10.8, 0.4, 0, 0.5, 9, 18, dark);
    for (const s of [1, -1]) b.box(-4, 0.4, s * 8.8, 13.6, 9, 0.5, dark);
    // folia lucioasă de pe pereți, în falduri, luminată roșu
    for (let i = 0; i < 24; i++) b.box(-10.5 + (i % 2) * 0.18, 0.6, -8.4 + i * 0.73, 0.1, 8.4, 0.66, { c: i % 3 ? "#8a0f12" : "#c01a18", kind: LIGHT, power: 0.34 + (i % 5) * 0.07 });
    for (const s of [1, -1]) for (let i = 0; i < 16; i++) b.box(-10 + i * 0.8, 0.6, s * (8.5 - (i % 2) * 0.14), 0.72, 8.4, 0.1, { c: i % 3 ? "#7a0d12" : "#b01816", kind: LIGHT, power: 0.28 + (i % 4) * 0.07 });
    // lampa rotundă
    b.box(-8.6, 0.4, 5.6, 0.2, 6.2, 0.2, { c: "#2b2b30" });
    b.rotate("z", -Math.PI / 2, () => {
      b.cyl(-7, -8.6, 5.6, 1.75, 0.3, { c: "#f4efe5" }, 26);
      b.cyl(-7, -8.3, 5.6, 1.6, 0.08, { c: "#fff0da", kind: LIGHT, power: 1.25 }, 26);
    });
    // tabla cu desene
    b.box(-9.4, 1.8, -4.4, 0.2, 4.2, 6, { c: "#f0d9ec", kind: LIGHT, power: 0.5 });
    for (const [y, z, w, h] of [[5, -5.8, 1.6, 0.14], [4.3, -5.4, 2.4, 0.12], [3.5, -3, 0.12, 1.3], [3, -3.8, 1.5, 0.12], [2.6, -5.8, 1.2, 0.5]]) b.box(-9.26, y, z, 0.06, h, w, { c: "#c2317a" });
    // felia de pizza din neon, deasupra decorului
    const neon = (a: V3, c: V3, col: string) => b.bar(a, c, 0.16, { c: col, kind: LIGHT, power: 2.8 }, 6);
    neon([-1, 15.6, -3.4], [-1, 15.6, 3.4], "#ffb02e");
    neon([-1, 15.6, -3.4], [-1, 9.6, 0], "#ff3a22");
    neon([-1, 15.6, 3.4], [-1, 9.6, 0], "#ff3a22");
    for (const [y, z, rad] of [[14.2, -1.2, 0.55], [13.9, 1.4, 0.5], [12.2, 0.1, 0.5]]) for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      const c = ((i + 1) / 10) * TAU;
      neon([-1, y + Math.sin(a) * rad, z + Math.cos(a) * rad], [-1, y + Math.sin(c) * rad, z + Math.cos(c) * rad], "#ff5a8a");
    }
    for (const z of [3.2, -3.2]) b.box(-1.2, 9.2, z, 0.12, 6.4, 0.12, { c: "#2b2b30" });
    b.box(-4, 9.3, 0, 13.6, 0.3, 0.4, { c: "#2b2b30" });
    // echipa: aparatul pe trepied, lumina cu umbrelă
    stage.operator(b, 7.4, 0, -2.6, Math.PI - 0.3);
    b.box(8, 0, 5.4, 0.14, 5, 0.14, { c: "#2b2b30" });
    b.at(8, 5, 5.4, () => b.rotate("z", 0.5, () => b.box(0, 0, 0, 0.7, 2, 2.4, { c: "#17171a" }) ), 0.4);
    b.box(6.6, 0, 7.6, 1.6, 1.2, 1.1, { c: "#17171a" });
    stage.person(b, 9.4, 0, 1.6, Math.PI, { top: "#26262b", pants: "#26262b", hair: "#7a4b2c", phones: true }, { hip: 0.92, lean: 4, armR: [30, 10, 86], armL: [28, 10, 86], legR: [3, 3, 2], legL: [-3, 3, 2] });
  }, turn);
  const boy = new Puppet({ top: "#7f9ccf", sleeves: "#7f9ccf", pants: "#2b2f38", hair: "#3a2a20", shades: true, skin: "#e0ae8a" }, stage.lit, S * 1.05);
  stage.place(boy.group, p, turn, -4, 0.4, 0.3);
  stage.casts.push(boy.group);
  const a: Pose = { hip: 0.88, lean: 10, armR: [60, 26, 70], armL: [30, 20, 80], legR: [12, 8, 18], legL: [-10, 8, 14] };
  const c: Pose = { hip: 0.84, lean: 18, armR: [108, 34, 30], armL: [70, 38, 50], legR: [20, 10, 28], legL: [-14, 8, 18] };
  stage.animate(({ time }) => {
    const beat = Math.abs(Math.sin(time * 3.05));
    const pose = mixPose(a, c, Math.sin(time * 1.6) * 0.5 + 0.5);
    pose.hip -= beat * 0.05;
    pose.roll = Math.sin(time * 1.5) * 7;
    boy.pose(pose);
    boy.group.rotation.y = turn + Math.sin(time * 0.9) * 0.3;
  });
  stage.fog(p, turn, { x: [-9, 3], y: [1, 4], z: [-7, 7] }, 18, "#ff1c14", 0.06);
  const w = stage.world(p, turn, -5, 5, 0);
  lamps.add(w.x, w.y, w.z, "#ff2a16", 6, 0.6, 1);
  for (const [x, z, bw, bd] of [[-10.8, 0, 1, 18], [-4, 8.8, 13.6, 1], [-4, -8.8, 13.6, 1]]) {
    const s = stage.world(p, turn, x, 0, z);
    solids.box(s.x, s.z, bw, bd, 9.6, turn);
  }
  stage.shots.push({
    ...pick("redroom"),
    focus: stage.world(p, turn, -3.6, 3, 0), size: 5, near: 9, far: 54, lift: 1.9,
    still: { yaw: face + 6, dist: 11, lift: 0.4, fov: 52, drop: -1.4 },
  });
}

// Scaunul de sub lampă (Rone Damasc - Adevăr): hala părăsită, ochii legați, un singur bec
export function chair(stage: Stage) {
  const { builder: b, lamps, solids } = stage.city;
  const p = SPOTS.chair;
  const face = 142;
  const turn = face * DEG;
  const r = stage.r;
  stage.open(p);
  stage.light(p, 9, "rgba(255,226,180,1)", 0.35);
  stage.paint((q) => q.yard(p, 38, 34, turn, "#55524e", () => {
    for (let i = 0; i < 34; i++) q.soft(q.r.range(-18, 18), q.r.range(-16, 16), q.r.range(1, 5), "rgba(30,28,27,.45)", 0.1);
  }));
  const wall: Look = { c: "#8d877d" };
  b.at(p.x, 0, p.z, () => {
    b.box(0, 0, 0, 30, 0.3, 26, { c: "#6a655e", top: "#77716a" });
    // pereți ciobiți și stâlpi
    for (let i = 0; i < 13; i++) {
      b.box(-14.6, 0, -12 + i * 2, 0.9, r.range(6, 11), 2.02, wall);
      if (i < 12) for (const s of [1, -1]) if (r.chance(s > 0 ? 0.86 : 0.7)) b.box(-13.4 + i * 2.1, 0, s * 12.8, 2.12, r.range(3, 10), 0.9, wall);
    }
    for (const x of [-9, -1, 7]) for (const z of [-7.6, 7.6]) {
      b.box(x, 0, z, 1.2, 11, 1.2, { c: "#a39c90" });
      b.box(x, 10.6, z, 1.9, 0.8, 1.9, { c: "#8d877d" });
    }
    for (const x of [-9, -1, 7]) b.box(x, 11.3, 0, 1, 1.1, 17, { c: "#8d877d" });
    b.box(-1, 11.3, 0, 17, 0.9, 1, { c: "#8d877d" });
    // lampa
    b.box(0, 8.4, 0, 0.07, 3, 0.07, { c: "#17171a" });
    b.cyl(0, 7.4, 0, 1.15, 0.95, { c: "#2b2b30" }, 14, 0.18);
    b.cyl(0, 7.3, 0, 0.8, 0.12, { c: "#fff0d2", kind: LIGHT, power: 5 }, 12);
    // scaunul și omul
    b.box(-0.1, 0.94, 0, 1, 0.12, 1, { c: "#5a3b27" });
    b.box(-0.6, 0.94, 0, 0.1, 1.7, 1, { c: "#5a3b27" });
    for (const x of [-0.5, 0.35]) for (const z of [0.42, -0.42]) b.box(x, 0, z, 0.1, 0.94, 0.1, { c: "#5a3b27" });
    b.at(0, 0, 0, () => {
      bake(b, { top: "#e8e2d6", sleeves: "#e8e2d6", pants: "#26262b", hair: "#1d1714", skin: "#d3a17e" }, { hip: 0.52, lean: 4, armR: [-28, -8, 24], armL: [-28, -8, 24], legR: [80, 8, 84], legL: [80, 8, 84] });
      b.box(0.02, 1.27, 0, 0.27, 0.075, 0.3, { c: "#ffffff" }); // banderola
    }, 0, S);
    // butoaie, moloz, un televizor vechi
    for (const [x, z] of [[-10, 9.6], [-11.4, 8.2], [9, -10]]) b.cyl(x, 0.3, z, 0.95, 2.6, { c: r.pick(["#7a4a32", "#4f6a70"]) }, 12);
    for (let i = 0; i < 26; i++) b.ball(r.range(-13, 13), 0.3, r.range(-11.6, 11.6) * (r.chance(0.5) ? 1 : 0.9), r.range(0.2, 0.7), wall, 5, 4, 0.7);
    b.box(-6.4, 0.3, -5.6, 1.6, 1.2, 2.2, { c: "#4a3a2e" });
    b.box(-6.4, 1.5, -5.6, 1.4, 1.5, 1.9, { c: "#2b2b30" });
    b.box(-5.66, 1.7, -5.6, 0.06, 1.1, 1.4, { c: "#9fd0ff", kind: LIGHT, power: 1.2 });
    for (const [x, z, t] of [[-5.6, 3.6, -0.6], [-7, 5.4, -0.7]]) stage.person(b, x, 0.3, z, t, { top: "#17171a", sleeves: "#17171a", pants: "#1b1b1f", hair: "#17171a" }, { hip: 0.92, lean: 2, armR: [18, -6, 96], armL: [18, -6, 96], legR: [3, 5, 2], legL: [-3, 5, 2] });
    stage.operator(b, 7.4, 0.3, 7.2, Math.PI + 0.75);
  }, turn);
  const ray = stage.beams.take(1);
  stage.animate(({ time }) => {
    const sway = Math.sin(time * 0.9) * 0.05;
    stage.beams.set(ray, new THREE.Vector3(p.x, 7.9, p.z), time * 0.4, -Math.PI / 2 + sway, 9, 4.6, "#ffe2b4", 0.55 + 0.5 * stage.u.uNight.value + (Math.sin(time * 31) > 0.97 ? -0.4 : 0));
  });
  lamps.add(p.x, 7.2, p.z, "#ffe2b4", 3.2, 2, 1);
  stage.fog(p, turn, { x: [-3, 3], y: [0.8, 5], z: [-3, 3] }, 10, "#ffdca8", 0.045);
  const back = stage.world(p, turn, -14.6, 0, 0);
  solids.box(back.x, back.z, 1.2, 26, 9, turn);
  for (const x of [-9, -1, 7]) {
    for (const z of [-7.6, 7.6]) {
      const w = stage.world(p, turn, x, 0, z);
      solids.box(w.x, w.z, 1.4, 1.4, 11.4, turn);
    }
    const w = stage.world(p, turn, x, 0, 0);
    solids.box(w.x, w.z, 1.2, 17, 12.3, turn, 11);
  }
  stage.shots.push({
    ...pick("chair"),
    focus: new THREE.Vector3(p.x, 2.5, p.z), size: 4.2, near: 8, far: 50, lift: 2,
    still: { yaw: face - 14, dist: 10.5, lift: 0.8, fov: 46, drop: -0.9 },
  });
}
