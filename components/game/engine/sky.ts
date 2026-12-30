import * as THREE from "three";
import { COARSE, blanks, type PlaceAssets, type Sky } from "./assets";
import { clamp, lerp, smooth } from "./math";
import { SKY, type Uniforms } from "./shaders";

// Cerul fotografiat (HDRI) și lumina lui. Din două fotografii amestecate după oră se desenează des o hartă mică a cerului,
// `uEnv`: din ea se reflectă sticla, apa și caroseriile, din ea vine culoarea ceții. Lumina care cade pe ziduri din toate
// părțile e aceeași hartă, adunată pe direcții (nouă coeficienți, `uSh`).

const ENV = /* glsl */ `
${SKY}
varying vec2 vUv;
void main() {
  vec2 q = vUv * 2. - 1.;
  float t = max(abs(q.x), abs(q.y));
  vec3 d = normalize(vec3(-q.y, max(1. - t, 0.), q.x));
  gl_FragColor = vec4(min(skyPhoto(d, 1.5), vec3(24.)), 1.);
}
`;

const V = new THREE.Vector3();
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export class SkyLight {
  private target: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material: THREE.ShaderMaterial;
  private photos: [Sky, Sky, Sky];
  private grid: Array<{ x: number; y: number; z: number; w: number }> = [];
  private last = -9;

  constructor(private u: Uniforms, size: number) {
    this.target = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: u, fragmentShader: ENV, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    const { sky } = blanks();
    this.photos = [sky, sky, sky];
    // direcția și cât din cer acoperă fiecare punct din harta de 32 x 32
    const at = (i: number, j: number) => {
      const u0 = (i / COARSE) * 2 - 1;
      const v0 = (j / COARSE) * 2 - 1;
      return new THREE.Vector3(-v0, 1 - Math.max(Math.abs(u0), Math.abs(v0)), u0).normalize();
    };
    for (let j = 0; j < COARSE; j++) {
      for (let i = 0; i < COARSE; i++) {
        const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        const w = 0.5 * (b.clone().sub(a).cross(c.clone().sub(a)).length() + c.clone().sub(a).cross(d.clone().sub(a)).length());
        V.copy(a).add(b).add(c).add(d).normalize();
        this.grid.push({ x: V.x, y: V.y, z: V.z, w });
      }
    }
    u.uEnv.value = this.target.texture;
  }
  // Până vin fotografiile noului loc
  clear() {
    const { sky } = blanks();
    this.photos = [sky, sky, sky];
    this.last = -9;
  }
  use(assets: PlaceAssets) {
    this.photos = [assets.day, assets.sunset, assets.dusk];
    this.last = -9;
  }

  // Cerul la momentul t; se redesenează doar când s-a schimbat vizibil
  update(renderer: THREE.WebGLRenderer, t: number, force = false) {
    if (!force && Math.abs(t - this.last) < 0.0025) return;
    this.last = t;
    const { u, photos } = this;
    const late = t > 0.56;
    const [a, b] = late ? [photos[1], photos[2]] : [photos[0], photos[1]];
    const mix = late ? smooth(0.62, 0.95, t) : smooth(0.2, 0.52, t);
    u.uSkyA.value = a.map;
    u.uSkyB.value = b.map;
    u.uSkyMix.value = mix;
    u.uStars.value = smooth(0.7, 1, t);
    // cât de luminoasă e fotografia față de culorile orei
    let palette = 0;
    let photo = 0;
    const colors = this.grid.map((g, i) => {
      const p = this.palette(g.x, g.y, g.z);
      const k = i * 3;
      const q = [0, 1, 2].map((c) => lerp(a.coarse[k + c], b.coarse[k + c], mix));
      const share = g.w * (0.3 + g.y);
      palette += luma(p[0], p[1], p[2]) * share;
      photo += luma(q[0], q[1], q[2]) * share;
      return [p, q] as const;
    });
    const gain = palette / Math.max(photo, 1e-4);
    u.uSkyGain.value = gain;
    const own = u.uSkyOwn.value;
    const sh = u.uSh.value;
    for (const v of sh) v.set(0, 0, 0);
    this.grid.forEach(({ x, y, z, w }, i) => {
      const [p, q] = colors[i];
      const c = [0, 1, 2].map((k) => Math.pow(q[k] * gain, own) * Math.pow(p[k], 1 - own) * w);
      // coeficienții au deja în ei cosinusul și constantele, ca shaderul să facă doar câteva înmulțiri
      const basis = [0.0795775, 0.159155 * y, 0.159155 * z, 0.159155 * x, 0.298416 * x * y, 0.298416 * y * z, 0.0248680 * (3 * y * y - 1), 0.298416 * x * z, 0.0746039 * (x * x - z * z)];
      basis.forEach((k, n) => {
        sh[n].x += c[0] * k;
        sh[n].y += c[1] * k;
        sh[n].z += c[2] * k;
      });
    });
    // pe jos ajunge atâta lumină câtă cere ora (daylight.ts); din fotografie vin culoarea și direcția ei
    const up = new THREE.Vector3().copy(sh[0]).add(sh[1]).addScaledVector(sh[6], 2);
    const ask = u.uSkyAmb.value;
    const fill = (luma(ask.r, ask.g, ask.b) * 1.5) / Math.max(luma(up.x, up.y, up.z), 1e-4);
    for (const v of sh) v.multiplyScalar(fill);
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(target);
  }

  // Culorile cerului la ora asta, ca în shader (`skyBase`)
  private palette(x: number, y: number, z: number): [number, number, number] {
    const { u } = this;
    const flat = Math.hypot(x, z) + 1e-5;
    const sun = u.uSunDir.value;
    const sunFlat = Math.hypot(sun.x, sun.z) + 1e-5;
    const west = ((x * sun.x + z * sun.z) / (flat * sunFlat)) * 0.5 + 0.5;
    const s = Math.max(x * sun.x + y * sun.y + z * sun.z, 0);
    const glow = Math.pow(s, 5) * 0.22 + Math.pow(s, 40) * 0.55 + Math.pow(clamp(west), 6) * Math.exp(-y * 11) * 0.4;
    return (["r", "g", "b"] as const).map((c) => {
      const east = u.uEast.value[c];
      const zenith = u.uZenith.value[c];
      const horizon = lerp(east, u.uHorizon.value[c], smooth(0.05, 1, west));
      const middle = lerp(lerp(east, zenith, 0.35), u.uMid.value[c], smooth(0, 0.95, west));
      return Math.max(1e-4, lerp(lerp(horizon, middle, smooth(0, 0.24, y)), zenith, smooth(0.08, 0.66, y)) + u.uGlow.value[c] * glow);
    }) as [number, number, number];
  }
  dispose() {
    this.target.dispose();
    this.material.dispose();
  }
}
