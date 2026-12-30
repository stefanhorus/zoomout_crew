import * as THREE from "three";
import { COMMON, GLOW, OVER, SHADOW, detail, type Uniforms } from "./shaders";
import type { Rng } from "./math";

// Efecte: raze de lumină, abur și scântei, apa cascadei, peretele cu leduri din club, strălucirea de pe jos.

// ---------------- raze (conuri luminoase), toate într-un singur desen
export class Beams {
  readonly mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private dir = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  constructor(count: number, u: Uniforms) {
    const g = new THREE.CylinderGeometry(1, 0.05, 1, 20, 1, true).translate(0, 0.5, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: u,
      ...GLOW,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vC, vN, vV;
        varying float vK;
        void main() {
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
          mat3 r = mat3(instanceMatrix);
          vec3 inv = vec3(1.) / vec3(dot(r[0], r[0]), dot(r[1], r[1]), dot(r[2], r[2]));
          vN = normalize(r * (normal * inv));
          vV = normalize(cameraPosition - w.xyz);
          vK = position.y;
          vC = instanceColor;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vC, vN, vV;
        varying float vK;
        void main() {
          float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
          gl_FragColor = vec4(vC * edge * pow(max(1. - vK, 0.), 1.6), 1.);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, material, count);
    for (let i = 0; i < count; i++) this.set(i, new THREE.Vector3(0, -50, 0), 0, 0, 1, 0.01, "#000", 0);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
  }
  // rezervă `n` raze pentru o scenă și întoarce prima
  take(n: number) {
    const first = this.used;
    this.used += n;
    return first;
  }
  private used = 0;
  // yaw/pitch în radiani; pitch 0 = orizontal, -π/2 = în jos
  set(i: number, from: THREE.Vector3, yaw: number, pitch: number, length: number, radius: number, color: string, power: number) {
    this.dir.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.sin(yaw) * Math.cos(pitch));
    this.q.setFromUnitVectors(this.up, this.dir);
    this.m.compose(from, this.q, this.s.set(radius, length, radius));
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.setColorAt(i, this.c.set(color).multiplyScalar(power));
  }
  commit() {
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------------- abur, fum, scântei: fiecare fir pleacă dintr-un punct, merge pe direcția lui și reia
export class Puffs {
  private o: number[] = [];
  private v: number[] = [];
  private p: number[] = [];
  private c: number[] = [];
  private k: number[] = [];
  add(origin: [number, number, number], velocity: [number, number, number], opts: { phase: number; life: number; from: number; to: number; color: string; alpha: number; glow?: boolean }) {
    const col = new THREE.Color(opts.color);
    this.o.push(...origin);
    this.v.push(...velocity);
    this.p.push(opts.phase, opts.life, opts.from, opts.to);
    this.c.push(col.r, col.g, col.b);
    this.k.push(opts.alpha, opts.glow ? 1 : 0);
  }
  build(u: Uniforms) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.o, 3));
    g.setAttribute("velocity", new THREE.Float32BufferAttribute(this.v, 3));
    g.setAttribute("life", new THREE.Float32BufferAttribute(this.p, 4));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("look", new THREE.Float32BufferAttribute(this.k, 2));
    const mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: u,
      ...OVER,
      blendSrc: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec3 velocity, color;
        attribute vec4 life;
        attribute vec2 look;
        uniform float uTime, uPx, uShadowOn;
        uniform vec3 uSkyAmb, uSunCol;
        varying vec4 vC;
        void main() {
          float k = fract(uTime / life.y + life.x);
          vec3 p = position + velocity * k * life.y;
          p.x += sin(uTime * .7 + life.x * 40.) * .5 * k;
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          float size = mix(life.z, life.w, k);
          gl_PointSize = min(size * uPx / max(-mv.z, .1), 420.);
          float a = look.x * smoothstep(0., .15, k) * (1. - smoothstep(.45, 1., k)) * smoothstep(1., 7., -mv.z);
          vec3 lit = mix(color * (uSkyAmb + uSunCol * .16 * uShadowOn), color, look.y);
          vC = vec4(lit * a, look.y > .5 ? 0. : a);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec4 vC;
        void main() {
          float r = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vC * pow(max(1. - r, 0.), 1.5);
        }`,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 11;
    return mesh;
  }
}

// ---------------- apa cascadei: o fâșie care curge
export function waterSheet(points: Array<{ x: number; y: number; w: number }>, u: Uniforms) {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const cols = 10;
  const total = points.reduce((s, p, i) => s + (i ? Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0), 0);
  let run = 0;
  points.forEach((p, i) => {
    if (i) run += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    for (let c = 0; c <= cols; c++) {
      const s = c / cols - 0.5;
      pos.push(p.x + Math.cos(s * Math.PI) * 0.7, p.y, s * p.w);
      uv.push(s + 0.5, run);
    }
  });
  for (let i = 0; i < points.length - 1; i++) {
    for (let c = 0; c < cols; c++) {
      const a = i * (cols + 1) + c;
      index.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...u, total: { value: total } },
    ...OVER,
    defines: detail(),
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform float total;
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        float a = texture(uNoise, vec2(vUv.x * 1.3, vUv.y * .035 - uTime * .33)).b;
        float b = texture(uNoise, vec2(vUv.x * 3.1 + .3, vUv.y * .06 - uTime * .52)).b;
        float foam = smoothstep(.34, .78, a * .6 + b * .5);
        float edge = smoothstep(0., .16, vUv.x + (b - .5) * .2) * smoothstep(1., .84, vUv.x - (a - .5) * .2);
        vec3 c = mix(vec3(.34, .46, .52), vec3(.96, .97, .98), foam);
        c *= uSkyAmb * .85 + uSunCol * .3 * uShadowOn + streetLight(vW) + .02;
        // jos se destramă în spumă și abur
        float end = smoothstep(0., 2.6, total - vUv.y + (a - .5) * 2.4);
        gl_FragColor = vec4(withFog(c, vW), edge * (.5 + foam * .4) * end);
      }`,
  }));
  mesh.renderOrder = 3;
  return mesh;
}

// ---------------- peretele de leduri din club: inelele obiectivului care pulsează pe ritm
export function ledWall(w: number, h: number, u: Uniforms) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vec2 grid = vec2(${w.toFixed(1)}, ${h.toFixed(1)}) * 5.;
        vec2 q = (floor(vUv * grid) + .5) / grid;
        vec2 p = (q - .5) * vec2(${w.toFixed(1)}, ${h.toFixed(1)});
        float r = length(p), beat = uTime * 1.94, k = floor(beat), f = fract(beat);
        float rings = smoothstep(.32, .0, abs(fract(r * .42 - beat * .5) - .5) - .12) * exp(-r * .18);
        float ex = p.x / ${(w * 0.42).toFixed(2)};
        float e = ${(h * 0.3).toFixed(2)} * (1. - ex * ex);
        float eye = smoothstep(.22, .0, abs(abs(p.y) - e) - .05) * step(abs(p.x), ${(w * 0.42).toFixed(2)});
        float pupil = smoothstep(1.1, .8, r - (1. - f) * .7);
        float bars = step(.5, hash12(vec2(floor(q.x * 14.), k))) * step(q.y, hash12(vec2(floor(q.x * 14.), k + 7.)) * .9);
        float mode = step(.5, fract(k / 16.));
        vec3 red = vec3(1., .1, .04), paper = vec3(1., .86, .74);
        vec3 c = mix(red * (rings * 1.1 + eye * 2.4 + pupil * 2.6), mix(red, paper, step(.86, hash12(q * 91. + k))) * bars * (1.6 - f), mode);
        vec2 cell = fract(vUv * grid) - .5;
        c *= smoothstep(.62, .3, length(cell)) * (.35 + .65 * max(uNight, .25)) * 1.5;
        gl_FragColor = vec4(withFog(c + .006, vW), 1.);
      }`,
  }));
}

// ---------------- pată de lumină pe jos
export function groundGlow(radius: number, color: string, power: { value: number }) {
  const c = new THREE.Color(color);
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { c: { value: c }, k: power },
    ...GLOW,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "precision highp float; varying vec2 vUv; uniform vec3 c; uniform float k; void main() { float r = length(vUv - .5) * 2.; gl_FragColor = vec4(c * k * pow(max(1. - r, 0.), 2.), 1.); }",
  }));
  mesh.renderOrder = 4;
  return mesh;
}

// ---------------- mulțime: oameni simpli care dansează
export function crowdGeometry(b: import("./builder").Builder, arms: "down" | "up") {
  const w = { c: "#ffffff" };
  const skin = { c: "#e0b190" };
  b.cyl(0, 0, 0, 0.17, 0.86, { c: "#3a3a44" }, 6, 1.05);
  b.cyl(0, 0.84, 0, 0.2, 0.62, w, 7, 0.82);
  b.ball(0, 1.68, 0, 0.145, skin, 7, 5, 1.1);
  b.ball(-0.02, 1.74, 0, 0.15, { c: "#2c221d" }, 7, 5, 0.85);
  for (const s of [1, -1]) {
    if (arms === "up") {
      b.bar([0, 1.4, 0.2 * s], [0.1, 1.72, 0.32 * s], 0.055, w, 5);
      b.bar([0.1, 1.72, 0.32 * s], [0.12, 2.08, 0.26 * s], 0.045, skin, 5);
    } else {
      b.bar([0, 1.4, 0.2 * s], [0.06, 1.12, 0.29 * s], 0.055, w, 5);
      b.bar([0.06, 1.12, 0.29 * s], [0.24, 1.16, 0.22 * s], 0.045, skin, 5);
    }
  }
}

// Fum luminat, care plutește într-un volum (cluburi, focuri)
export function mist(
  puffs: Puffs, r: Rng, world: (x: number, y: number, z: number) => THREE.Vector3,
  area: { x: [number, number]; y: [number, number]; z: [number, number] }, count: number, color: string, alpha: number
) {
  for (let i = 0; i < count; i++) {
    const o = world(r.range(...area.x), r.range(...area.y), r.range(...area.z));
    puffs.add([o.x, o.y, o.z], [r.range(-0.5, 0.5), r.range(0.3, 0.9), r.range(-0.5, 0.5)], { phase: r.next(), life: r.range(5, 9), from: 4, to: 11, color, alpha, glow: true });
  }
}


// ---------------- dâra de spumă din spatele unei bărci: două benzi care se depărtează și se destramă
export class Wake {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private position: THREE.BufferAttribute;
  constructor(private count: number, private width: number, u: Uniforms) {
    const g = new THREE.BufferGeometry();
    const age: number[] = [];
    const index: number[] = [];
    // pe rând: banda din stânga (margine, margine), clocotul din mijloc, banda din dreapta
    for (let i = 0; i < count; i++) for (let k = 0; k < 6; k++) age.push(i / (count - 1), k % 2, k >> 1);
    for (let i = 0; i < count - 1; i++) for (let k = 0; k < 3; k++) {
      const a = i * 6 + k * 2;
      index.push(a, a + 1, a + 6, a + 1, a + 7, a + 6);
    }
    this.position = new THREE.BufferAttribute(new Float32Array(count * 18), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", this.position);
    g.setAttribute("age", new THREE.Float32BufferAttribute(age, 3));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u,
      ...OVER,
      defines: detail(),
      side: THREE.DoubleSide,
      vertexShader: "attribute vec3 age; varying vec3 vA, vW; void main() { vA = age; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }",
      fragmentShader: /* glsl */ `
        ${COMMON}
        varying vec3 vA, vW;
        void main() {
          float n = texture(uNoise, vW.xz * .055).b * .6 + texture(uNoise, vW.xz * .16 + .3).b * .4;
          float across = 1. - abs(vA.y * 2. - 1.);
          float mid = step(.5, vA.z) * step(vA.z, 1.5);
          float k = across * mix(1., .55, mid) * (1. - vA.x) + (n - .5) * .9 - vA.x * mix(.12, .5, mid);
          float a = smoothstep(.12, .42, k) * smoothstep(1., .8, vA.x);
          vec3 c = vec3(.93, .97, .98) * (uSkyAmb * .85 + uSunCol * .3 * uShadowOn);
          gl_FragColor = vec4(withFog(c, vW), a * .92);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }
  // `at(d)` = unde era barca acum `d` metri
  update(at: (back: number) => { x: number; z: number; yaw: number }, gap: number, y: number) {
    const p = this.position;
    for (let i = 0; i < this.count; i++) {
      const q = at(i * gap);
      const age = i / (this.count - 1);
      const w = this.width;
      const far = w * (0.42 + age * 3.1);
      const near = far - w * (0.5 + age * 0.9);
      const [sx, sz] = [Math.sin(q.yaw), Math.cos(q.yaw)];
      [-far, -near, -w * 0.5, w * 0.5, near, far].forEach((side, k) => p.setXYZ(i * 6 + k, q.x + sx * side, y, q.z + sz * side));
    }
    p.needsUpdate = true;
  }
}

// ---------------- stropi: puncte moi, așezate de cel care le folosește
export class Spray {
  readonly mesh: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private p: THREE.BufferAttribute;
  private s: THREE.BufferAttribute;
  constructor(readonly count: number, u: Uniforms) {
    const g = new THREE.BufferGeometry();
    this.p = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.s = new THREE.BufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", this.p);
    g.setAttribute("size", this.s);
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: u,
      ...OVER,
      vertexShader: /* glsl */ `
        attribute vec2 size;
        uniform float uPx, uShadowOn;
        uniform vec3 uSkyAmb, uSunCol;
        varying vec4 vC;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          gl_PointSize = min(size.x * uPx / max(-mv.z, .1), 260.);
          vC = vec4(vec3(.95, .98, 1.) * (uSkyAmb * .9 + uSunCol * .3 * uShadowOn), size.y);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: "precision highp float; varying vec4 vC; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC.rgb, vC.a * pow(max(1. - r, 0.), 1.3)); }",
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
  }
  set(i: number, x: number, y: number, z: number, size: number, alpha: number) {
    this.p.setXYZ(i, x, y, z);
    this.s.setXY(i, size, alpha);
  }
  commit() {
    this.p.needsUpdate = this.s.needsUpdate = true;
  }
}

// ---------------- picăturile unei cascade: mii de fire de apă, fiecare cu căderea lui, întinse pe direcția în care merg
export class Falls {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  // `steps` = pragurile de pe care cade apa: de unde pleacă, cât de lată e și până la ce înălțime ajunge
  constructor(steps: Array<{ x: number; y: number; w: number; to: number; push: number }>, count: number, r: Rng, u: Uniforms) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const from: number[] = [];
    const speed: number[] = [];
    const life: number[] = [];
    const G = 17;
    for (let i = 0; i < count; i++) {
      const s = steps[i % steps.length];
      const splash = r.chance(0.3);
      const across = (r.next() + r.next() - 1) * 0.5 * s.w;
      if (splash) {
        // stropii care sar de jos
        const x = s.x + s.push * Math.sqrt((2 * (s.y - s.to)) / G);
        const up = r.range(2.2, 7.4);
        from.push(x + r.range(-0.5, 0.9), s.to, across * 1.25);
        speed.push(r.range(-0.6, 3.4), up, r.range(-2.4, 2.4));
        life.push(r.next(), (2 * up) / G, r.range(0.014, 0.034), 1);
      } else {
        from.push(s.x + r.range(-0.3, 0.5), s.y + r.range(-0.1, 0.35), across);
        speed.push(s.push * r.range(0.7, 1.35), r.range(-1.2, 0.5), across * r.range(-0.05, 0.16));
        life.push(r.next(), Math.sqrt((2 * (s.y - s.to)) / G) * r.range(0.96, 1.04), r.range(0.014, 0.042), 0);
      }
    }
    g.setAttribute("from", new THREE.InstancedBufferAttribute(new Float32Array(from), 3));
    g.setAttribute("speed", new THREE.InstancedBufferAttribute(new Float32Array(speed), 3));
    g.setAttribute("life", new THREE.InstancedBufferAttribute(new Float32Array(life), 4));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u,
      ...OVER,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 from, speed;
        attribute vec4 life; // decalaj, cât durează, grosime, 1 = strop care sare
        uniform float uTime, uShadowOn;
        uniform vec3 uSkyAmb, uSunCol, uSunDir;
        varying vec4 vC;
        varying vec2 vQ;
        void main() {
          float k = fract(uTime / life.y + life.x), t = k * life.y;
          vec3 v = speed - vec3(0., ${G.toFixed(1)} * t, 0.);
          vec3 p = from + speed * t - vec3(0., ${(G / 2).toFixed(1)} * t * t, 0.);
          vec3 a = (modelViewMatrix * vec4(p, 1.)).xyz;
          vec3 b = (modelViewMatrix * vec4(p - v * mix(.085, .03, life.w), 1.)).xyz;
          vec2 d = b.xy - a.xy;
          vec2 side = normalize(vec2(-d.y, d.x) + 1e-5);
          float far = -a.z;
          float wide = max(life.z * (1. + k * .8), far * .0011);
          vec3 q = mix(a, b, position.y);
          q.xy += side * position.x * wide;
          vQ = vec2(position.x, position.y);
          float back = pow(max(dot(normalize(a), normalize((viewMatrix * vec4(uSunDir, 0.)).xyz)), 0.), 4.);
          vec3 lit = uSkyAmb * 1.25 + uSunCol * uShadowOn * (.22 + .9 * back);
          float fade = smoothstep(0., .08, k) * (1. - smoothstep(.86, 1., k)) * mix(1., .75, life.w);
          vC = vec4(lit * vec3(.93, .97, 1.), fade * min(1., life.z * (1. + k * .8) / wide * 1.3) * .7);
          gl_Position = projectionMatrix * vec4(q, 1.);
        }`,
      fragmentShader: "precision highp float; varying vec4 vC; varying vec2 vQ; void main() { gl_FragColor = vec4(vC.rgb, vC.a * (1. - vQ.x * vQ.x) * smoothstep(1., .55, vQ.y) * smoothstep(0., .12, vQ.y)); }",
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }
}

// ---------------- praful și polenul din aer: se văd doar unde bate soarele, în jurul camerei
export class Motes {
  readonly mesh: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(count: number, r: Rng, u: Uniforms) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, () => r.next()), 3));
    g.setAttribute("seed", new THREE.Float32BufferAttribute(Array.from({ length: count * 2 }, () => r.next()), 2));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: u,
      ...GLOW,
      defines: detail(),
      vertexShader: /* glsl */ `
        precision highp sampler2DShadow;
        ${SHADOW}
        attribute vec2 seed;
        uniform float uTime, uPx, uShadowOn, uDesert;
        uniform vec3 uSunCol, uSunDir;
        uniform shadowMap uNear;
        uniform mat4 uNearM;
        varying vec3 vC;
        const vec3 BOX = vec3(46., 26., 46.);
        void main() {
          vec3 wind = vec3(mix(.35, 1.5, uDesert), mix(.05, .12, uDesert), .22);
          vec3 p = position * BOX + wind * uTime * (.6 + seed.x) + vec3(sin(uTime * .5 + seed.y * 40.), sin(uTime * .37 + seed.x * 30.) * .6, cos(uTime * .43 + seed.y * 20.)) * .8;
          p = cameraPosition + mod(p - cameraPosition, BOX) - BOX * .5;
          vec4 mv = viewMatrix * vec4(p, 1.);
          float d = -mv.z;
          vec3 s = (uNearM * vec4(p, 1.)).xyz, e = abs(s - .5);
          float open = max(e.x, max(e.y, e.z)) < .5 ? tap(uNear, s) : 1.;
          float back = pow(max(dot(normalize(p - cameraPosition), uSunDir), 0.), 3.);
          float size = mix(.022, .06, seed.x * seed.x);
          float px = size * uPx / max(d, .1);
          gl_PointSize = clamp(px, 1.4, 9.);
          float twinkle = .55 + .45 * sin(uTime * (1.5 + seed.y * 3.) + seed.x * 60.);
          vC = uSunCol * uShadowOn * open * (.05 + 1.1 * back) * twinkle * min(1., px / 1.4) * smoothstep(1.5, 5., d) * smoothstep(24., 13., d) * .55;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: "precision highp float; varying vec3 vC; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * pow(max(1. - r, 0.), 1.6), 1.); }",
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 13;
  }
}
