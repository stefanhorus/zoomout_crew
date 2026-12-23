import * as THREE from "three";
import { Builder } from "./builder";
import { ROAD_CAR, ROAD_MID, canalEdge, polar } from "./layout";
import { DEG, TAU, rng } from "./math";
import { car, roadHeight } from "./scenes";
import { litMaterial, type Uniforms } from "./shaders";

// Viața din jur: mașini pe inel și parcate, bărci cu pânze, păsări, baloane cu aer cald

const PAINT = ["#e9e2d5", "#b93a28", "#3f5a78", "#2b2b30", "#c9a24a", "#7d8790", "#d9d2c4", "#4c6b52", "#8a3f33"];

export class Traffic {
  readonly group = new THREE.Group();
  private cars: THREE.InstancedMesh;
  private lanes: Array<{ deg: number; dir: number; speed: number }> = [];
  private boats: THREE.InstancedMesh;
  private birds: THREE.InstancedMesh;
  private balloons: THREE.InstancedMesh;
  private flock: Array<{ r: number; a: number; y: number; s: number }> = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private one = new THREE.Vector3(1.55, 1.55, 1.55);

  constructor(u: Uniforms, lit: THREE.ShaderMaterial) {
    const r = rng(41);
    const cb = new Builder();
    car(cb, "#ffffff");
    const parked: Array<[number, number, number]> = [];
    for (const [rad, off] of [[ROAD_MID, 4.6], [ROAD_MID, -4.6]]) {
      for (let deg = 0; deg < 360; deg += 3.4) {
        const v = polar(deg, rad + off);
        if (r.chance(0.62) || canalEdge(v.x, v.z) < 24 || Math.abs(v.z) < 34) continue;
        parked.push([v.x, v.z, (deg + (off > 0 ? 90 : -90)) * DEG]);
      }
    }
    const moving = 16;
    this.cars = new THREE.InstancedMesh(cb.build(), lit, moving + parked.length);
    for (let i = 0; i < moving; i++) this.lanes.push({ deg: (i / moving) * 360 + r.range(-6, 6), dir: i % 2 ? 1 : -1, speed: i % 2 ? 19 : 17 });
    parked.forEach(([x, z, yaw], i) => this.cars.setMatrixAt(moving + i, this.m.compose(this.p.set(x, 0.04, z), this.q.setFromEuler(this.e.set(0, yaw, 0)), this.one)));
    for (let i = 0; i < moving + parked.length; i++) this.cars.setColorAt(i, new THREE.Color(r.pick(PAINT)));
    this.cars.frustumCulled = false;

    const sail = new Builder();
    sail.box(0, 0, 0, 6.4, 0.9, 2, { c: "#f0e8d8", top: "#b58a60" }, 1.12);
    sail.cyl(0.3, 0.9, 0, 0.09, 9.6, { c: "#d9d2c4" }, 5);
    for (const s of [0.03, -0.03]) {
      const tri: Array<[number, number, number]> = [[0.1, 1.6, s], [-3.2, 1.7, s], [0.2, 10, s]];
      const jib: Array<[number, number, number]> = [[3, 1.4, s], [0.6, 1.6, s], [0.4, 8.6, s]];
      for (const t of [tri, jib]) sail.quad(...((s > 0 ? [t[1], t[0], t[2], t[2]] : [t[0], t[1], t[2], t[2]]) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]]), { c: "#fbf6ec" });
    }
    this.boats = new THREE.InstancedMesh(sail.build(), lit, 6);
    this.boats.frustumCulled = false;

    const wing = new Builder();
    wing.quad([0.25, 0, 0], [-0.3, 0, 0], [-0.35, 0, -1.25], [-0.05, 0, -1.25], { c: "#2b2b30" });
    wing.quad([-0.3, 0, 0], [0.25, 0, 0], [-0.05, 0, 1.25], [-0.35, 0, 1.25], { c: "#2b2b30" });
    wing.quad([0.6, 0.02, 0], [0, 0.02, 0.12], [-0.7, 0.02, 0], [0, 0.02, -0.12], { c: "#1b1b1f" });
    this.birds = new THREE.InstancedMesh(wing.build(), litMaterial(u, { FLAP: "" }, THREE.DoubleSide), 26);
    this.birds.frustumCulled = false;
    for (let i = 0; i < 26; i++) this.flock.push({ r: r.range(20, 34), a: r.range(-0.5, 0.5) + (i % 2 ? Math.PI : 0), y: r.range(-4, 4), s: r.range(0.7, 1.1) });

    const bb = new Builder();
    const n = 16;
    const ring = (y: number, rad: number, i: number): [number, number, number] => [Math.cos(-(i / n) * TAU) * rad, y, Math.sin(-(i / n) * TAU) * rad];
    const shape: Array<[number, number]> = [[-9.4, 1.6], [-7, 3.9], [-3.4, 6.7], [0, 7.8], [3.4, 7], [6, 4.7], [7.6, 1.2]];
    for (let k = 0; k < shape.length - 1; k++) {
      for (let i = 0; i < n; i++) bb.quad(ring(shape[k][0], shape[k][1], i), ring(shape[k][0], shape[k][1], i + 1), ring(shape[k + 1][0], shape[k + 1][1], i + 1), ring(shape[k + 1][0], shape[k + 1][1], i), { c: i % 4 < 2 ? "#ffffff" : "#f4ecdd" });
    }
    bb.cyl(0, 7.5, 0, 1.3, 0.2, { c: "#f4ecdd" }, 12);
    bb.box(0, -14, 0, 2, 1.7, 2, { c: "#8a5f3f" });
    for (const sx of [1, -1]) for (const sz of [1, -1]) bb.bar([sx * 0.9, -12.4, sz * 0.9], [sx * 1.1, -9.3, sz * 1.1], 0.05, { c: "#4e463d" }, 3);
    this.balloons = new THREE.InstancedMesh(bb.build(), lit, 4);
    ["#ff4a2b", "#e2a33c", "#3f7f92", "#ff4a2b"].forEach((c, i) => this.balloons.setColorAt(i, new THREE.Color(c)));
    this.balloons.frustumCulled = false;
    this.group.add(this.cars, this.boats, this.birds, this.balloons);
  }

  update(time: number, dt: number) {
    const { m, q, e, p } = this;
    this.lanes.forEach((l, i) => {
      l.deg = (l.deg + ((l.dir * l.speed * dt) / ROAD_CAR) / DEG + 360) % 360;
      const rad = ROAD_CAR + (l.dir > 0 ? 2.7 : -2.7);
      const v = polar(l.deg, rad);
      const w = polar(l.deg + l.dir * 0.5, rad);
      const y = roadHeight(v.x, v.z);
      e.set(0, Math.atan2(-(w.z - v.z), w.x - v.x), Math.atan2(roadHeight(w.x, w.z) - y, 1.6), "YXZ");
      this.cars.setMatrixAt(i, m.compose(p.set(v.x, y + 0.02, v.z), q.setFromEuler(e), this.one));
    });
    this.cars.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 6; i++) {
      const a = [2.72, 3.55, 4.4, 5.6, 0.3, 1.9][i] + time * 0.0016 * (i % 2 ? 1 : -1);
      const rad = [382, 430, 372, 400, 440, 410][i];
      p.set(Math.cos(a) * rad, -3.3 + Math.sin(time * 0.9 + i) * 0.16, -Math.sin(a) * rad);
      e.set(Math.sin(time * 0.6 + i) * 0.05, a + Math.PI / 2, 0.02, "YXZ");
      this.boats.setMatrixAt(i, m.compose(p, q.setFromEuler(e), new THREE.Vector3(1.5, 1.5, 1.5)));
    }
    this.boats.instanceMatrix.needsUpdate = true;
    const cx = 60 + Math.sin(time * 0.05) * 60;
    const cz = -40 + Math.cos(time * 0.04) * 70;
    this.flock.forEach((b, i) => {
      const a = b.a + time * 0.34;
      p.set(cx + Math.cos(a) * b.r, 76 + b.y + Math.sin(time * 0.5 + i) * 2, cz + Math.sin(a) * b.r);
      e.set(0.35, -a - Math.PI / 2, 0, "YXZ");
      this.birds.setMatrixAt(i, m.compose(p, q.setFromEuler(e), new THREE.Vector3(b.s, b.s, b.s)));
    });
    this.birds.instanceMatrix.needsUpdate = true;
    const at = [[-330, 104, -170], [-392, 74, 96], [120, 128, -380], [-60, 96, 372]];
    at.forEach(([x, y, z], i) => {
      p.set(x + Math.sin(time * 0.03 + i) * 14, y + Math.sin(time * 0.16 + i * 2) * 4, z + Math.cos(time * 0.028 + i) * 14);
      e.set(Math.sin(time * 0.3 + i) * 0.03, time * 0.03 + i, 0);
      this.balloons.setMatrixAt(i, m.compose(p, q.setFromEuler(e), new THREE.Vector3(1.6, 1.6, 1.6)));
    });
    this.balloons.instanceMatrix.needsUpdate = true;
  }
}
