import * as THREE from "three";
import { Builder, LIGHT } from "./builder";
import type { City } from "./city";
import { Beams, Puffs, crowdGeometry, mist } from "./fx";
import { bake, type Outfit, type Pose } from "./figure";
import type { Painter } from "./ground";
import { rng } from "./math";
import { litMaterial, type Uniforms } from "./shaders";
import { shotInfo, type Light, type ShotId } from "./shots";

// Platoul: uneltele cu care sunt construite scenele de filmat (scenes-*.ts). Personajele sunt de două ori mai mari decât
// în realitate, ca să se vadă bine de la dronă - totul e o machetă.

export interface Shot {
  id: ShotId;
  light: Light;
  focus: THREE.Vector3; // ce trebuie ținut în cadru (se mișcă, la scenele în mișcare)
  size: number; // raza subiectului, pentru chenar
  near: number; // cât de aproape te lasă drona
  far: number; // de la ce distanță începe filmarea
  lift: number; // cu cât stă drona peste subiect, ca să iasă cadrul
  still: { yaw: number; dist: number; lift: number; fov: number; drop: number }; // de unde se face poza din planșă (yaw = direcția spre aparat)
  prepare?: () => () => void; // aduce subiectul în momentul cel mai bun, chiar înainte de poză; întoarce „pune-l la loc”
}

export type V3 = [number, number, number];
export type Spot = { x: number; z: number };
export const S = 2.1; // scara personajelor
export const pick = (id: ShotId) => ({ id, light: shotInfo(id).light as Light });

// Un traseu închis, parcurs după distanță: bicicleta, barca, rulota de pe pod
export function circuit(points: Array<[number, number]>) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, "centripetal");
  path.arcLengthDivisions = points.length * 32;
  const length = path.getLength();
  const q = new THREE.Vector3();
  const n = new THREE.Vector3();
  return {
    length,
    at(s: number) {
      const k = (((s % length) + length) % length) / length;
      path.getPointAt(k, q);
      path.getPointAt((k + 1.2 / length) % 1, n);
      return { x: q.x, z: q.z, yaw: Math.atan2(-(n.z - q.z), n.x - q.x), nx: n.x, nz: n.z };
    },
  };
}

export interface StageUpdate {
  time: number;
  dt: number;
  camera: THREE.Vector3;
}

interface Corner {
  group: THREE.Group;
  x: number;
  z: number;
  reach: number;
}

export class Stage {
  readonly shots: Shot[] = [];
  readonly group = new THREE.Group();
  readonly casts: THREE.Object3D[] = [];
  readonly beams: Beams;
  readonly puffs = new Puffs();
  readonly r = rng(8);
  readonly glow = { value: 0.5 };
  readonly onRoad: THREE.Vector3[] = []; // unde sunt acum vehiculele filmate de pe inel; traficul le face loc
  private bob: THREE.ShaderMaterial;
  private updates: Array<{ run: (u: StageUpdate) => void; at: Corner | null }> = [];
  private resets: Array<() => void> = [];
  private corners: Corner[] = [];
  private corner: Corner | null = null;

  // `city.builder` primește decorurile nemișcate; aici rămân doar piesele care se mișcă
  // `drops` = câte picături își permite cascada
  constructor(readonly city: City, readonly u: Uniforms, readonly lit: THREE.ShaderMaterial, readonly drops: number) {
    this.beams = new Beams(64, u);
    this.group.add(this.beams.mesh);
    this.bob = litMaterial(u, { BOB: "" });
  }
  finish() {
    this.group.add(this.puffs.build(this.u));
    this.corner = null;
  }

  // Tot ce se adaugă de aici încolo ține de locul ăsta: nu se mișcă și nu se desenează când camera e departe
  open(p: Spot | null, reach = 290) {
    if (!p) {
      this.corner = null;
      return;
    }
    const group = new THREE.Group();
    this.group.add(group);
    this.corner = { group, x: p.x, z: p.z, reach };
    this.corners.push(this.corner);
  }
  add(object: THREE.Object3D, casts = false) {
    (this.corner?.group ?? this.group).add(object);
    if (casts) this.casts.push(object);
    return object;
  }
  animate(run: (u: StageUpdate) => void) {
    this.updates.push({ run, at: this.corner });
  }
  onReset(run: () => void) {
    this.resets.push(run);
  }
  reset() {
    for (const run of this.resets) run();
  }
  private warm = 2; // primele cadre mișcă tot, ca nimic să nu rămână în poziția zero
  update(s: StageUpdate) {
    this.glow.value = 0.35 + 0.9 * this.u.uNight.value;
    for (const c of this.corners) c.group.visible = this.warm > 0 || Math.hypot(s.camera.x - c.x, s.camera.y * 0.8, s.camera.z - c.z) < c.reach;
    for (const { run, at } of this.updates) if (!at || at.group.visible) run(s);
    if (this.warm > 0) this.warm--;
    this.beams.commit();
  }

  // ce se pictează pe pământ (curte, alee) și lumina de seară din jurul scenei
  paint(draw: (p: Painter) => void) {
    this.city.paints.push(draw);
  }
  light(p: Spot, radius: number, color: string, inner = 0.1) {
    this.city.glows.push({ x: p.x, z: p.z, r: radius, color, inner });
  }

  // punct din spațiul scenei în lume
  world(p: Spot, turn: number, x: number, y: number, z: number) {
    return new THREE.Vector3(p.x + x * Math.cos(turn) + z * Math.sin(turn), y, p.z - x * Math.sin(turn) + z * Math.cos(turn));
  }
  place(object: THREE.Object3D, p: Spot, turn: number, x: number, y: number, z: number, spin = 0) {
    object.position.copy(this.world(p, turn, x, y, z));
    object.rotation.y = turn + spin;
    this.add(object);
    return object;
  }
  person(b: Builder, x: number, y: number, z: number, turn: number, outfit: Outfit, pose: Pose, scale = S) {
    b.at(x, y, z, () => bake(b, outfit, pose), turn, scale);
  }
  // cineva din echipă, care filmează
  operator(b: Builder, x: number, y: number, z: number, turn: number) {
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
  crowd(count: number, arms: "up" | "down", colors: string[], at: (i: number) => { p: THREE.Vector3; yaw: number; scale: number; energy: number }) {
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
    this.add(mesh, true);
    return mesh;
  }
  // un obiect construit pe loc, care se poate mișca
  prop(draw: (b: Builder) => void, scale = 1, casts = true) {
    const b = new Builder();
    draw(b);
    const mesh = new THREE.Mesh(b.build(), this.lit);
    mesh.scale.setScalar(scale);
    this.add(mesh, casts);
    return mesh;
  }
  fog(p: Spot, turn: number, area: { x: [number, number]; y: [number, number]; z: [number, number] }, count: number, color: string, alpha = 0.05) {
    mist(this.puffs, this.r, (x, y, z) => this.world(p, turn, x, y, z), area, count, color, alpha);
  }
}
