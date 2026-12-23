import * as THREE from "three";
import { Builder, GLASS, LIGHT, NIGHT_LIGHT, PAINTED, WINDOWS, type Look } from "./builder";
import type { City } from "./city";
import { Beams, Puffs, crowdGeometry, groundGlow, ledWall, waterSheet } from "./fx";
import { Puppet, STAND, bake, mixPose, type Outfit, type Pose } from "./figure";
import { TRACK } from "./ground";
import { FALL_FACE, ROAD_CAR, SKI_DECK, SPOTS, WATER_Y, bridgeHeight, groundHeight, polar } from "./layout";
import { DEG, TAU, clamp, damp, rng, smooth } from "./math";
import { WATER_FRAGMENT, WATER_VERTEX, litMaterial, type Uniforms } from "./shaders";
import { shotInfo, type Light, type ShotId } from "./shots";

// Cele opt scene de filmat, fiecare după un proiect real din portofoliu (slug = pagina lui). Personajele sunt de două
// ori mai mari decât în realitate, ca să se vadă bine de la dronă - totul e o machetă.

export interface Shot {
  id: ShotId;
  light: Light;
  focus: THREE.Vector3; // ce trebuie ținut în cadru (se mișcă, la scenele în mișcare)
  size: number; // raza subiectului, pentru chenar
  near: number; // cât de aproape te lasă drona
  far: number; // de la ce distanță începe filmarea
  lift: number; // cu cât stă drona peste subiect, ca să iasă cadrul
  still: { yaw: number; dist: number; lift: number; fov: number; drop: number }; // de unde se face poza din planșă (yaw = direcția spre aparat)
  prepare?: () => void; // aduce subiectul în momentul cel mai bun, chiar înainte de poză
}

const pick = (id: ShotId) => ({ id, light: shotInfo(id).light as Light });

type V3 = [number, number, number];
const S = 2.1; // scara personajelor

export interface SceneUpdate {
  time: number;
  dt: number;
  camera: THREE.Vector3;
}

export class Scenes {
  readonly shots: Shot[] = [];
  readonly group = new THREE.Group();
  readonly casts: THREE.Object3D[] = [];
  private beams: Beams;
  private puffs = new Puffs();
  private r = rng(8);
  private updates: Array<(u: SceneUpdate) => void> = [];
  private glow = { value: 0.5 };
  private bob: THREE.ShaderMaterial;

  // `city.builder` primește decorurile nemișcate; aici rămân doar piesele care se mișcă
  constructor(private city: City, private u: Uniforms, private lit: THREE.ShaderMaterial) {
    this.beams = new Beams(26, u);
    this.group.add(this.beams.mesh);
    this.bob = litMaterial(u, { BOB: "" });
    this.rooftop();
    this.waterfall();
    this.ski();
    this.canyon();
    this.track();
    this.club();
    this.truck();
    this.testDrive();
    this.garden();
    this.group.add(this.puffs.build(u));
  }

  // La decolare mașina pornește din est, în spatele dronei, ca prima țintă să fie terasa de la apus
  reset() {
    for (const f of this.resets) f();
  }
  private resets: Array<() => void> = [];

  update(s: SceneUpdate) {
    this.glow.value = 0.35 + 0.9 * this.u.uNight.value;
    for (const f of this.updates) f(s);
    this.beams.commit();
  }

  // punct din spațiul scenei în lume
  private world(p: { x: number; z: number }, turn: number, x: number, y: number, z: number) {
    return new THREE.Vector3(p.x + x * Math.cos(turn) + z * Math.sin(turn), y, p.z - x * Math.sin(turn) + z * Math.cos(turn));
  }
  private place(object: THREE.Object3D, p: { x: number; z: number }, turn: number, x: number, y: number, z: number, spin = 0) {
    object.position.copy(this.world(p, turn, x, y, z));
    object.rotation.y = turn + spin;
    this.group.add(object);
    return object;
  }
  private person(b: Builder, x: number, y: number, z: number, turn: number, outfit: Outfit, pose: Pose, scale = S) {
    b.at(x, y, z, () => bake(b, outfit, pose), turn, scale);
  }
  // cineva din echipă, care filmează
  private operator(b: Builder, x: number, y: number, z: number, turn: number) {
    this.person(b, x, y, z, turn, { top: "#17171a", sleeves: "#17171a", pants: "#26262b", cap: "#ff4a2b", shoes: "#f2eee6" }, {
      hip: 0.84, lean: 8, armR: [58, 6, 42], armL: [58, 6, 42], legR: [22, 5, 30], legL: [-14, 5, 18],
    });
    b.at(x, y, z, () => {
      b.box(0.62, 1.1, 0, 0.2, 0.17, 0.15, { c: "#121214" });
      b.rotate("z", -Math.PI / 2, () => b.cyl(-1.185, 0.7, 0, 0.06, 0.16, { c: "#26262b" }, 8));
      b.cyl(0.6, 0.86, 0, 0.022, 0.25, { c: "#2b2b30" }, 5);
      b.box(0.52, 1.24, 0.05, 0.03, 0.03, 0.03, { c: "#ff4a2b", kind: LIGHT, power: 5 });
    }, turn, S);
  }
  private crowd(count: number, arms: "up" | "down", colors: string[], at: (i: number) => { p: THREE.Vector3; yaw: number; scale: number; energy: number }) {
    const b = new Builder();
    crowdGeometry(b, arms);
    const g = b.build();
    const phase = new Float32Array(count * 2);
    const mesh = new THREE.InstancedMesh(g, this.bob, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      const c = at(i);
      m.compose(c.p, q.setFromAxisAngle(up, c.yaw), new THREE.Vector3(c.scale, c.scale * this.r.range(0.93, 1.08), c.scale));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color(this.r.pick(colors)));
      phase[i * 2] = this.r.range(-0.7, 0.7);
      phase[i * 2 + 1] = c.energy * this.r.range(0.6, 1.2);
    }
    g.setAttribute("phase", new THREE.InstancedBufferAttribute(phase, 2));
    mesh.computeBoundingSphere();
    this.group.add(mesh);
    this.casts.push(mesh);
    return mesh;
  }

  // 1. Set-ul de pe acoperiș (Nico Ramírez - Transylvania Sunset): DJ-ul, cu soarele în spate
  private rooftop() {
    const { builder: b, lamps, solids } = this.city;
    const p = SPOTS.rooftop;
    const roof = 61.6;
    b.at(p.x, 0, p.z, () => {
      b.cyl(0, 0, 0, 13.8, 4.6, { c: "#2a2e34", top: "#cfc4b0", kind: GLASS, seed: 5 }, 28);
      b.cyl(0, 4.6, 0, 12, roof - 5.4, { c: "#59626b", kind: GLASS, seed: 9 }, 28);
      for (let y = 7.6; y < roof - 1; y += 3.5) b.cyl(0, y, 0, 12.9, 0.95, { c: "#efe7d8" }, 28);
      b.cyl(0, roof - 0.7, 0, 13.4, 0.7, { c: "#efe7d8", top: "#b98d63" }, 28);
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU;
        const c = ((i + 1) / 28) * TAU;
        const q = (k: number, rad: number): [number, number] => [Math.cos(k) * rad, -Math.sin(k) * rad];
        b.prism([q(a, 12.75), q(a, 13.25), q(c, 13.25), q(c, 12.75)], roof, roof + 1.15, { c: "#efe7d8" });
        if (i % 2) lamps.add(p.x + Math.cos(a) * 12.3, roof + 1.5, p.z - Math.sin(a) * 12.3, "#ffb469", 0.75, 1);
      }
      // casa liftului și ventilația, spre nord, ca în spatele DJ-ului să rămână doar cerul
      b.box(-0.5, roof, -9.3, 6.4, 4.4, 4.2, { c: "#e09a5c", top: "#efe7d8" });
      b.box(3.4, roof, -8.7, 1.8, 2.2, 2.2, { c: "#efe7d8" });
      // masa, platanele, mixerul, boxele pe stative
      b.box(-2.4, roof, 0, 3.4, 0.06, 8.4, { c: "#7c2f25" });
      b.box(-2.2, roof + 1.75, 0, 1.5, 0.14, 5.4, { c: "#efe9dc" });
      for (const z of [2.45, -2.45]) for (const x of [-2.8, -1.6]) b.bar([x, roof, z * 1.06], [x, roof + 1.8, z * 0.96], 0.06, { c: "#d9d2c4" });
      for (const z of [1.65, -1.65]) {
        b.box(-2.2, roof + 1.89, z, 1.15, 0.24, 1.25, { c: "#1b1b1f" });
        b.cyl(-2.3, roof + 2.13, z, 0.42, 0.06, { c: "#4a4a52" }, 14);
        b.box(-1.75, roof + 2.13, z + 0.3, 0.1, 0.03, 0.1, { c: "#ff4a2b", kind: LIGHT, power: 3 });
        b.box(-1.75, roof + 2.13, z - 0.3, 0.1, 0.03, 0.1, { c: "#59c26a", kind: LIGHT, power: 2 });
      }
      b.box(-2.2, roof + 1.89, 0, 1.15, 0.28, 1.05, { c: "#26262b" });
      for (let i = 0; i < 4; i++) b.box(-2.05, roof + 2.17, -0.36 + i * 0.24, 0.5, 0.04, 0.05, { c: "#c9c3b6" });
      for (const z of [5, -5]) {
        b.cyl(-2.2, roof, z, 0.5, 0.1, { c: "#2b2b30" }, 10);
        b.cyl(-2.2, roof, z, 0.09, 1.7, { c: "#2b2b30" }, 6);
        b.box(-2.3, roof + 1.7, z, 1.3, 2.1, 1.4, { c: "#f4efe5" });
        b.rotate("z", -Math.PI / 2, () => {
          b.cyl(-(roof + 2.4), -1.66, z, 0.42, 0.05, { c: "#26262b" }, 14);
          b.cyl(-(roof + 3.25), -1.66, z, 0.24, 0.05, { c: "#26262b" }, 12);
        });
      }
      for (const [x, z] of [[-6.5, 6.8], [-6.5, -6.2], [3.5, 9], [6.6, -6.4]]) {
        b.box(x, roof, z, 0.5, 0.12, 0.5, { c: "#26262b" });
        b.box(x, roof + 0.12, z, 0.14, 3.6, 0.14, { c: "#ff6a3a", kind: LIGHT, power: 1.4 });
      }
    });
    solids.cylinder(p.x, p.z, 13.4, roof + 0.9);
    const dj = new Puppet({ top: "#17171a", pants: "#1f1f24", hair: "#1d1714", phones: true, shades: true, skin: "#c98f6b" }, this.lit, S);
    this.place(dj.group, p, 0, -3.7, roof, 0);
    const a: Pose = { hip: 0.9, lean: 13, head: [0, 0], armR: [42, 14, 34], armL: [38, 18, 40], legR: [6, 6, 8], legL: [-4, 6, 6] };
    const c: Pose = { hip: 0.87, lean: 19, head: [0, 0], armR: [50, 10, 26], armL: [128, 24, 34], legR: [10, 6, 14], legL: [-4, 6, 10] };
    this.updates.push(({ time }) => {
      const beat = Math.abs(Math.sin(time * 3.05));
      const wave = smooth(0.55, 0.8, Math.sin(time * 0.38) * 0.5 + 0.5);
      const pose = mixPose(a, c, wave);
      pose.hip -= beat * 0.03;
      pose.lean += beat * 5;
      pose.armR[0] += Math.sin(time * 1.9) * 7;
      dj.pose(pose);
      for (let i = 0; i < 4; i++) {
        const side = i < 2 ? 1 : -1;
        this.beams.set(i, new THREE.Vector3(p.x - 6.5, roof + 0.4, p.z + side * (6.2 + (i % 2) * 0.6)), Math.PI / 2 + side * 0.35 + Math.sin(time * 0.5 + i) * 0.4, 1.25 + Math.sin(time * 0.4 + i * 2) * 0.16, 60, 3.4, "#ff6a3a", this.u.uNight.value * 0.5);
      }
    });
    this.shots.push({
      ...pick("rooftop"),
      focus: new THREE.Vector3(p.x - 2.9, roof + 3, p.z), size: 4.6, near: 11, far: 60, lift: 2.4,
      still: { yaw: 7, dist: 14.5, lift: 0.5, fov: 40, drop: 0.2 },
    });
  }

  // 2. Cascada (Mara feat. Lurre - Haide, Hai!): fata în rochie albă, pe stânca cu mușchi
  private waterfall() {
    const { builder: b, solids, trees } = this.city;
    const p = SPOTS.waterfall;
    const turn = FALL_FACE * DEG;
    const base = Math.max(0.6, groundHeight(this.world(p, turn, 14, 0, 0).x, this.world(p, turn, 14, 0, 0).z)) + 0.2;
    const r = this.r;
    const rock = (x: number, z: number, y0: number, h: number, rad: number, top: string, c = r.pick(["#7d6f60", "#6b5f52", "#8a7a68", "#746656"])) => {
      const n = r.int(6, 8);
      const spin = r.range(0, TAU);
      const pts = Array.from({ length: n }, (_, i): [number, number] => {
        const a = spin - (i / n) * TAU;
        const k = rad * r.range(0.78, 1.16);
        return [x + Math.cos(a) * k, z + Math.sin(a) * k];
      });
      b.prism(pts, y0, y0 + h, { c, top }, r.range(0.78, 0.94));
    };
    b.at(p.x, 0, p.z, () => {
      // peretele de stâncă, cu brâul pe care cade apa
      for (let i = 0; i < 26; i++) {
        const z = -23 + i * 1.84;
        const mid = Math.abs(z - 0.5) < 3.4;
        rock(-3.4 + r.range(-1, 1), z, base - 3, mid ? 24.2 - base + 3 : r.range(21, 30), r.range(3.4, 4.8), mid ? "#59616a" : "#68763f");
        if (!mid) rock(1.4 + r.range(-0.8, 1), z, base - 3, r.range(9, 19), r.range(2.4, 3.6), r.chance(0.5) ? "#6f7d44" : "#8a7a68");
      }
      for (let i = 0; i < 7; i++) rock(2.6 + r.range(-0.4, 0.5), -5.4 + i * 2, base - 2, 11.4 - base + r.range(-0.6, 0.6), 2.5, "#5d6167");
      // bolovanii din jurul bulboanei
      for (let i = 0; i < 40; i++) {
        const a = r.range(-2.3, 2.3);
        const d = r.range(10.4, 13.6);
        b.ball(15 + Math.cos(a) * d, base - 0.1, Math.sin(a) * d * 1.12, r.range(0.6, 1.9), { c: r.pick(["#7d6f60", "#8f8171", "#6b5f52", "#66723f"]) }, 6, 4, r.range(0.55, 0.85));
      }
      // stânca ei
      rock(17.4, -5.4, base - 1.5, 3.4, 3.7, "#6f7d44");
      rock(18.4, -6.4, base - 1.5, 4.7, 2.9, "#75853f");
      for (let i = 0; i < 26; i++) b.cyl(18.4 + r.range(-3, 3), base + r.range(1.4, 3), -6 + r.range(-3, 3), r.range(0.15, 0.34), r.range(0.6, 1.4), { c: r.pick(["#7f8f48", "#66763a", "#97a052"]) }, 4, 0);
      this.operator(b, 30, groundHeight(this.world(p, turn, 30, 0, 5).x, this.world(p, turn, 30, 0, 5).z), 5, Math.PI + 0.28);
    }, turn);
    for (const [x, z, s] of [[-8, -14, 1.5], [-9, 12, 1.7], [-7, 20, 1.4], [-10, -6, 1.6], [-10, 5, 1.5], [6, 21, 1.5], [10, 24, 1.2], [5, -24, 1.6], [4, -27, 1.4], [24, 17, 1.2], [-6, -22, 1.6], [16, 21, 1.5]]) {
      const w = this.world(p, turn, x, 0, z);
      trees.push({ x: w.x, y: x < 0 ? 24.5 : groundHeight(w.x, w.z), z: w.z, size: s, kind: "fir", tint: r.next() });
    }
    const pool = new THREE.Mesh(new THREE.CircleGeometry(12.4, 32).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT }));
    this.place(pool, p, turn, 14, base + 0.35, 0);
    const top = waterSheet([{ x: 0.2, y: 24.6, w: 4.2 }, { x: 1.4, y: 24.2, w: 4.6 }, { x: 2.5, y: 20, w: 4.8 }, { x: 3.1, y: 15, w: 5.6 }, { x: 3.7, y: 11.2, w: 7 }], this.u);
    const low = waterSheet([{ x: 3.8, y: 11.8, w: 8.6 }, { x: 5, y: 11.3, w: 10 }, { x: 6, y: 7.5, w: 11 }, { x: 6.9, y: base + 0.2, w: 12.4 }], this.u);
    this.place(top, p, turn, 0, 0, 0.5);
    this.place(low, p, turn, 0, 0, 0.8);
    for (let i = 0; i < 46; i++) {
      const o = this.world(p, turn, 7.4 + r.range(-0.6, 2.4), base + r.range(0, 1), r.range(-6, 7));
      const d = this.world({ x: 0, z: 0 }, turn, r.range(0.8, 2.4), 0, r.range(-0.6, 0.6));
      this.puffs.add([o.x, o.y, o.z], [d.x, r.range(0.8, 2.1), d.z], { phase: r.next(), life: r.range(2.4, 4.6), from: 2, to: r.range(5, 9), color: "#ffffff", alpha: 0.13 });
    }
    // frunze aurii care plutesc
    for (let i = 0; i < 26; i++) {
      const o = this.world(p, turn, r.range(6, 28), base + r.range(8, 20), r.range(-14, 14));
      this.puffs.add([o.x, o.y, o.z], [r.range(-0.6, 0.6), -r.range(0.7, 1.4), r.range(-0.6, 0.6)], { phase: r.next(), life: r.range(7, 12), from: 0.34, to: 0.34, color: "#ffb84a", alpha: 0.7, glow: true });
    }
    const girl = new Puppet({ top: "#f6eedd", dress: "#f6eedd", pants: "#f6eedd", calves: "#e2b08c", hair: "#5a3524", style: "long", skin: "#e8b794" }, this.lit, S);
    const gy = base + 3.15;
    this.place(girl.group, p, turn, 18.5, gy, -6.2, -0.25);
    this.casts.push(girl.group);
    this.updates.push(({ time }) => {
      const s = Math.sin(time * 1.1);
      const c = Math.cos(time * 0.8);
      girl.pose({ hip: 0.92, lean: -3 + s * 3, roll: c * 5, armR: [158 + s * 14, 14 + c * 6, 22], armL: [22 + c * 12, 44 + s * 12, 30], legR: [4, 2, 2], legL: [-4, 2, 2] });
      girl.group.rotation.y = turn - 0.25 + c * 0.16;
    });
    solids.box(this.world(p, turn, -3, 0, 0).x, this.world(p, turn, -3, 0, 0).z, 9, 46, 25, turn);
    this.shots.push({
      ...pick("waterfall"),
      focus: this.world(p, turn, 18, gy + 2.3, -6), size: 4.4, near: 11, far: 58, lift: 3,
      still: { yaw: FALL_FACE - 26, dist: 11.5, lift: 0.2, fov: 50, drop: -2.4 },
    });
  }

  // 3. Après-ski pe terasă (Panoramic 360, sus pe pârtia Buscat)
  private ski() {
    const { builder: b, lamps, solids } = this.city;
    const p = SPOTS.ski;
    const face = 263;
    const turn = face * DEG;
    const y = SKI_DECK + 0.5;
    const r = this.r;
    const wood: Look = { c: "#8a5f3f", top: "#b58a60" };
    b.at(p.x, 0, p.z, () => {
      b.box(2, y - 0.6, 0, 17, 0.6, 27, wood);
      for (const z of [-12.6, -6.3, 0, 6.3, 12.6]) for (const x of [9.6, 5]) b.box(x, y - 15, z, 0.6, 14.5, 0.6, { c: "#6d4a31" });
      // cabana: fronton de sticlă spre vale, zăpadă pe acoperiș
      b.at(-9, y - 0.4, 0, () => {
        b.gable(19, 4.4, 9, 7.4, { c: "#7a5236" }, { c: "#eef1f6" }, 1.3);
        for (const s of [1, -1]) b.box(s * 4.6, 0.7, 4.55, 7.6, 3.4, 0.12, { c: "#ffb066", kind: LIGHT, power: 0.8 });
        b.quad([-6.2, 5, 4.56], [6.2, 5, 4.56], [0, 10.1, 4.56], [0, 10.1, 4.56], { c: "#ffb066", kind: LIGHT, power: 0.7 });
        for (const x of [-9.2, -0.4, 0.4, 9.2]) b.box(x, 0, 4.7, 0.3, 4.8, 0.25, { c: "#5a3b27" });
        b.box(6, 6, -1.5, 1.4, 6.4, 1.4, { c: "#8b8074", top: "#eef1f6" });
      }, Math.PI / 2);
      // balustrada, umbrelele, pupitrul DJ-ului
      for (let i = 0; i <= 14; i++) b.box(10.2, y, -13 + i * 1.86, 0.18, 1.7, 0.18, { c: "#6d4a31" });
      b.box(10.2, y + 1.7, 0, 0.32, 0.16, 26.6, { c: "#6d4a31" });
      for (const [x, z, c] of [[6.4, -10, "#ff4a2b"], [6.6, 10.4, "#f2eee6"], [-1, -11.2, "#f2eee6"], [-1, 11.4, "#ff4a2b"]] as const) {
        b.cyl(x, y, z, 0.1, 5, { c: "#d9d2c4" }, 5);
        b.cyl(x, y + 4.3, z, 2.7, 1.2, { c }, 8, 0.02);
        b.cyl(x, y + 1.6, z, 1, 0.12, { c: "#e6dccb" }, 10);
      }
      b.box(-2.6, y, 0, 1.4, 2.3, 4.2, { c: "#26262b" });
      b.box(-1.86, y + 0.4, 0, 0.06, 0.2, 3.6, { c: "#ff4a2b", kind: LIGHT, power: 2.4 });
      for (const z of [3.6, -3.6]) b.box(-2.8, y, z, 1.5, 3.6, 1.7, { c: "#1b1b1f" });
      this.person(b, -4, y, 0, 0, { top: "#f2eee6", sleeves: "#f2eee6", pants: "#26262b", cap: "#26262b", phones: true, shades: true }, { hip: 0.9, lean: 12, armR: [150, 20, 24], armL: [40, 14, 34], legR: [6, 6, 8], legL: [-4, 6, 6] });
    }, turn);
    for (let i = 0; i < 22; i++) {
      const k = i / 21;
      const w = this.world(p, turn, 10.2, 0, -13 + k * 26);
      lamps.add(w.x, y + 4.6 - Math.sin((k * 3 % 1) * Math.PI) * 1.1, w.z, "#ffc27a", 0.62, 1.5, 1);
    }
    solids.box(this.world(p, turn, -9, 0, 0).x, this.world(p, turn, -9, 0, 0).z, 10, 21, y + 10, turn);
    solids.box(this.world(p, turn, 2, 0, 0).x, this.world(p, turn, 2, 0, 0).z, 17, 27, y + 1.5, turn);
    const jackets = ["#ff4a2b", "#ffc23d", "#3aa0c9", "#f2eee6", "#e86fb0", "#5fbf74", "#8a6bd6", "#ff8a3d"];
    for (const arms of ["up", "down"] as const) {
      this.crowd(17, arms, jackets, () => ({ p: this.world(p, turn, r.range(0.6, 9), y, r.range(-8, 8)), yaw: turn + Math.PI + r.range(-0.6, 0.6), scale: S * 0.94, energy: 1 }));
    }
    // telescaunul
    const from = polar(99, 203);
    const to = polar(92, 267);
    const line = (k: number, side: number) => {
      const x = from.x + (to.x - from.x) * k;
      const z = from.z + (to.z - from.z) * k;
      const len = Math.hypot(to.x - from.x, to.z - from.z);
      const nx = (-(to.z - from.z) / len) * 2.6 * side;
      const nz = ((to.x - from.x) / len) * 2.6 * side;
      return new THREE.Vector3(x + nx, 0, z + nz);
    };
    const cableY = (k: number) => {
      const seg = Math.min(4, Math.floor(k * 5));
      const f = k * 5 - seg;
      const h = (n: number) => {
        const c = line(n / 5, 0);
        return groundHeight(c.x, c.z) + 11;
      };
      return h(seg) + (h(seg + 1) - h(seg)) * f - Math.sin(f * Math.PI) * 1.1;
    };
    for (let i = 0; i <= 5; i++) {
      const c = line(i / 5, 0);
      const h = groundHeight(c.x, c.z);
      b.cyl(c.x, h - 1, c.z, 0.5, 12.4, { c: "#4a515a" }, 8, 0.7);
      b.bar([line(i / 5, 1.25).x, h + 11.2, line(i / 5, 1.25).z], [line(i / 5, -1.25).x, h + 11.2, line(i / 5, -1.25).z], 0.2, { c: "#4a515a" }, 5);
    }
    for (const side of [1, -1]) {
      for (let i = 0; i < 40; i++) {
        const a = line(i / 40, side);
        const c = line((i + 1) / 40, side);
        b.bar([a.x, cableY(i / 40), a.z], [c.x, cableY((i + 1) / 40), c.z], 0.055, { c: "#2b2b30" }, 3);
      }
    }
    const cb = new Builder();
    cb.box(0, -1.5, 0, 0.1, 1.5, 0.1, { c: "#3a3f46" });
    cb.box(0, -3, 0, 0.9, 0.14, 2.4, { c: "#ff4a2b" });
    cb.box(-0.42, -2.9, 0, 0.1, 1.1, 2.4, { c: "#ff4a2b" });
    for (const z of [0.55, -0.55]) {
      cb.cyl(0, -2.9, z, 0.3, 1.1, { c: r.pick(jackets) }, 6);
      cb.ball(0, -1.5, z, 0.27, { c: "#26262b" }, 6, 4);
      cb.box(0.6, -3.8, z, 0.24, 1, 0.24, { c: "#3a3a44" });
      cb.box(0.7, -4, z, 1.9, 0.08, 0.3, { c: "#f2eee6" });
    }
    const chairs = new THREE.InstancedMesh(cb.build(), this.lit, 14);
    chairs.frustumCulled = false;
    this.group.add(chairs);
    // schiori care coboară șerpuind
    const sb = new Builder();
    bake(sb, { top: "#ffffff", sleeves: "#ffffff", pants: "#2b2f38", cap: "#26262b", shades: true }, { hip: 0.72, lean: 34, armR: [40, 24, 40], armL: [40, 24, 40], legR: [46, 4, 62], legL: [46, 4, 62] });
    for (const z of [0.13, -0.13]) sb.box(0.1, 0, z, 1.7, 0.04, 0.1, { c: "#ff4a2b" });
    const skiers = new THREE.InstancedMesh(sb.build(), this.lit, 9);
    skiers.frustumCulled = false;
    for (let i = 0; i < 9; i++) skiers.setColorAt(i, new THREE.Color(jackets[i % jackets.length]));
    this.group.add(skiers);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1);
    const big = new THREE.Vector3(S, S, S);
    const yaw = Math.atan2(-(to.z - from.z), to.x - from.x);
    this.updates.push(({ time, camera }) => {
      if (camera.distanceTo(this.shots[2].focus) > 420) return;
      for (let i = 0; i < 14; i++) {
        const k = (time * 0.021 + i / 14) % 1;
        const up = k < 0.5;
        const t = up ? k * 2 : 2 - k * 2;
        const v = line(t, up ? 1 : -1);
        v.y = cableY(t);
        chairs.setMatrixAt(i, m.compose(v, q.setFromEuler(e.set(0, yaw + (up ? 0 : Math.PI), 0)), one));
      }
      chairs.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 9; i++) {
        const k = (time * (0.05 + (i % 3) * 0.006) + i / 9) % 1;
        const rad = 268 - k * 66;
        const sway = Math.sin(k * 26 + i) * 1.7;
        const v = polar(72.4 + ((i * 7) % 5) * 0.45 + sway * 0.6, rad);
        const h = groundHeight(v.x, v.z);
        const lean = Math.cos(k * 26 + i);
        skiers.setMatrixAt(i, m.compose(new THREE.Vector3(v.x, h + 0.05, v.z), q.setFromEuler(e.set(lean * 0.3, 260 * DEG - lean * 0.75, -0.5, "YXZ")), big));
      }
      skiers.instanceMatrix.needsUpdate = true;
    });
    for (let i = 0; i < 70; i++) {
      const v = polar(83 + r.range(-15, 15), r.range(214, 276));
      const h = groundHeight(v.x, v.z);
      this.puffs.add([v.x, h + r.range(9, 24), v.z], [r.range(0.4, 1.6), -r.range(1.1, 1.9), r.range(-0.4, 0.4)], { phase: r.next(), life: r.range(6, 10), from: 0.3, to: 0.3, color: "#ffffff", alpha: 0.8 });
    }
    this.shots.push({
      ...pick("ski"),
      focus: this.world(p, turn, 2.5, y + 2.6, 0), size: 8.4, near: 17, far: 74, lift: 7,
      still: { yaw: face - 24, dist: 27, lift: 7.5, fov: 42, drop: 0.6 },
    });
  }

  // 4. Marginea canionului (Wild West Tour): fata pe stâncă, privind apusul
  private canyon() {
    const { builder: b, lamps, solids } = this.city;
    const p = SPOTS.canyon;
    const face = 196;
    const turn = face * DEG;
    const r = this.r;
    const strata = ["#c26a42", "#d98d5c", "#a9573a", "#e3a56f", "#b8603c", "#8f4c34", "#cf7d50"];
    const mesa = (x: number, z: number, rad: number, h: number, flare = 1) => {
      const w = this.world(p, turn, x, 0, z);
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
      // cactuși
      for (const [x, z, s] of [[14, 8, 1.2], [20, -6, 0.9], [22, 18, 1.4], [30, 2, 1], [27, -14, 1.2], [12, 17, 0.8], [33, 13, 1.1]]) {
        const w = this.world(p, turn, x, 0, z);
        const c: Look = { c: "#5f8049" };
        b.at(x, groundHeight(w.x, w.z) - 0.2, z, () => {
          b.cyl(0, 0, 0, 0.5, 4.6, c, 7, 0.86);
          b.bar([0, 2, 0], [0, 2.2, 1.1], 0.28, c, 6);
          b.bar([0, 2.1, 1.1], [0, 3.7, 1.2], 0.28, c, 6);
          b.bar([0, 1.5, 0], [0, 1.6, -1], 0.26, c, 6);
          b.bar([0, 1.5, -1], [0, 2.9, -1.05], 0.26, c, 6);
        }, x, s);
      }
      // rulota și focul de tabără
      const v = this.world(p, turn, 27, 0, 27);
      const gy = groundHeight(v.x, v.z);
      b.at(27, gy, 27, () => {
        camper(b);
        b.at(1, 0, 5.4, () => {
          for (let i = 0; i < 5; i++) b.bar([Math.cos(i) * 0.7, 0.1, Math.sin(i) * 0.7], [0, 0.8, 0], 0.13, { c: "#5a3b27" }, 5);
          b.cyl(0, 0.1, 0, 0.42, 1.5, { c: "#ff8a2b", kind: LIGHT, power: 2.6 }, 6, 0);
        });
        this.person(b, -1.6, 0, 6.2, 0.4, { top: "#3aa0c9", pants: "#4b5a78", calves: "#d9a27e", cap: "#f2eee6" }, { hip: 0.42, lean: 10, armR: [40, 8, 50], armL: [40, 8, 50], legR: [82, 8, 92], legL: [82, 8, 92] });
        this.person(b, 2.4, 0, 7.6, 2.2, { top: "#ffc23d", pants: "#2b2f38", hair: "#5a3524", style: "bun" }, { hip: 0.42, lean: 14, armR: [48, 8, 40], armL: [48, 8, 40], legR: [82, 8, 92], legL: [82, 8, 92] });
      }, -0.7);
      lamps.add(v.x, gy + 2, v.z, "#ffae5e", 4, 1.6);
    }, turn);
    const seat = this.world(p, turn, 6.6, ledge, 0.4);
    const girl = new Builder();
    bake(girl, { top: "#f4efe5", pants: "#6c8fb8", calves: "#e0ae8a", cap: "#26262b", hair: "#2b211c", style: "long", skin: "#e0ae8a" }, { hip: 0.1, lean: -16, armR: [-44, 12, 4], armL: [-40, 14, 6], legR: [78, 5, 66], legL: [96, 4, 88] });
    const sit = new THREE.Mesh(girl.build(), this.lit);
    sit.scale.setScalar(S);
    sit.position.copy(seat);
    sit.rotation.y = turn - 0.35;
    this.group.add(sit);
    this.casts.push(sit);
    this.shots.push({
      ...pick("canyon"),
      focus: seat.clone().add(new THREE.Vector3(0, 1.2, 0)), size: 4.6, near: 9.5, far: 58, lift: 1.6,
      still: { yaw: face + 30, dist: 12.5, lift: 0.3, fov: 46, drop: -2.2 },
    });
  }

  // 5. Linia de start (reclama One Society de pe pista de atletism)
  private track() {
    const { builder: b, lamps } = this.city;
    const p = { x: TRACK.x, z: TRACK.z };
    const turn = TRACK.turn;
    const r = this.r;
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
        const w = this.world(p, turn, x * 0.985, 24, z * 0.985);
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
      this.person(b, -20.4, 0, lane(4), 0, { top: "#3a3f58", pants: "#3a3f58", hair: "#2b211c", sleeves: "#3a3f58" }, crouch);
      this.person(b, -20.4, 0, lane(6), 0, { top: "#c9c0b0", pants: "#26262b", hair: "#7a4b2c", sleeves: "#c9c0b0" }, crouch);
      this.operator(b, -12, 0, 30.6, 2.3);
      // bicicleta verde
      b.at(-31, 0, 31, () => bike(b), 0.4, S);
    }, turn);
    this.crowd(44, "down", ["#ff4a2b", "#f2eee6", "#3a3f58", "#ffc23d", "#5fbf74", "#8f887c"], (i) => {
      const row = i % 6;
      return { p: this.world(p, turn, r.range(-18, 18), 0.9 + row * 0.95, 33.4 + row * 1.7), yaw: turn + Math.PI / 2, scale: S * 0.86, energy: 0.35 };
    });
    const hero = new Puppet({ top: "#8d9096", sleeves: "#8d9096", pants: "#4a4d55", hair: "#1d1714", skin: "#9c6b4c", shoes: "#ff4a2b" }, this.lit, S);
    this.group.add(hero.group);
    this.casts.push(hero.group);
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
      hero.group.position.copy(this.world(p, turn, x, 0.02, z));
      hero.group.rotation.y = yaw;
      shot.focus.copy(hero.group.position).setY(clock < 4.4 ? 2 : 2.4);
      shot.still.yaw = (yaw / DEG) + 42;
    };
    this.updates.push(({ time, dt }) => tick(time, dt));
    shot.prepare = () => {
      clock = 6.4;
      s = 24;
      speed = 13.5;
      tick(3.1, 0);
    };
    this.shots.push(shot);
  }

  // 6. Ringul de dans (Plan B, On The Block): hală fără acoperiș, cu lumini roșii și raze
  private club() {
    const { builder: b, lamps, solids } = this.city;
    const p = SPOTS.club;
    const face = 116;
    const turn = face * DEG;
    const r = this.r;
    const brick: Look = { c: "#8c5340" };
    const dark: Look = { c: "#201d22" };
    const L = 34;
    const W = 25;
    const H = 9.5;
    b.at(p.x, 0, p.z, () => {
      b.box(0, 0, 0, L, 0.35, W, { c: "#17161a", top: "#1d1b20" });
      const wall = (x: number, z: number, w: number, d: number, h = H, y = 0) => {
        b.box(x, y, z, w, h, d, brick);
        b.box(x, y + h, z, w + 0.5, 0.5, d + 0.5, { c: "#cdbfa9" });
      };
      wall(0, W / 2, L, 1);
      wall(0, -W / 2, L, 1);
      wall(-L / 2, 0, 1, W);
      // intrarea largă, spre oraș: se poate intra cu drona
      wall(L / 2, 9.4, 1, 6.2);
      wall(L / 2, -9.4, 1, 6.2);
      b.box(L / 2, 7.6, 0, 1, H - 7.6, 12.8, brick);
      b.box(L / 2, H, 0, 1.5, 0.5, 12.8, { c: "#cdbfa9" });
      for (const s of [1, -1]) {
        b.box(0, 0.35, s * (W / 2 - 0.56), L - 1, H - 0.4, 0.1, dark);
        for (let i = 0; i < 7; i++) {
          b.box(-13.5 + i * 4.5, 0, s * (W / 2 + 0.7), 0.9, H - 0.6, 0.6, { c: "#7a4636" });
          if (i < 6) b.box(-11.2 + i * 4.5, 3.4, s * (W / 2 + 0.53), 2.3, 3.6, 0.06, { c: "#ff3a22", kind: NIGHT_LIGHT, power: 0.8 });
        }
      }
      b.box(-L / 2 + 0.56, 0.35, 0, 0.1, H - 0.4, W - 1, dark);
      // conturul de neon de la intrare
      for (const s of [1, -1]) b.box(L / 2 + 0.56, 0.3, s * 6.3, 0.14, 7.4, 0.16, { c: "#ff4a2b", kind: LIGHT, power: 2.2 });
      b.box(L / 2 + 0.56, 7.6, 0, 0.14, 0.16, 12.8, { c: "#ff4a2b", kind: LIGHT, power: 2.2 });
      // acoperișul de peste scenă și fermele
      b.box(-12.6, H + 0.5, 0, 8.6, 0.6, W + 0.4, { c: "#4a464c", top: "#6a645e" });
      for (const x of [-7.6, 13.6]) {
        for (const y of [H - 0.4, H - 1.8]) b.bar([x, y, -W / 2], [x, y, W / 2], 0.11, { c: "#2b2b30" }, 4);
        for (let i = 0; i < 12; i++) b.bar([x, i % 2 ? H - 0.4 : H - 1.8, -W / 2 + i * 2.08], [x, i % 2 ? H - 1.8 : H - 0.4, -W / 2 + (i + 1) * 2.08], 0.07, { c: "#2b2b30" }, 3);
        for (const z of [-8, -4, 0, 4, 8]) b.box(x, H - 2.4, z, 0.5, 0.6, 0.5, { c: "#121214" });
      }
      // scena
      b.box(-12.4, 0.35, 0, 7, 1.3, 19, { c: "#17161a", top: "#26232a" });
      b.box(-8.86, 0.8, 0, 0.08, 0.22, 19, { c: "#ff4a2b", kind: LIGHT, power: 2.6 });
      b.box(-10.6, 1.65, 0, 1.5, 2.1, 6.4, { c: "#121214" });
      b.box(-9.82, 2, 0, 0.06, 1.2, 5.8, { c: "#ff2a16", kind: LIGHT, power: 0.9 });
      for (const z of [8.2, -8.2]) for (let k = 0; k < 3; k++) b.box(-10.8, 1.65 + k * 1.9, z, 1.8, 1.8, 2.4, { c: "#121214" });
      // barul
      b.box(4, 0.35, W / 2 - 2, 9, 2.3, 1.2, { c: "#3b2a24", top: "#b58a60" });
      b.box(4, 3.4, W / 2 - 0.7, 9, 2.4, 0.1, { c: "#ffb163", kind: LIGHT, power: 0.8 });
      // coșul vechii fabrici
      b.cyl(-10, 0, -W / 2 - 6, 2.1, 27, { c: "#9a5c46" }, 12, 0.66);
      b.cyl(-10, 22, -W / 2 - 6, 1.7, 0.5, { c: "#cdbfa9" }, 12);
      this.person(b, -11.9, 1.65, -1.6, 0.1, { top: "#f2eee6", pants: "#26262b", hair: "#7a4b2c", shades: true }, { hip: 0.9, lean: 8, armR: [150, 24, 20], armL: [20, 12, 30], legR: [6, 6, 8], legL: [-4, 6, 6] }, 2);
      // coada de la intrare
      for (let i = 0; i < 9; i++) {
        this.person(b, L / 2 + 5 + i * 2.1, 0, 9 + Math.sin(i * 1.3) * 0.7, Math.PI + r.range(-0.5, 0.5), { top: r.pick(["#26262b", "#c9c0b0", "#ff4a2b", "#3a3f58", "#6c5a7a"]), pants: r.pick(["#26262b", "#4b5a78"]), hair: r.pick(["#2b211c", "#7a4b2c", "#c79a5a"]), style: r.pick(["short", "long", "bun"]) }, STAND, 1.9);
      }
      this.operator(b, 6, 0.35, -8.6, Math.PI - 0.3);
    }, turn);
    const led = ledWall(17, 6.6, this.u);
    this.place(led, p, turn, -15.7, 5.4, 0, Math.PI / 2);
    const dj = new Puppet({ top: "#17171a", pants: "#26262b", cap: "#26262b", phones: true, shades: true, skin: "#c98f6b" }, this.lit, 2);
    this.place(dj.group, p, turn, -11.8, 1.65, 0.9);
    const colors = ["#2b2b30", "#f2eee6", "#ff4a2b", "#3a3f58", "#8d3a4a", "#c9c0b0", "#26262b", "#6c5a7a"];
    for (const arms of ["up", "down"] as const) {
      this.crowd(48, arms, colors, (i) => {
        const x = -7 + Math.pow(r.next(), 0.75) * 20;
        const z = r.range(-10, 9) * (x > 9 ? 0.72 : 1);
        return { p: this.world(p, turn, x, 0.35, z), yaw: turn + Math.PI + r.range(-0.55, 0.55), scale: 1.92 + (i % 3) * 0.06, energy: arms === "up" ? 1.5 : 1 };
      });
    }
    const eyes = [-8, -4, 0, 4, 8].flatMap((z) => [this.world(p, turn, -7.6, H - 2.6, z), this.world(p, turn, 13.6, H - 2.6, z)]);
    this.updates.push(({ time }) => {
      const beat = Math.abs(Math.sin(time * 3.05));
      dj.pose({ hip: 0.9 - beat * 0.04, lean: 12 + beat * 7, armR: [48 + Math.sin(time * 2) * 9, 12, 30], armL: Math.sin(time * 0.6) > 0.2 ? [156, 20, 14 + beat * 14] : [44, 16, 34], legR: [6, 6, 8], legL: [-4, 6, 6] });
      const k = 0.2 + 0.8 * this.u.uNight.value;
      const hit = Math.pow(1 - ((time * 1.94) % 1), 2);
      eyes.forEach((e, i) => {
        const front = i % 2 === 0;
        const swing = Math.sin(time * 0.9 + i * 0.8) * 0.55;
        this.beams.set(4 + i, e, turn + (front ? swing : Math.PI + swing), front ? -0.5 + Math.sin(time * 0.7 + i) * 0.36 : 0.75 + Math.sin(time * 0.6 + i) * 0.3, front ? 24 : 46, front ? 2.6 : 2.2, i % 4 < 2 ? "#ff2a16" : "#ff8a6a", k * (front ? 1.15 : 0.85) * (0.45 + hit * 0.75));
      });
    });
    for (const [x, z] of [[-6, -9], [-6, 9], [0, -9], [0, 9], [8, -9], [8, 9]]) {
      const w = this.world(p, turn, x, 4.5, z);
      lamps.add(w.x, w.y, w.z, "#ff2a16", 5, 0.5, 1);
    }
    for (let i = 0; i < 34; i++) {
      const o = this.world(p, turn, r.range(-9, 13), r.range(0.8, 4), r.range(-9, 9));
      this.puffs.add([o.x, o.y, o.z], [r.range(-0.5, 0.5), r.range(0.3, 0.9), r.range(-0.5, 0.5)], { phase: r.next(), life: r.range(5, 9), from: 4, to: 11, color: "#ff2a14", alpha: 0.05, glow: true });
    }
    for (const [x, z, w, d, h] of [[0, W / 2, L, 1, H], [0, -W / 2, L, 1, H], [-L / 2, 0, 1, W, H], [L / 2, 9.4, 1, 6.2, H], [L / 2, -9.4, 1, 6.2, H], [-12.6, 0, 9, W, H + 1]]) {
      const c = this.world(p, turn, x, 0, z);
      solids.box(c.x, c.z, w, d, h, turn);
    }
    const ch = this.world(p, turn, -10, 0, -W / 2 - 6);
    solids.cylinder(ch.x, ch.z, 2.2, 27);
    this.shots.push({
      ...pick("club"),
      focus: this.world(p, turn, -3.4, 3.4, 0), size: 7.6, near: 14, far: 66, lift: 9,
      still: { yaw: face - 12, dist: 15.6, lift: 5.4, fov: 58, drop: 0.2 },
    });
  }

  // 7. Camionul roz (reclama WeLovePNG): ușile deschise, lumina magenta, cei doi din spate
  private truck() {
    const { builder: b, lamps, solids } = this.city;
    const p = SPOTS.truck;
    const face = 77;
    const turn = face * DEG;
    const r = this.r;
    const L = 12;
    const W = 5.6;
    const H = 5.6;
    const F = 1.9;
    b.at(p.x, 0, p.z, () => {
      const shell: Look = { c: "#e9e2d5" };
      // cutia: pereți cu grosime, ca interiorul să fie gol
      b.box(-L / 2, F - 0.35, 0, L, 0.35, W, { c: "#3a3a40" });
      b.box(-L / 2, F, W / 2 - 0.08, L, H, 0.16, shell);
      b.box(-L / 2, F, -W / 2 + 0.08, L, H, 0.16, shell);
      b.box(-L / 2, F + H, 0, L + 0.2, 0.2, W + 0.2, shell);
      b.box(-L + 0.08, F, 0, 0.16, H, W, shell);
      for (let i = 0; i < 9; i++) for (const s of [1, -1]) b.box(-0.8 - i * 1.3, F + 0.1, s * (W / 2 + 0.03), 0.1, H - 0.2, 0.05, { c: "#cfc6b6" });
      // interiorul, pictat în pete roz
      const x0 = -L + 0.17;
      const z0 = W / 2 - 0.17;
      const y1 = F + H - 0.02;
      const y0 = F + 0.02;
      const pink = (power: number): Look => ({ c: "#fff", kind: PAINTED, power });
      b.quad([x0, y0, -z0], [0, y0, -z0], [0, y1, -z0], [x0, y1, -z0], pink(0.62), 0, 0);
      b.quad([0, y0, z0], [x0, y0, z0], [x0, y1, z0], [0, y1, z0], pink(0.62), 30, 4);
      b.quad([x0, y0, z0], [x0, y0, -z0], [x0, y1, -z0], [x0, y1, z0], pink(0.95), 17, 11);
      b.quad([x0, y1, -z0], [0, y1, -z0], [0, y1, z0], [x0, y1, z0], pink(0.7), 9, 21);
      b.quad([x0, y0, z0], [0, y0, z0], [0, y0, -z0], [x0, y0, -z0], pink(0.34), 41, 17);
      for (const x of [-3, -6.4, -9.8]) b.box(x, F + H - 0.24, 0, 0.18, 0.1, 3.4, { c: "#ffe3fa", kind: LIGHT, power: 5 });
      // ușile
      for (const s of [1, -1]) {
        b.at(0, F, s * (W / 2), () => {
          b.box(0.1, 0, (s * W) / 4, 0.14, H, W / 2 - 0.05, shell);
const d = s * (W / 2 - 0.05);
          const q: V3[] = [[0.02, 0.06, d], [0.02, 0.06, 0.02 * s], [0.02, H - 0.06, 0.02 * s], [0.02, H - 0.06, d]];
          b.quad(...((s > 0 ? [q[1], q[0], q[3], q[2]] : q) as [V3, V3, V3, V3]), pink(0.3), 60 + s * 9, 3);
        }, s * -0.32);
      }
      // cabina, roțile, stopurile
      b.box(-L - 1.9, 1.2, 0, 3, 4.6, 5, { c: "#c23c28" }, 0.93);
      b.box(-L - 2.2, 3.4, 0, 2.72, 1.6, 5.06, { c: "#1b1f26" }, 0.96);
      b.box(-L - 1.6, 0.7, 0, 3.6, 0.6, 4.6, { c: "#2b2b30" });
      for (const x of [-1.9, -4, -L - 1.8]) for (const s of [1, -1]) wheel(b, x, 1.02, s * (W / 2 - 0.5), 1.02, 0.75, s);
      for (const s of [1, -1]) b.box(0.02, F - 0.3, s * 2.2, 0.1, 0.24, 0.7, { c: "#ff2a16", kind: LIGHT, power: 2.4 });
      // cei doi
      this.person(b, -1.1, F + 0.03, 1.35, -0.12, { top: "#17171a", sleeves: "#17171a", pants: "#1f1f24", hair: "#e3cf9a", style: "bun", skin: "#efc4a6", shoes: "#26262b" }, { hip: 0.92, lean: -2, roll: 3, armR: [18, 24, 36], armL: [-6, 14, 10], legR: [4, 9, 4], legL: [-6, 7, 3] }, 2.15);
      this.person(b, -0.9, F + 0.03, -1.35, 0.2, { top: "#d9d4ca", sleeves: "#d9d4ca", pants: "#26262b", calves: "#efc4a6", hair: "#2b211c", skin: "#efc4a6", shoes: "#f4efe5" }, { hip: 0.14, lean: 6, armR: [58, 10, 30], armL: [52, 14, 40], legR: [128, 7, 118], legL: [122, 9, 112] }, 2.15);
      this.operator(b, 13.5, 0, -4.6, Math.PI - 0.32);
      // curtea: containere, conuri, stâlpul de lumină
      const box = (x: number, y: number, z: number, c: string, spin = 0) => {
        b.at(x, y, z, () => {
          b.box(0, 0, 0, 13, 5.2, 5, { c });
          for (let i = 0; i < 12; i++) for (const s of [1, -1]) b.box(-5.9 + i * 1.07, 0.35, s * 2.53, 0.4, 4.5, 0.08, { c, dark: 0.3 });
          for (const s of [1, -1]) b.box(s * 6.45, 0, 0, 0.2, 5.25, 5.05, { c: "#26262b", dark: 0.2 });
        }, spin);
        const w = this.world(p, turn, x, 0, z);
        solids.box(w.x, w.z, 13, 5, y + 5.2, turn + spin);
      };
      box(-9, 0, 15.5, "#2f7480");
      box(-8.2, 5.25, 15.7, "#c9862f", 0.04);
      box(-24, 0, 13, "#a8442c", 0.2);
      box(-10, 0, -15.5, "#46505a");
      box(-11.5, 5.25, -15.3, "#7f9460", -0.05);
      box(-26, 0, -9, "#d9a13a", 1.45);
      box(6, 0, 19.5, "#b84a30", 0.5);
      for (const [x, z] of [[8, 9], [12, 10.4], [9, -10]]) {
        b.box(x, 0, z, 1.1, 0.1, 1.1, { c: "#ff6a2b" });
        b.cyl(x, 0.1, z, 0.4, 1.3, { c: "#ff6a2b" }, 8, 0.2);
        b.cyl(x, 0.55, z, 0.31, 0.26, { c: "#f4efe5" }, 8, 0.8);
      }
      b.box(4, 0, -14, 0.24, 9.5, 0.24, { c: "#2b2b30" });
      b.box(3.2, 9.4, -14, 1.8, 0.24, 0.5, { c: "#2b2b30" });
    }, turn);
    const lamp = this.world(p, turn, 2.6, 9.2, -14);
    lamps.add(lamp.x, lamp.y, lamp.z, "#ffb163", 2.4, 1.6);
    const glow = groundGlow(17, "#ff2fd0", this.glow);
    this.place(glow, p, turn, 5.5, 0.22, 0);
    const body = this.world(p, turn, -7, 0, 0);
    solids.box(body.x, body.z, 16, W, F + H, turn);
    for (let i = 0; i < 16; i++) {
      const o = this.world(p, turn, r.range(-1.5, 2.4), r.range(1, 3), r.range(-2.4, 2.4));
      const d = this.world({ x: 0, z: 0 }, turn, r.range(0.4, 1.3), 0, r.range(-0.4, 0.4));
      this.puffs.add([o.x, o.y, o.z], [d.x, r.range(0.1, 0.5), d.z], { phase: r.next(), life: r.range(4, 7), from: 2.4, to: 6.5, color: "#ff3fd0", alpha: 0.06, glow: true });
    }
    this.shots.push({
      ...pick("truck"),
      focus: this.world(p, turn, -0.4, F + 2.5, 0), size: 5, near: 10, far: 58, lift: 1.7,
      still: { yaw: face + 9, dist: 12.6, lift: 0.4, fov: 40, drop: 0.1 },
    });
  }

  // 8. Test drive (Lepas): SUV-ul verde pe inelul din jurul orașului
  private testDrive() {
    const b = new Builder();
    car(b, "#1d7a76", true);
    const mesh = new THREE.Mesh(b.build(), this.lit);
    mesh.scale.setScalar(1.75);
    this.group.add(mesh);
    this.casts.push(mesh);
    const lights = this.city.lamps;
    void lights;
    const shot: Shot = {
      ...pick("car"),
      focus: new THREE.Vector3(), size: 5.2, near: 11, far: 60, lift: 4,
      still: { yaw: 0, dist: 14.5, lift: 1.9, fov: 38, drop: 0.2 },
    };
    let deg = 20;
    this.resets.push(() => (deg = 20));
    let yaw = 0;
    this.updates.push(({ dt }) => {
      deg = (deg - ((17 * dt) / ROAD_CAR) / DEG + 360) % 360; // în sensul acelor de ceasornic
      const rad = ROAD_CAR - 2.7;
      const q = polar(deg, rad);
      const y = roadHeight(q.x, q.z);
      const ahead = polar(deg - 0.5, rad);
      yaw = Math.atan2(-(ahead.z - q.z), ahead.x - q.x);
      mesh.position.set(q.x, y + 0.1, q.z);
      mesh.rotation.set(0, yaw, Math.atan2(roadHeight(ahead.x, ahead.z) - y, 1.6), "YXZ");
      shot.focus.set(q.x, y + 1.9, q.z);
      shot.still.yaw = yaw / DEG + 34; // din afara inelului, unde nu sunt case
    });
    this.shots.push(shot);
  }

  // Grădina de lângă inel, de unde pleacă mașina: vila, copertina, steagurile
  private garden() {
    const { builder: b, solids, trees } = this.city;
    const p = SPOTS.garden;
    const turn = 34 * DEG;
    b.at(p.x, 0, p.z, () => {
      b.at(-13, 0, 4, () => {
        b.gable(24, 9.6, 12, 4.6, { c: "#f0e8d8", kind: WINDOWS, seed: 3 }, { c: "#a85a3f" }, 0.8);
        for (const y of [3.3, 6.5]) b.box(0, y, 6.7, 22, 1, 1.4, { c: "#4f9a78" });
      }, Math.PI / 2);
      b.box(-3.6, 5, 4, 7.4, 0.7, 13, { c: "#efe7d8" });
      for (const z of [-1.6, 9.6]) for (const x of [-0.7, -6.4]) b.box(x, 0, z, 0.8, 5, 0.8, { c: "#efe7d8" });
      ["#f2eee6", "#3a8f5c", "#ff4a2b", "#f2eee6", "#2f64ae"].forEach((c, i) => {
        const z = -9.6 + i * 1.9;
        b.cyl(2.4, 0, z, 0.09, 9, { c: "#d9d2c4" }, 5);
        b.box(3.5, 6.9, z, 2, 1.9, 0.07, { c });
      });
      for (let i = 0; i < 14; i++) b.ball(Math.cos((i / 14) * TAU) * 8.2, 0.4, 4 + Math.sin((i / 14) * TAU) * 8.2, 0.75, { c: i % 3 ? "#6f8a44" : "#d9785a" }, 6, 4);
      b.cyl(0, 0, 4, 2.6, 0.8, { c: "#b9ad98", top: "#3f7f92" }, 18);
      b.cyl(0, 0.8, 4, 0.5, 1.6, { c: "#cdc1ad" }, 8, 0.7);
      this.person(b, 4.6, 0, -5.4, 0.3, { top: "#f2eee6", sleeves: "#f2eee6", pants: "#26262b", hair: "#7a4b2c", style: "long" }, STAND, 1.9);
      this.person(b, 5.4, 0, -4, 0.1, { top: "#26262b", sleeves: "#26262b", pants: "#26262b", hair: "#2b211c" }, STAND, 1.9);
    }, turn);
    const v = this.world(p, turn, -13, 0, 4);
    solids.box(v.x, v.z, 13, 25, 14, turn);
    for (const [x, z] of [[-22, -12], [-23, 0], [-23, 14], [-20, 21], [6, 21], [-2, 22], [10, -16], [-10, -15]]) {
      const w = this.world(p, turn, x, 0, z);
      trees.push({ x: w.x, y: 0, z: w.z, size: this.r.range(0.95, 1.4), kind: this.r.chance(0.6) ? "fir" : "leaf", tint: this.r.next() });
    }
  }
}

// Înălțimea drumului inelar (urcă pe podurile de peste canal)
export function roadHeight(x: number, z: number) {
  return Math.abs(z) < 27 ? bridgeHeight(z, 27) + 0.12 : 0.05;
}

function wheel(b: Builder, x: number, y: number, z: number, r: number, w: number, side: number) {
  b.at(x, y, z, () => b.rotate("x", (side * Math.PI) / 2, () => {
    b.cyl(0, -w / 2, 0, r, w, { c: "#1b1b1f" }, 14);
    b.cyl(0, w / 2, 0, r * 0.56, 0.03, { c: "#b9b4aa" }, 10);
  }));
}

// Mașină văzută din profil; botul spre +X. Lungimea e ~4.6 m înainte de scalare.
export function car(b: Builder, color: string, suv = false) {
  const h = suv ? 1.12 : 0.92;
  const roof = suv ? 1.74 : 1.42;
  const w = 0.94;
  const paint: Look = { c: color };
  const glass: Look = { c: "#10151b" };
  const side = (points: Array<[number, number]>, z0: number, z1: number, look: Look, inset = 0) => {
    // extrudare pe lățime; `inset` strânge partea de sus (geamurile sunt înclinate)
    const n = points.length;
    const top = Math.max(...points.map((q) => q[1]));
    const low = Math.min(...points.map((q) => q[1]));
    const zz = (y: number, s: number) => (s > 0 ? z1 : z0) - s * inset * ((y - low) / (top - low || 1));
    for (let i = 0; i < n; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[(i + 1) % n];
      b.quad([ax, ay, zz(ay, 1)], [ax, ay, zz(ay, -1)], [bx, by, zz(by, -1)], [bx, by, zz(by, 1)], look);
    }
    for (let i = 1; i < n - 1; i++) {
      const f = (k: number, s: number): V3 => [points[k][0], points[k][1], zz(points[k][1], s)];
      b.tri(f(0, 1), f(i, 1), f(i + 1, 1), new THREE.Color(look.c), [0, 0, 0, 0, 0, 0, 0, 0]);
      b.tri(f(0, -1), f(i + 1, -1), f(i, -1), new THREE.Color(look.c), [0, 0, 0, 0, 0, 0, 0, 0]);
    }
  };
  side([[-2.2, 0.36], [2.16, 0.36], [2.3, 0.62], [2.22, h - 0.14], [0.98, h], [-2.18, h + 0.02], [-2.28, 0.7]], -w, w, paint);
  side([[-1.98, h], [0.92, h], [0.28, roof - 0.06], [-0.1, roof], [-1.7, roof - 0.02]], -w + 0.05, w - 0.05, glass, 0.17);
  side([[-1.72, roof - 0.05], [0.24, roof - 0.07], [-0.1, roof + 0.03], [-1.64, roof + 0.03]], -w + 0.21, w - 0.21, paint);
  for (const s of [1, -1]) {
    for (const x of [1.36, -1.38]) wheel(b, x, 0.36, s * 0.84, 0.36, 0.24, s);
    b.box(2.2, 0.72, s * 0.66, 0.12, 0.1, 0.42, { c: "#fff0d2", kind: LIGHT, power: 3.2 });
    b.box(-2.25, 0.82, s * 0.66, 0.08, 0.1, 0.44, { c: "#ff2414", kind: LIGHT, power: 2.2 });
    b.box(0.72, h + 0.02, s * 1.03, 0.16, 0.14, 0.18, paint);
  }
  b.box(2.24, 0.42, 0, 0.08, 0.26, 1.1, { c: "#121214" });
  b.box(-2.27, 0.56, 0, 0.04, 0.12, 0.5, { c: "#f4efe5" });
}

function camper(b: Builder) {
  b.box(0, 0.8, 0, 9, 4.2, 4, { c: "#f0e8d8" });
  b.box(0, 2.1, 0, 9.05, 0.5, 4.05, { c: "#ff7a3d" });
  b.box(0, 2.6, 0, 9.05, 0.25, 4.05, { c: "#c94a2c" });
  b.box(5, 0.8, 0, 1.6, 2.5, 3.8, { c: "#f0e8d8" }, 0.9);
  b.box(3.9, 5, 0, 3, 0.5, 3.6, { c: "#f0e8d8" });
  for (const x of [-2.6, -0.2]) b.box(x, 3.1, 0, 1.6, 1.2, 4.1, { c: "#ffb163", kind: NIGHT_LIGHT, power: 1.1 });
  b.box(5.1, 2.3, 0, 1.3, 0.9, 3.86, { c: "#1b1f26" });
  b.quad([-3, 4.4, 2], [1.6, 4.4, 2], [1.6, 3.7, 4.6], [-3, 3.7, 4.6], { c: "#ff7a3d" });
  b.quad([1.6, 4.4, 2], [-3, 4.4, 2], [-3, 3.7, 4.6], [1.6, 3.7, 4.6], { c: "#ff7a3d" });
  for (const x of [3.4, -2.8]) for (const s of [1, -1]) wheel(b, x, 0.8, s * 1.7, 0.8, 0.55, s);
}

function bike(b: Builder) {
  const green: Look = { c: "#33c24d" };
  const ring = (x: number) => {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      const c = ((i + 1) / 14) * TAU;
      b.bar([x + Math.cos(a) * 0.34, 0.36 + Math.sin(a) * 0.34, 0], [x + Math.cos(c) * 0.34, 0.36 + Math.sin(c) * 0.34, 0], 0.03, { c: "#1b1b1f" }, 4);
    }
  };
  ring(0.55);
  ring(-0.55);
  b.bar([-0.55, 0.36, 0], [-0.05, 0.34, 0], 0.035, green);
  b.bar([-0.05, 0.34, 0], [0.4, 0.72, 0], 0.06, green);
  b.bar([-0.05, 0.34, 0], [-0.22, 0.92, 0], 0.045, green);
  b.bar([0.55, 0.36, 0], [0.4, 1.02, 0], 0.045, green);
  b.box(-0.24, 0.92, 0, 0.28, 0.07, 0.16, { c: "#1b1b1f" });
  b.bar([0.38, 1.04, 0.28], [0.38, 1.04, -0.28], 0.025, { c: "#1b1b1f" });
  b.box(0.62, 0.8, 0, 0.3, 0.2, 0.34, green);
}
export const SEA = WATER_Y;
