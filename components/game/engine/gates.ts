import * as THREE from "three";
import { Builder, LIGHT } from "./builder";
import { TAU, damp } from "./math";

// Inelele de zbor: porți în formă de inel de obiectiv, puse pe drumul dintre scene. Trecerea prin ele dă viteză și baterie.

export interface Gate {
  p: THREE.Vector3;
  yaw: number; // direcția axei
  pitch: number;
  wait: number; // secunde până reapare
  shown: number; // 0..1
}

export const GATE_RADIUS = 4.4;
// x, y, z, direcția (grade), urcarea (grade)
const SPOTS: Array<[number, number, number, number, number]> = [
  [-52, 10, 0, 180, 0], [-104, 12, 0, 180, 0], [-186, 44, -15, 152, 38],
  [-190, 48, -86, 72, -14], [-168, 33, -142, 68, -18], [-84, 27, -214, 20, 8], [-32, 43, -228, 14, 12],
  [92, 45, -200, -34, -14], [170, 31, -138, -44, -10], [246, 16, 10, -96, -4], [168, 11, 170, -150, 0],
  [28, 10, 236, 176, 0], [-122, 12, 194, 146, 2], [-190, 20, 118, 108, 12], [-226, 42, 44, 92, 20],
  [96, 12, 0, 0, 0], [150, 14, 0, 0, 4], [0, 14, 110, -90, 0], [0, 14, -112, 90, 0],
];

export class Gates {
  readonly list: Gate[] = [];
  readonly mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private spin = new THREE.Quaternion();
  private e = new THREE.Euler();
  private x = new THREE.Vector3(1, 0, 0);

  constructor(material: THREE.ShaderMaterial, extra: Array<[number, number, number, number, number]>) {
    const b = new Builder();
    const paper = { c: "#fff1dc", kind: LIGHT, power: 1.7 };
    const torus = (r: number, tube: number) => new THREE.TorusGeometry(r, tube, 8, 64).rotateY(Math.PI / 2);
    b.add(torus(GATE_RADIUS, 0.13), paper);
    b.add(torus(GATE_RADIUS + 0.62, 0.045), { c: "#fff1dc", kind: LIGHT, power: 0.9 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const long = i % 6 === 0;
      const r = GATE_RADIUS + 0.36;
      b.at(0, Math.sin(a) * r, Math.cos(a) * r, () => b.rotate("x", -a, () => b.box(0, -0.03, 0, 0.07, 0.06, long ? 0.5 : 0.26, { c: long ? "#ff4a2b" : "#fff1dc", kind: LIGHT, power: long ? 3 : 1.3 })));
    }
    for (const [x, y, z, yaw, pitch] of [...SPOTS, ...extra]) this.list.push({ p: new THREE.Vector3(x, y, z), yaw: (yaw * Math.PI) / 180, pitch: (pitch * Math.PI) / 180, wait: 0, shown: 1 });
    this.mesh = new THREE.InstancedMesh(b.build(), material, this.list.length);
    this.mesh.frustumCulled = false;
  }

  reset() {
    for (const g of this.list) {
      g.wait = 0;
      g.shown = 1;
    }
  }

  // Întoarce poarta prin care a trecut drona în cadrul ăsta
  update(dt: number, time: number, from: THREE.Vector3, to: THREE.Vector3): Gate | null {
    let passed: Gate | null = null;
    this.list.forEach((g, i) => {
      if (g.wait > 0) g.wait -= dt;
      g.shown = damp(g.shown, g.wait > 0 ? 0 : 1, g.wait > 0 ? 9 : 3, dt);
      const ax = Math.cos(g.yaw) * Math.cos(g.pitch);
      const ay = Math.sin(g.pitch);
      const az = -Math.sin(g.yaw) * Math.cos(g.pitch);
      if (g.wait <= 0) {
        const a = (from.x - g.p.x) * ax + (from.y - g.p.y) * ay + (from.z - g.p.z) * az;
        const b = (to.x - g.p.x) * ax + (to.y - g.p.y) * ay + (to.z - g.p.z) * az;
        if (Math.sign(a) !== Math.sign(b) && Math.abs(a - b) < 12) {
          const t = a / (a - b);
          const x = from.x + (to.x - from.x) * t - g.p.x;
          const y = from.y + (to.y - from.y) * t - g.p.y;
          const z = from.z + (to.z - from.z) * t - g.p.z;
          if (Math.hypot(x, y, z) < GATE_RADIUS + 0.9) {
            g.wait = 24;
            passed = g;
          }
        }
      }
      this.q.setFromEuler(this.e.set(0, g.yaw, g.pitch, "YZX"));
      this.q.multiply(this.spin.setFromAxisAngle(this.x, time * 0.35 + i));
      const s = Math.max(0.0001, g.shown) * (g.wait > 0 ? 1.9 - g.shown * 0.9 : 1);
      this.mesh.setMatrixAt(i, this.m.compose(g.p, this.q, new THREE.Vector3(1, s, s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    return passed;
  }
}
