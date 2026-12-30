import * as THREE from "three";
import { materialOf } from "./materials";
import { TAU, clamp } from "./math";

// Construiește modelele din forme simple, toate adunate într-o singură geometrie (un singur desen pe cadru).
// Fiecare vârf are culoare și `fx` = (u, v, sămânță, tip + material) - tipurile sunt explicate în shaders.ts, iar materialul
// (cărămidă, țiglă, lemn...) se alege după culoare, în materials.ts.

export const PLAIN = 0;
export const WINDOWS = 1;
export const GLASS = 2;
export const NIGHT_LIGHT = 3;
export const LIGHT = 4;
export const LEAVES = 5;
export const PAINTED = 6;
export const CHROME = 7;

export interface Look {
  c: string; // culoarea
  top?: string; // culoarea feței de sus
  kind?: number;
  power?: number; // pentru lumini
  dark?: number; // 0..1, cât de umbrit e (colțuri, dedesubturi)
  seed?: number;
}

type V3 = [number, number, number];
const cache = new Map<string, THREE.Color>();
const names = new Map<THREE.Color, string>();
const rgb = (hex: string) => {
  let color = cache.get(hex);
  if (!color) {
    cache.set(hex, (color = new THREE.Color(hex)));
    names.set(color, hex);
  }
  return color;
};
// tipul feței, cu materialul ei în partea zecimală (vezi LIT_FRAGMENT); 15 = vopsea lustruită
const typed = (kind: number, color: THREE.Color, up: number, shiny: boolean) => {
  if (kind === PLAIN && shiny) return kind + 16 / 32;
  return kind === PLAIN || kind === WINDOWS ? kind + (materialOf(names.get(color) ?? "", up) + 1) / 32 : kind;
};

export class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private fx: number[] = [];
  private m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  shiny = false; // cât e pornit, fețele simple sunt vopsea lustruită: caroserii, bărci, drona
  private t = new THREE.Matrix4();
  private va = new THREE.Vector3();
  private vb = new THREE.Vector3();
  private vc = new THREE.Vector3();
  private e1 = new THREE.Vector3();
  private e2 = new THREE.Vector3();

  get triangles() {
    return this.pos.length / 9;
  }
  get matrix() {
    return this.m;
  }
  push() {
    this.stack.push(this.m.clone());
    return this;
  }
  pop() {
    this.m = this.stack.pop() ?? new THREE.Matrix4();
    return this;
  }
  // Desenează ceva mutat / rotit, apoi revine la poziția de dinainte
  at(x: number, y: number, z: number, draw: () => void, turn = 0, scale = 1) {
    this.push();
    this.m.multiply(this.t.makeTranslation(x, y, z));
    if (turn) this.m.multiply(this.t.makeRotationY(turn));
    if (scale !== 1) this.m.multiply(this.t.makeScale(scale, scale, scale));
    draw();
    this.pop();
  }
  rotate(axis: "x" | "y" | "z", angle: number, draw: () => void) {
    this.push();
    this.m.multiply(axis === "x" ? this.t.makeRotationX(angle) : axis === "y" ? this.t.makeRotationY(angle) : this.t.makeRotationZ(angle));
    draw();
    this.pop();
  }

  tri(a: V3, b: V3, c: V3, color: THREE.Color, f: [number, number, number, number, number, number, number, number]) {
    const { va, vb, vc, e1, e2 } = this;
    va.set(...a).applyMatrix4(this.m);
    vb.set(...b).applyMatrix4(this.m);
    vc.set(...c).applyMatrix4(this.m);
    const n = e1.subVectors(vb, va).cross(e2.subVectors(vc, va)).normalize();
    this.pos.push(va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z);
    for (let i = 0; i < 3; i++) {
      this.nor.push(n.x, n.y, n.z);
      this.col.push(color.r, color.g, color.b);
    }
    const [u0, v0, u1, v1, u2, v2, seed, kind] = f;
    const w = typed(kind, color, n.y, this.shiny);
    this.fx.push(u0, v0, seed, w, u1, v1, seed, w, u2, v2, seed, w);
  }
  // Patrulater a-b-c-d în sens invers acelor de ceasornic; u/v merg de la a (0,0) la c (u,v)
  quad(a: V3, b: V3, c: V3, d: V3, look: Look, u = 0, v = 0) {
    const kind = look.kind ?? PLAIN;
    const color = rgb(look.c);
    const seed = look.seed ?? 0;
    if (kind === PAINTED) {
      // u, v = colțul de pornire; suprafața e cartografiată în metri
      const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
      this.tri(a, b, c, color, [u, v, u + w, v, u + w, v + h, look.power ?? 1, kind]);
      this.tri(a, c, d, color, [u, v, u + w, v + h, u, v + h, look.power ?? 1, kind]);
      return;
    }
    if (kind === WINDOWS || kind === GLASS) {
      this.tri(a, b, c, color, [0, 0, u, 0, u, v, seed, kind]);
      this.tri(a, c, d, color, [0, 0, u, v, 0, v, seed, kind]);
      return;
    }
    const x = kind === PLAIN ? look.dark ?? 0 : kind === LEAVES ? 1 - (look.dark ?? 0) : look.power ?? 1;
    this.tri(a, b, c, color, [x, 0, x, 0, x, 0, seed, kind]);
    this.tri(a, c, d, color, [x, 0, x, 0, x, 0, seed, kind]);
  }

  // Volum pe un contur (puncte x,z în sens invers acelor de ceasornic văzut de sus), de la y0 la y1; `taper` = cât se
  // îngustează spre vârf
  prism(points: Array<[number, number]>, y0: number, y1: number, look: Look, taper = 1, cap = true) {
    const n = points.length;
    const h = y1 - y0;
    const cx = points.reduce((s, p) => s + p[0], 0) / n;
    const cz = points.reduce((s, p) => s + p[1], 0) / n;
    const up = points.map(([x, z]): [number, number] => [cx + (x - cx) * taper, cz + (z - cz) * taper]);
    const wall = look.kind === WINDOWS || look.kind === GLASS;
    const cell = look.kind === GLASS ? [2.7, 3.5] : [3.1, 3.2];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [ax, az] = points[i];
      const [bx, bz] = points[j];
      const len = Math.hypot(bx - ax, bz - az);
      const u = wall ? Math.max(1, Math.round(len / cell[0])) * cell[0] : len;
      const v = wall ? Math.max(1, Math.round(h / cell[1])) * cell[1] : h;
      const l = wall ? { ...look, seed: (look.seed ?? 0) + i * 0.37 } : look;
      if (taper === 0) {
        const x = look.kind === LEAVES ? 1 - (look.dark ?? 0) : look.kind ? look.power ?? 1 : look.dark ?? 0;
        this.tri([ax, y0, az], [bx, y0, bz], [cx, y1, cz], rgb(look.c), [x, 0, x, 0, x, 0, 0, look.kind ?? 0]);
      } else this.quad([ax, y0, az], [bx, y0, bz], [up[j][0], y1, up[j][1]], [up[i][0], y1, up[i][1]], l, u, v);
    }
    if (cap && taper !== 0) {
      const top: Look = { c: look.top ?? look.c, kind: wall ? PLAIN : look.kind, power: look.power, dark: wall ? 0 : look.dark };
      const x = top.kind === LEAVES ? 1 - (top.dark ?? 0) : top.kind ? top.power ?? 1 : top.dark ?? 0;
      for (let i = 1; i < n - 1; i++) {
        this.tri([up[0][0], y1, up[0][1]], [up[i][0], y1, up[i][1]], [up[i + 1][0], y1, up[i + 1][1]], rgb(top.c), [x, 0, x, 0, x, 0, 0, top.kind ?? 0]);
      }
    }
    // dedesubtul, la ce stă în aer (streșini, copertine, terase)
    if (cap && y0 > 0.9 && !look.kind) {
      for (let i = 1; i < n - 1; i++) this.tri([points[0][0], y0, points[0][1]], [points[i + 1][0], y0, points[i + 1][1]], [points[i][0], y0, points[i][1]], rgb(look.c), [0.45, 0, 0.45, 0, 0.45, 0, 0, PLAIN]);
    }
  }
  // Cutie așezată cu baza la y, centrată pe x/z
  box(x: number, y: number, z: number, w: number, h: number, d: number, look: Look, taper = 1) {
    const a = w / 2;
    const b = d / 2;
    this.prism([[x - a, z + b], [x + a, z + b], [x + a, z - b], [x - a, z - b]], y, y + h, look, taper);
  }
  cyl(x: number, y: number, z: number, r: number, h: number, look: Look, seg = 12, taper = 1, spin = 0) {
    const points = Array.from({ length: seg }, (_, i): [number, number] => {
      const a = spin - (i / seg) * TAU;
      return [x + Math.cos(a) * r, z + Math.sin(a) * r];
    });
    this.prism(points, y, y + h, look, taper);
  }
  // Cilindru culcat între două puncte (brațe, bare, cabluri)
  bar(a: V3, b: V3, r: number, look: Look, seg = 5, r2 = r) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const length = from.distanceTo(to);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    this.push();
    this.m.multiply(new THREE.Matrix4().compose(from, q, new THREE.Vector3(1, 1, 1)));
    this.cyl(0, 0, 0, r, length, look, seg, r2 / r);
    this.pop();
  }
  // Casă: pereți + acoperiș în două ape, cu streașină
  gable(w: number, h: number, d: number, rise: number, wall: Look, roof: Look, eave = 0.5) {
    const a = w / 2;
    const b = d / 2;
    this.box(0, 0, 0, w, h, d, wall);
    const cw: Look = { c: wall.c };
    // timpanele
    const wc = rgb(cw.c);
    this.tri([-a, h, b], [a, h, b], [0, h + rise, b], wc, [0, 0, 0, 0, 0, 0, 0, 0]);
    this.tri([a, h, -b], [-a, h, -b], [0, h + rise, -b], wc, [0, 0, 0, 0, 0, 0, 0, 0]);
    const k = rise / a;
    const ex = a + eave;
    const ey = h - eave * k;
    const ez = b + eave;
    const t = 0.35;
    // apele acoperișului, cu grosime
    this.quad([ex, ey + t, ez], [ex, ey + t, -ez], [0, h + rise + t, -ez], [0, h + rise + t, ez], roof);
    this.quad([-ex, ey + t, -ez], [-ex, ey + t, ez], [0, h + rise + t, ez], [0, h + rise + t, -ez], roof);
    const under: Look = { c: roof.c, dark: 0.55 };
    this.quad([ex, ey, -ez], [ex, ey, ez], [0, h + rise, ez], [0, h + rise, -ez], under);
    this.quad([-ex, ey, ez], [-ex, ey, -ez], [0, h + rise, -ez], [0, h + rise, ez], under);
    for (const s of [1, -1]) {
      const z = ez * s;
      const e1: V3[] = [[ex, ey, z], [ex, ey + t, z], [0, h + rise + t, z], [0, h + rise, z]];
      const e2: V3[] = [[-ex, ey, z], [0, h + rise, z], [0, h + rise + t, z], [-ex, ey + t, z]];
      for (const q of [e1, e2]) this.quad(...((s > 0 ? q : [q[3], q[2], q[1], q[0]]) as [V3, V3, V3, V3]), roof);
    }
    this.quad([ex, ey, ez], [ex, ey, -ez], [ex, ey + t, -ez], [ex, ey + t, ez], roof);
    this.quad([-ex, ey, -ez], [-ex, ey, ez], [-ex, ey + t, ez], [-ex, ey + t, -ez], roof);
  }
  // Sferă turtită din fațete
  ball(x: number, y: number, z: number, r: number, look: Look, seg = 8, rings = 5, squash = 1) {
    const at = (i: number, j: number): V3 => {
      const phi = (j / rings) * Math.PI;
      const a = -(i / seg) * TAU;
      return [x + Math.sin(phi) * Math.cos(a) * r, y + Math.cos(phi) * r * squash, z + Math.sin(phi) * Math.sin(a) * r];
    };
    const color = rgb(look.c);
    const kind = look.kind ?? PLAIN;
    const shadeAt = (j: number) => (kind === PLAIN ? look.dark ?? 0 : kind === LEAVES ? 1 - (look.dark ?? 0) - (j / rings) * 0.45 : look.power ?? 1);
    for (let j = 0; j < rings; j++) {
      const s0 = shadeAt(j);
      const s1 = shadeAt(j + 1);
      for (let i = 0; i < seg; i++) {
        const p = at(i, j);
        const q = at(i + 1, j);
        const s = at(i, j + 1);
        const t = at(i + 1, j + 1);
        if (j < rings - 1) this.tri(s, t, q, color, [s1, 0, s1, 0, s0, 0, 0, kind]);
        if (j > 0) this.tri(s, q, p, color, [s1, 0, s0, 0, s0, 0, 0, kind]);
      }
    }
  }
  // Coroană de copac: sferă neregulată cu normale rotunde, ca lumina să curgă lin peste ea
  crown(x: number, y: number, z: number, r: number, dark = 0, squash = 1, seg = 9, rings = 6) {
    const color = rgb("#ffffff");
    const point = (i: number, j: number) => {
      const phi = (j / rings) * Math.PI;
      const a = -((i % seg) / seg) * TAU + (j % 2) * 0.3;
      const k = r * (1 + 0.13 * Math.sin(a * 3 + j * 1.7) * Math.sin(phi));
      return new THREE.Vector3(Math.sin(phi) * Math.cos(a) * k, Math.cos(phi) * r * squash, Math.sin(phi) * Math.sin(a) * k);
    };
    const put = (v: THREE.Vector3) => {
      const h = v.y / (r * squash);
      const n = v.clone().normalize();
      this.va.set(x + v.x, y + v.y, z + v.z).applyMatrix4(this.m);
      this.pos.push(this.va.x, this.va.y, this.va.z);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(color.r, color.g, color.b);
      this.fx.push(clamp(0.74 + h * 0.36 - dark, 0.2, 1.1), 0, 0, LEAVES);
    };
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < seg; i++) {
        const p = point(i, j);
        const q = point(i + 1, j);
        const s = point(i, j + 1);
        const t = point(i + 1, j + 1);
        if (j < rings - 1) [s, t, q].forEach(put);
        if (j > 0) [s, q, p].forEach(put);
      }
    }
  }
  // Adaugă o geometrie three.js cu normalele ei (forme rotunde, netede); `own` = are deja culorile ei
  add(geometry: THREE.BufferGeometry, look: Look, own = false) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const c = own ? g.getAttribute("color") : null;
    const f = own ? g.getAttribute("fx") : null;
    const normal = new THREE.Matrix3().getNormalMatrix(this.m);
    const color = rgb(look.c);
    const kind = look.kind ?? PLAIN;
    const x = kind === PLAIN ? look.dark ?? 0 : look.power ?? 1;
    for (let i = 0; i < p.count; i++) {
      this.va.fromBufferAttribute(p, i).applyMatrix4(this.m);
      this.vb.fromBufferAttribute(n, i).applyMatrix3(normal).normalize();
      this.pos.push(this.va.x, this.va.y, this.va.z);
      this.nor.push(this.vb.x, this.vb.y, this.vb.z);
      if (c && f) {
        this.col.push(c.getX(i), c.getY(i), c.getZ(i));
        this.fx.push(f.getX(i), f.getY(i), f.getZ(i), f.getW(i));
      } else {
        this.col.push(color.r, color.g, color.b);
        this.fx.push(x, 0, 0, typed(kind, color, 0, this.shiny));
      }
    }
  }

  // Același model, tăiat în pătrate de `size` metri: ce nu e în cadru nu se mai desenează
  chunks(size: number): THREE.BufferGeometry[] {
    const cells = new Map<string, Builder>();
    for (let i = 0; i < this.pos.length; i += 9) {
      const x = (this.pos[i] + this.pos[i + 3] + this.pos[i + 6]) / 3;
      const z = (this.pos[i + 2] + this.pos[i + 5] + this.pos[i + 8]) / 3;
      const key = `${Math.floor(x / size)},${Math.floor(z / size)}`;
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = new Builder()));
      for (let k = 0; k < 9; k++) {
        cell.pos.push(this.pos[i + k]);
        cell.nor.push(this.nor[i + k]);
        cell.col.push(this.col[i + k]);
      }
      const f = (i / 3) * 4;
      for (let k = 0; k < 12; k++) cell.fx.push(this.fx[f + k]);
    }
    return [...cells.values()].map((c) => c.build());
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("fx", new THREE.Float32BufferAttribute(this.fx, 4));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// Puncte luminoase (felinare, faruri): poziție, culoare, mărime, putere, tip (vezi LAMP_VERTEX)
export class Lamps {
  private pos: number[] = [];
  private col: number[] = [];
  private lamp: number[] = [];
  get count() {
    return this.pos.length / 3;
  }
  add(x: number, y: number, z: number, color: string, size = 1.2, power = 1, kind = 0) {
    const c = rgb(color);
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
    this.lamp.push(size, power, kind);
    return this.count - 1;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("lamp", new THREE.Float32BufferAttribute(this.lamp, 3));
    g.computeBoundingSphere();
    return g;
  }
}
