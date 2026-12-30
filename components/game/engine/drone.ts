import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Builder, LIGHT } from "./builder";
import { surface, type Solids } from "./collide";
import { SHORE } from "./layout";
import { TAU, clamp, damp, lerp, smooth, wrapAngle } from "./math";

// Drona: modelul (camera e ochiul roșu din logo și se uită la subiect) și zborul arcade.
// Direcția înainte e +X; yaw crește spre stânga.

export interface Controls {
  forward: number; // -1..1
  turn: number; // -1 dreapta .. 1 stânga
  lift: number; // -1..1
  strafe: number; // -1 stânga .. 1 dreapta (doar pe manetă / stick-ul drept)
}

export const RADIUS = 1.5; // cât loc ocupă în aer
const MAX_SPEED = 31;
const BOOST_SPEED = 47;
const CLIMB = 17;
const CEILING = 150;
const LIMIT = SHORE + 92; // de aici semnalul se pierde

export interface FlightAssist {
  // unde e subiectul filmat acum; drona se orientează singură spre el, iar stânga/dreapta o plimbă în jurul lui
  target: THREE.Vector3 | null;
  strength: number; // 0..1
  rolling: boolean; // cât se filmează, stânga/dreapta ocolesc subiectul; până atunci doar te ajută să mergi spre el
  height: number; // înălțimea la care iese cadrul
  near: number;
  carry: THREE.Vector3; // viteza subiectului: drona merge odată cu el
  descend: number | null; // spre ce înălțime coboară singură când se apropie de ținta următoare
  gate: THREE.Vector3 | null; // inelul din față: drona se aliniază ușor cu mijlocul lui
  home: THREE.Vector3 | null; // ținta următoare, dacă e aproape: fără comandă de viraj, drona se îndreaptă ușor spre ea
}

export interface Impact {
  speed: number;
}

export class Drone {
  readonly group = new THREE.Group(); // poziție + yaw
  private tilt = new THREE.Group();
  private gimbal = new THREE.Group();
  private props: THREE.Mesh[] = [];
  private propMat: THREE.ShaderMaterial;
  private battery: THREE.Mesh[] = [];
  readonly position = new THREE.Vector3(0, 6, 0);
  readonly velocity = new THREE.Vector3();
  yaw = Math.PI;
  yawRate = 0;
  boost = 0; // secunde rămase
  speed = 0;
  private pitch = 0;
  private roll = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  private wobble = 0;
  impact: Impact | null = null;
  signal = 1; // scade când ieși de pe insulă
  tune = 1; // motoare mai bune = mai rapidă

  constructor(material: THREE.ShaderMaterial) {
    const b = new Builder();
    b.shiny = true;
    const paper = { c: "#f0eae0" };
    const ink = { c: "#1e1e22" };
    const round = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r);
    b.at(0, 0.06, 0, () => b.add(round(1.62, 0.34, 0.68, 0.15), paper));
    b.at(0.02, -0.12, 0, () => b.add(round(1.5, 0.24, 0.6, 0.1), ink));
    b.at(-0.14, 0.25, 0, () => b.add(round(0.92, 0.12, 0.44, 0.05), ink));
    b.at(0.79, 0.08, 0, () => {
      for (const z of [0.17, -0.17]) b.box(0, 0, z, 0.06, 0.1, 0.13, { c: "#0d0d0f" });
    });
    b.box(-0.82, 0.02, 0, 0.04, 0.07, 0.34, { c: "#ff4a2b", kind: LIGHT, power: 3 });
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        const end: [number, number, number] = [sx * 1.02, 0.12, sz * 1.06];
        b.bar([sx * 0.42, 0.02, sz * 0.24], end, 0.105, ink, 7, 0.07);
        b.cyl(end[0], 0.02, end[2], 0.135, 0.26, ink, 12);
        b.cyl(end[0], 0.28, end[2], 0.07, 0.05, { c: "#c9c0b0" }, 8);
        b.bar([end[0], 0.02, end[2]], [end[0] + sx * 0.05, -0.36, end[2]], 0.045, ink, 5, 0.03);
        // luminile de navigație: albe în față, roșii în spate
        b.box(end[0] + sx * 0.07, 0.05, end[2] + sz * 0.07, 0.09, 0.07, 0.09, { c: sx > 0 ? "#fff3dc" : "#ff3a1e", kind: LIGHT, power: sx > 0 ? 3.4 : 4.2 });
      }
    }
    const body = new THREE.Mesh(b.build(), material);
    this.tilt.add(body);

    // cele patru leduri ale bateriei
    for (let i = 0; i < 4; i++) {
      const led = new Builder();
      led.box(-0.44 + i * 0.13, 0.31, 0.1, 0.07, 0.02, 0.05, { c: "#ffb27a", kind: LIGHT, power: 3 });
      const mesh = new THREE.Mesh(led.build(), material);
      this.battery.push(mesh);
      this.tilt.add(mesh);
    }

    // camera: ochiul
    const eye = new Builder();
    eye.shiny = true;
    eye.add(round(0.36, 0.34, 0.4, 0.1), { c: "#2a2a30" });
    eye.rotate("z", -Math.PI / 2, () => {
      eye.add(new THREE.CylinderGeometry(0.155, 0.165, 0.14, 24).translate(0, 0.22, 0), { c: "#0f0f12" });
      eye.add(new THREE.TorusGeometry(0.135, 0.016, 8, 28).rotateX(Math.PI / 2).translate(0, 0.29, 0), { c: "#e9e3d6" });
      eye.add(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 20).translate(0, 0.292, 0), { c: "#ff4a2b", kind: LIGHT, power: 3.2 });
    });
    this.gimbal.add(new THREE.Mesh(eye.build(), material));
    this.gimbal.position.set(0.62, -0.42, 0);
    this.tilt.add(this.gimbal);

    this.propMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { spin: { value: 0 }, light: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv;
        uniform float spin;
        uniform vec3 light;
        void main() {
          float r = length(vUv) * 2.;
          float a = atan(vUv.y, vUv.x);
          float s = pow(abs(cos(a - spin)), 5.) + .45 * pow(abs(cos(a - spin * .73 + 1.1)), 9.);
          float edge = smoothstep(1., .94, r) * smoothstep(.08, .2, r);
          float tip = smoothstep(.86, .92, r);
          vec3 c = mix(vec3(.09, .09, .1), vec3(1., .29, .17), tip) * light;
          gl_FragColor = vec4(c, edge * (.16 + s * .34 + tip * .22));
        }`,
    });
    const disc = new THREE.PlaneGeometry(1.42, 1.42).rotateX(-Math.PI / 2);
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        const prop = new THREE.Mesh(disc, this.propMat);
        prop.position.set(sx * 1.02, 0.34, sz * 1.06);
        prop.renderOrder = 6;
        this.props.push(prop);
        this.tilt.add(prop);
      }
    }
    this.group.add(this.tilt);
  }

  get forward() {
    return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  reset(x: number, y: number, z: number, yaw: number) {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.yawRate = this.boost = this.speed = this.pitch = this.roll = 0;
    this.impact = null;
  }

  fly(dt: number, c: Controls, assist: FlightAssist, solids: Solids) {
    const p = this.position;
    const v = this.velocity;
    const k = assist.target ? assist.strength : 0;
    this.boost = Math.max(0, this.boost - dt);

    // orientarea: din comenzi, iar în timpul filmării singură spre subiect
    let wanted = c.turn * 2.05 * (1 - 0.2 * clamp(this.speed / MAX_SPEED));
    let distance = 1e9;
    if (assist.target) {
      const dx = assist.target.x - p.x;
      const dz = assist.target.z - p.z;
      distance = Math.hypot(dx, dz);
      const off = wrapAngle(Math.atan2(-dz, dx) - this.yaw);
      // cât doar te apropii, poți oricând să virezi în altă parte
      wanted = lerp(wanted, clamp(off * 4.2, -2.4, 2.4), assist.rolling ? k * 0.94 : Math.abs(c.turn) < 0.15 ? k * 0.8 : 0);
    }
    if (assist.home && Math.abs(c.turn) < 0.1 && c.forward > 0.3) {
      const off = wrapAngle(Math.atan2(-(assist.home.z - p.z), assist.home.x - p.x) - this.yaw);
      if (Math.abs(off) < 1.15) wanted += clamp(off * 1.6, -0.85, 0.85) * (1 - k);
    }
    this.yawRate = damp(this.yawRate, wanted, 9, dt);
    this.yaw = wrapAngle(this.yaw + this.yawRate * dt);

    // viteza dorită
    const top = (this.boost > 0 ? BOOST_SPEED : MAX_SPEED) * this.tune;
    const fx = Math.cos(this.yaw);
    const fz = -Math.sin(this.yaw);
    let ahead = (c.forward > 0 ? c.forward : c.forward * 0.62) * top;
    if (this.boost > 0 && c.forward >= 0) ahead = Math.max(ahead, BOOST_SPEED * 0.8);
    let side = c.strafe * MAX_SPEED * 0.7;
    if (k > 0) {
      // în jurul subiectului: stânga/dreapta devin orbită, iar drona nu intră în el
      if (assist.rolling) side = lerp(side, side - c.turn * MAX_SPEED * 0.66, k);
      ahead *= lerp(1, ahead < 0 ? 0.95 : clamp((distance - assist.near) / 14, 0, 0.72), k);
      if (distance < assist.near && c.forward >= 0) ahead -= (assist.near - distance) * 2.2 * k;
    }
    let wx = fx * ahead + -fz * side;
    let wz = fz * ahead + fx * side;
    if (k > 0) {
      wx += assist.carry.x * k;
      wz += assist.carry.z * k;
    }
    let wy = c.lift * CLIMB * this.tune;

    // înălțimea se reglează singură dacă nu dai tu comandă: spre cadru, spre inelul din față sau în jos, spre țintă
    if (Math.abs(c.lift) < 0.1) {
      if (k > 0) wy += clamp((assist.height - p.y) * 1.7, -CLIMB, CLIMB) * k;
      else if (assist.gate) wy += clamp((assist.gate.y - p.y) * 2.1, -14, 14);
      else if (assist.descend !== null && p.y > assist.descend + 3) wy -= clamp((p.y - assist.descend) * 0.5, 0, 13);
    }
    if (assist.gate && k < 0.2) {
      // și puțin în lateral, cât să nu ratezi la mustață
      const lateral = (assist.gate.x - p.x) * -fz + (assist.gate.z - p.z) * fx;
      const push = clamp(lateral * 1.1, -6, 6) * clamp(c.forward);
      wx += -fz * push;
      wz += fx * push;
    }

    // evitarea obstacolelor: urcă singură peste ce e în față (ca senzorii unei drone adevărate). Se uită și încotro vrei
    // să mergi, nu doar încotro merge, ca să nu rămână lipită de un zid
    const gx = v.x * 0.6 + wx * 0.4;
    const gz = v.z * 0.6 + wz * 0.4;
    if (Math.hypot(gx, gz) > 3) {
      let need = -1e9;
      for (const t of [0.3, 0.6, 0.95]) need = Math.max(need, solids.topAt(p.x + gx * t, p.z + gz * t, 1.1, p.y + 0.4) + 2.4);
      const gap = need - p.y;
      if (gap > 0) {
        const steep = clamp(gap / 26);
        if (c.lift > -0.4) wy = Math.max(wy, clamp(gap * 2.6, 0, CLIMB * 1.5));
        const brake = 1 - 0.72 * smooth(0.12, 0.75, steep);
        wx *= brake;
        wz *= brake;
      }
    }
    if (wy > 0) {
      const room = solids.roofAt(p.x + v.x * 0.25, p.z + v.z * 0.25, 1.4, p.y) - RADIUS - 0.6 - p.y;
      if (room < 8) wy = Math.min(wy, Math.max(0, room * 2.2));
    }
    const floor = surface(p.x, p.z) + 1.7;
    if (p.y < floor + 2.2 && wy < 0) wy *= clamp((p.y - floor) / 2.2);
    if (p.y > CEILING - 12 && wy > 0) wy *= clamp((CEILING - p.y) / 12);

    // marginea lumii: vântul te împinge înapoi, iar imaginea pierde semnalul
    const r = Math.hypot(p.x, p.z);
    const out = clamp((r - SHORE - 44) / (LIMIT - SHORE - 44));
    this.signal = damp(this.signal, 1 - out, 5, dt);
    if (out > 0) {
      const push = out * out * 58;
      wx -= (p.x / r) * push;
      wz -= (p.z / r) * push;
    }

    const grip = this.boost > 0 ? 3.4 : 2.7;
    v.x = damp(v.x, wx, grip, dt);
    v.z = damp(v.z, wz, grip, dt);
    v.y = damp(v.y, wy, 4.2, dt);
    p.addScaledVector(v, dt);
    this.collide(solids);

    // înclinarea: din accelerație și viteză
    this.speed = Math.hypot(v.x, v.z);
    const along = v.x * fx + v.z * fz;
    const across = v.x * -fz + v.z * fx;
    this.pitch = damp(this.pitch, clamp(-along / 62 - (ahead - along) / 95, -0.62, 0.5), 7, dt);
    this.roll = damp(this.roll, clamp(across / 46 - this.yawRate * 0.2 * clamp(this.speed / 16), -0.68, 0.68), 7, dt);
  }

  private collide(solids: Solids) {
    const p = this.position;
    const v = this.velocity;
    const hit = (nx: number, ny: number, nz: number, depth: number) => {
      p.x += nx * depth;
      p.y += ny * depth;
      p.z += nz * depth;
      const into = -(v.x * nx + v.y * ny + v.z * nz);
      if (into > 0) {
        const bounce = into > 9 ? 1.5 : 1;
        v.x += nx * into * bounce;
        v.y += ny * into * bounce;
        v.z += nz * into * bounce;
        if (into > 9 && (!this.impact || this.impact.speed < into)) this.impact = { speed: into };
      }
    };
    const floor = surface(p.x, p.z) + 1.35;
    if (p.y < floor) hit(0, 1, 0, floor - p.y);
    for (const s of solids.near(p.x, p.z)) {
      if (p.y > s.y1 + RADIUS || p.y < s.y0 - RADIUS) continue;
      const dx = p.x - s.x;
      const dz = p.z - s.z;
      if (s.hd) {
        const lx = dx * s.cos - dz * s.sin;
        const lz = dx * s.sin + dz * s.cos;
        const qx = clamp(lx, -s.hw, s.hw);
        const qz = clamp(lz, -s.hd, s.hd);
        const ox = lx - qx;
        const oz = lz - qz;
        const d = Math.hypot(ox, oz);
        if (d > RADIUS) continue;
        const up = s.y1 + RADIUS - p.y;
        const down = p.y - s.y0 + RADIUS; // pe sub poduri și pasarele
        if (s.y0 > 0 && p.y < s.y0 && down < 2.6) {
          hit(0, -1, 0, down);
          continue;
        }
        if (d < 1e-4) {
          // în interior: ieși pe cea mai scurtă cale
          const ex = s.hw - Math.abs(lx) + RADIUS;
          const ez = s.hd - Math.abs(lz) + RADIUS;
          if (up < ex && up < ez) hit(0, 1, 0, up);
          else if (ex < ez) this.push(s.cos, s.sin, Math.sign(lx) || 1, 0, ex, hit);
          else this.push(s.cos, s.sin, 0, Math.sign(lz) || 1, ez, hit);
        } else if (p.y > s.y1) {
          if (up < RADIUS - d) hit(0, 1, 0, up);
          else if (d < RADIUS * 0.6) hit(0, 1, 0, Math.min(up, 0.4));
        } else this.push(s.cos, s.sin, ox / d, oz / d, RADIUS - d, hit);
      } else {
        const d = Math.hypot(dx, dz) || 1e-4;
        const deep = s.hw + RADIUS - d;
        if (deep <= 0) continue;
        const up = s.y1 + RADIUS - p.y;
        if (up < deep) hit(0, 1, 0, up);
        else hit(dx / d, 0, dz / d, deep);
      }
    }
    for (const h of solids.hoops) {
      const ax = Math.cos(h.turn);
      const az = -Math.sin(h.turn);
      const dx = p.x - h.x;
      const dy = p.y - h.y;
      const dz = p.z - h.z;
      const s = dx * ax + dz * az;
      const lateral = dx * -az + dz * ax;
      const rho = Math.hypot(lateral, dy) || 1e-4;
      const over = h.depth / 2 + RADIUS - Math.abs(s);
      if (over <= 0 || rho < h.inner - RADIUS || rho > h.outer + RADIUS) continue;
      const inward = rho - (h.inner - RADIUS);
      const outward = h.outer + RADIUS - rho;
      const lx = (lateral / rho) * -az;
      const lz = (lateral / rho) * ax;
      const ly = dy / rho;
      if (over < inward && over < outward) hit(ax * Math.sign(s), 0, az * Math.sign(s), over);
      else if (inward < outward) hit(-lx, -ly, -lz, inward);
      else hit(lx, ly, lz, outward);
    }
  }
  private push(cos: number, sin: number, lx: number, lz: number, depth: number, hit: (x: number, y: number, z: number, d: number) => void) {
    hit(lx * cos + lz * sin, 0, -lx * sin + lz * cos, depth);
  }

  // Poziționarea modelului; `look` = punctul la care se uită camera
  pose(dt: number, time: number, look: THREE.Vector3 | null, charge: number, light: THREE.Color) {
    const hover = Math.sin(time * 1.7) * 0.05 + Math.sin(time * 2.9 + 1) * 0.03;
    this.wobble = damp(this.wobble, 0, 3, dt);
    this.group.position.copy(this.position);
    this.group.position.y += hover;
    this.group.rotation.y = this.yaw;
    this.tilt.rotation.set(-this.roll + Math.sin(time * 41) * this.wobble * 0.2, 0, this.pitch + Math.sin(time * 1.3) * 0.012 + Math.cos(time * 37) * this.wobble * 0.16);
    let yaw = 0;
    let pitch = -0.12;
    if (look) {
      const d = look.clone().sub(this.position);
      yaw = clamp(wrapAngle(Math.atan2(-d.z, d.x) - this.yaw), -1.5, 1.5);
      pitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -1.4, 0.5);
    }
    this.lookYaw = damp(this.lookYaw, yaw, 9, dt);
    this.lookPitch = damp(this.lookPitch, pitch, 9, dt);
    // camera stă dreaptă oricum s-ar înclina drona (asta face stabilizatorul)
    this.gimbal.rotation.set(this.roll * 0.9, this.lookYaw, this.lookPitch - this.pitch * 0.9, "YZX");
    this.propMat.uniforms.spin.value = (time * 34) % TAU;
    this.propMat.uniforms.light.value.copy(light);
    this.battery.forEach((led, i) => (led.visible = charge > i * 0.25 && (charge > 0.12 || Math.sin(time * 9) > 0)));
  }
  shake(k: number) {
    this.wobble = Math.max(this.wobble, k);
  }
  set visible(on: boolean) {
    this.group.visible = on;
  }
  dispose() {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.propMat.dispose();
  }
}
