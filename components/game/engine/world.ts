import * as THREE from "three";
import { blanks, type Materials } from "./assets";
import { Builder, LEAVES } from "./builder";
import { buildScenes } from "./scenes";
import { buildCity, type City } from "./city";
import type { Tree } from "./city-kit";
import { applyDaylight, type Daylight } from "./daylight";
import { Motes } from "./fx";
import { groundMesh, lensLines, noiseTexture, paintLight, paintMap } from "./ground";
import { SHORE, WATER_Y, angleOf, place, polar } from "./layout";
import { TAU, clamp, fbm, rng, smooth } from "./math";
import { MIRROR } from "./mirror";
import type { Quality } from "./quality";
import {
  GROUND_FRAGMENT, GROUND_VERTEX, HILL_FRAGMENT, HILL_VERTEX, LAMP_FRAGMENT, LAMP_VERTEX, SKY_FRAGMENT, WATER_FRAGMENT, WATER_VERTEX,
  GLOW, detail, litMaterial, type Uniforms,
} from "./shaders";
import type { Stage } from "./stage";

// Lumea: cerul, dealurile, lacul, insula și orașul, plus umbra soarelui (o hartă pentru toată insula și una fină în jurul dronei)

export const CASTS = 1; // stratul obiectelor care fac umbră

export class World {
  readonly scene = new THREE.Scene();
  readonly city: City;
  readonly lit: THREE.ShaderMaterial;
  readonly scenes: Stage;
  daylight: Daylight = { elevation: 14, exposure: 1 };
  private shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 60, 1500);
  private shadowTarget: THREE.WebGLRenderTarget;
  private nearTarget: THREE.WebGLRenderTarget;
  private shadowMat: THREE.ShaderMaterial;
  private lens: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private sky: THREE.Mesh;
  private hills: THREE.Mesh;

  constructor(readonly u: Uniforms, quality: Quality) {
    const { scene } = this;
    this.lit = litMaterial(u);
    this.city = buildCity();
    this.scenes = buildScenes(this.city, u, this.lit, quality.drops); // pune decorurile scenelor în același model cu orașul
    u.uBay.value = Number(place === "west");
    u.uSnow.value = Number(place === "cluj");
    u.uDesert.value = Number(place === "west");
    u.uWet.value = Number(place === "london"); // Londra e după ploaie
    if (place === "west") u.uRock.value.set(0.42, 0.17, 0.08);
    else u.uRock.value.set(0.2, 0.165, 0.145);
    u.uNoise.value = noiseTexture();
    u.uMap.value = paintMap(quality.map, this.city);
    u.uLight.value = paintLight(640, this.city);

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(3600, 40, 20), new THREE.ShaderMaterial({ uniforms: u, vertexShader: WATER_VERTEX.replace("viewMatrix * w;", "viewMatrix * w; gl_Position.z = gl_Position.w;"), fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false }));
    this.sky.renderOrder = 2; // după oraș: se desenează doar unde chiar se vede cer
    const hills = this.hills = new THREE.Mesh(hillStrips(), new THREE.ShaderMaterial({ uniforms: u, vertexShader: HILL_VERTEX, fragmentShader: HILL_FRAGMENT, side: THREE.DoubleSide }));
    const water = new THREE.Mesh(new THREE.CircleGeometry(2600, 72).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT, defines: detail() }));
    water.position.y = WATER_Y;
    water.renderOrder = 1;
    const ground = new THREE.Mesh(groundMesh(), new THREE.ShaderMaterial({ uniforms: u, vertexShader: GROUND_VERTEX, fragmentShader: GROUND_FRAGMENT, defines: detail() }));
    ground.layers.enable(CASTS);
    ground.layers.enable(MIRROR);
    hills.layers.enable(MIRROR);
    for (const g of this.city.builder.chunks(120)) {
      const part = new THREE.Mesh(g, this.lit);
      part.layers.enable(CASTS);
      part.layers.enable(MIRROR);
      scene.add(part);
    }
    this.lens = new THREE.Mesh(lensLines(), new THREE.MeshBasicMaterial({ vertexColors: true, ...GLOW, blendSrc: THREE.SrcAlphaFactor, depthTest: false, opacity: 0, side: THREE.DoubleSide }));
    this.lens.renderOrder = 20;
    this.lens.visible = false;
    for (const mesh of [this.sky, hills, water, ground, this.lens]) mesh.frustumCulled = false;
    scene.add(this.sky, hills, water, ground, this.lens);
    this.plantTrees(this.city.trees);
    const lamps = this.points(this.city.lamps.build());
    lamps.layers.enable(MIRROR);
    scene.add(lamps, this.scenes.group, new Motes(quality.motes, rng(12), u).mesh);
    this.scenes.group.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (mesh.isMesh && !(mesh.material as THREE.Material).transparent) mesh.layers.enable(MIRROR);
    });
    for (const o of this.scenes.casts) o.traverse((c) => c.layers.enable(CASTS));

    const target = () => {
      const depth = new THREE.DepthTexture(quality.shadow, quality.shadow, THREE.UnsignedIntType);
      if (!quality.manual) depth.compareFunction = THREE.LessEqualCompare;
      depth.magFilter = depth.minFilter = quality.manual ? THREE.NearestFilter : THREE.LinearFilter;
      // pentru umbrele cu margine variabilă, adâncimea se scrie și ca o culoare obișnuită, care se poate citi
      const readable = quality.fine ? { format: THREE.RedFormat, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const : {};
      return new THREE.WebGLRenderTarget(quality.shadow, quality.shadow, { depthTexture: depth, generateMipmaps: false, ...readable });
    };
    this.shadowMat = new THREE.ShaderMaterial({
      colorWrite: quality.fine, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2.5, polygonOffsetUnits: 6,
      vertexShader: `void main() {
        vec4 p = vec4(position, 1.);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
      fragmentShader: "void main() { gl_FragColor = vec4(gl_FragCoord.z); }",
    });
    this.shadowTarget = target();
    this.nearTarget = target();
    this.shadowCam.layers.set(CASTS);
    u.uShadow.value = this.shadowTarget.depthTexture;
    u.uNear.value = this.nearTarget.depthTexture;
    u.uShadowZ.value = this.shadowTarget.texture;
    u.uNearZ.value = this.nearTarget.texture;
    this.setTime(0);
  }

  points(geometry: THREE.BufferGeometry) {
    const mesh = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: LAMP_VERTEX, fragmentShader: LAMP_FRAGMENT, ...GLOW }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    return mesh;
  }

  private plantTrees(trees: Tree[]) {
    const fir = new Builder();
    fir.cyl(0, 0, 0, 0.22, 1.2, { c: "#4a3a2c" }, 5);
    fir.cyl(0, 0.8, 0, 1.75, 2.9, { c: "#ffffff", kind: LEAVES, dark: 0.34 }, 7, 0);
    fir.cyl(0, 2.3, 0, 1.4, 2.7, { c: "#ffffff", kind: LEAVES, dark: 0.18 }, 7, 0, 0.4);
    fir.cyl(0, 3.8, 0, 0.98, 2.5, { c: "#ffffff", kind: LEAVES, dark: 0 }, 7, 0, 0.8);
    const leaf = new Builder();
    leaf.cyl(0, 0, 0, 0.24, 1.9, { c: "#54432f" }, 5);
    leaf.crown(0, 3.5, 0, 1.75, 0, 1.08);
    leaf.crown(1.0, 2.8, 0.55, 1.2, 0.1, 0.95, 7, 5);
    leaf.crown(-0.85, 2.75, -0.6, 1.1, 0.12, 0.95, 7, 5);
    const palm = new Builder();
    for (let i = 0; i < 5; i++) palm.bar([Math.sin(i * 0.22) * 0.5, i * 1.5, 0], [Math.sin((i + 1) * 0.22) * 0.5, (i + 1) * 1.5, 0], 0.27 - i * 0.026, { c: i % 2 ? "#9a7a55" : "#8a6b49" }, 6, 0.25 - i * 0.026);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      const at = (k: number, w: number): [number, number, number] => {
        const d = 0.2 + k * 2.6;
        const y = 7.6 + Math.sin(k * 2.2) * 0.75 - k * k * 1.9 * (i % 2 ? 1 : 0.72);
        return [0.42 + Math.cos(a) * d - Math.sin(a) * w, y - Math.abs(w) * 0.35, Math.sin(a) * d + Math.cos(a) * w];
      };
      for (let k = 0; k < 4; k++) {
        const [k0, k1] = [k / 4, (k + 1) / 4];
        const w = (q: number) => 0.46 * Math.sin(Math.min(1, q * 1.25 + 0.12) * Math.PI) + 0.03;
        for (const s of [1, -1]) {
          const q = [at(k0, 0), at(k0, w(k0) * s), at(k1, w(k1) * s), at(k1, 0)] as const;
          palm.quad(q[0], q[1], q[2], q[3], { c: "#ffffff", kind: LEAVES, dark: 0.08 + k * 0.05 });
          palm.quad(q[3], q[2], q[1], q[0], { c: "#ffffff", kind: LEAVES, dark: 0.34 });
        }
      }
    }
    palm.ball(0.42, 7.3, 0, 0.34, { c: "#8a5a2c" }, 6, 4);
    const cactus = new Builder();
    const flesh = { c: "#ffffff", kind: LEAVES, dark: 0.12 };
    cactus.cyl(0, 0, 0, 0.42, 4, flesh, 7, 0.84);
    cactus.ball(0, 4, 0, 0.36, flesh, 7, 4);
    for (const [s, y, h] of [[1, 1.7, 1.7], [-1, 1.2, 1.4]]) {
      cactus.bar([0, y, 0], [0, y + 0.12, s * 0.95], 0.24, flesh, 6);
      cactus.bar([0, y + 0.1, s * 0.95], [0, y + h, s * 1], 0.24, flesh, 6);
      cactus.ball(0, y + h, s * 1, 0.22, flesh, 6, 4);
    }
    const shapes = { fir: fir.build(), leaf: leaf.build(), palm: palm.build(), cactus: cactus.build() };
    const palettes = {
      fir: ["#35503c", "#3f5a3a", "#2f4b39", "#4a6140"],
      leaf: place === "london" ? ["#5f7d42", "#6d8a48", "#557040", "#7c9050", "#66804a", "#8a9450", "#b08a3e"] : place === "west" ? ["#8a8f58", "#9a9760", "#7d8450", "#a58f5a"] : ["#6c7a3e", "#7d8443", "#5f7239", "#8b8742", "#6f7d45", "#77843f", "#a8853a", "#b87838"],
      palm: ["#5f8a48", "#6e9450", "#547c42", "#7d9650"],
      cactus: ["#5f8a50", "#6b8f55", "#527a48", "#7a9458"],
    };
    const material = litMaterial(this.u, { LEAFY: "" });
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    // pe sectoare, ca ce nu se vede să nu fie desenat
    for (const kind of ["fir", "leaf", "palm", "cactus"] as const) {
      const sectors = new Map<number, Tree[]>();
      for (const t of trees) {
        if (t.kind !== kind) continue;
        const near = Math.hypot(t.x, t.z) < 100;
        const s = near ? 0 : 1 + Math.floor((((angleOf(t.x, t.z) + 360) % 360) / 360) * 10);
        sectors.set(s, [...(sectors.get(s) ?? []), t]);
      }
      for (const list of sectors.values()) {
        const mesh = new THREE.InstancedMesh(shapes[kind], material, list.length);
        list.forEach((t, i) => {
          q.setFromAxisAngle(up, t.tint * TAU * 5);
          m.compose(new THREE.Vector3(t.x, t.y - 0.1, t.z), q, new THREE.Vector3(t.size, t.size * (0.9 + (t.tint * 7) % 0.3), t.size));
          mesh.setMatrixAt(i, m);
          const palette = palettes[kind];
          mesh.setColorAt(i, new THREE.Color(palette[Math.floor(((t.tint * 13) % 1) * palette.length)]));
        });
        mesh.computeBoundingSphere();
        mesh.layers.enable(CASTS);
        mesh.layers.enable(MIRROR);
        this.scene.add(mesh);
      }
    }
  }

  // t = 0 (ora de aur) … 1 (ora albastră)
  setTime(t: number) {
    this.daylight = applyDaylight(this.u, t);
  }
  setLens(k: number) {
    this.u.uLens.value = k;
    this.lens.visible = k > 0.001;
    this.lens.material.opacity = clamp(k);
    this.lens.position.y = 6;
  }
  update(time: number, camera: THREE.PerspectiveCamera, heightPx: number) {
    this.u.uTime.value = time;
    this.u.uPx.value = heightPx / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.sky.position.set(camera.position.x, 0, camera.position.z);
    this.hills.visible = camera.position.y < 520; // de sus, la final, rămâne doar insula
  }

  // Umbrele: o hartă pentru toată insula (se reface rar, soarele merge încet) și una fină în jurul punctului privit
  renderShadow(renderer: THREE.WebGLRenderer, focus: THREE.Vector3, whole: boolean, reach = 54) {
    const { u, shadowCam } = this;
    if (u.uShadowOn.value < 0.01) return;
    const d = u.uSunDir.value;
    const e = Math.max(Math.asin(clamp(d.y, -1, 1)), 0.035);
    const flat = Math.hypot(d.x, d.z);
    const dir = new THREE.Vector3((d.x / flat) * Math.cos(e), Math.sin(e), (d.z / flat) * Math.cos(e));
    const maps = [u.uShadow, u.uNear, u.uShadowZ, u.uNearZ];
    const kept = maps.map((m) => m.value);
    // hărțile nu pot fi citite cât se desenează în ele
    for (const m of maps) m.value = null;
    this.scene.overrideMaterial = this.shadowMat;
    renderer.getClearColor(this.clear);
    renderer.setClearColor(0xffffff, 1);
    const draw = (target: THREE.WebGLRenderTarget, matrix: THREE.Matrix4, scale: THREE.Vector3, center: THREE.Vector3, half: number, top: number, bottom: number, depth: number) => {
      scale.set(0.5 / half, 1 / (top - bottom), depth);
      shadowCam.left = -half;
      shadowCam.right = half;
      shadowCam.top = top;
      shadowCam.bottom = bottom;
      shadowCam.near = 1;
      shadowCam.far = depth;
      shadowCam.position.copy(center).addScaledVector(dir, depth * 0.62);
      shadowCam.up.set(0, 1, 0);
      shadowCam.lookAt(center);
      shadowCam.updateProjectionMatrix();
      shadowCam.updateMatrixWorld();
      matrix
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(shadowCam.projectionMatrix)
        .multiply(shadowCam.matrixWorldInverse);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(this.scene, shadowCam);
    };
    if (whole) {
      const half = SHORE + 6;
      draw(this.shadowTarget, u.uShadowM.value, u.uShadowS.value, new THREE.Vector3(), half, half * Math.sin(e) + 92 * Math.cos(e), -half * Math.sin(e) - 5 * Math.cos(e), 1400);
    }
    const texel = (reach * 2) / this.nearTarget.width;
    const c = focus.clone();
    c.x = Math.round(c.x / texel) * texel;
    c.z = Math.round(c.z / texel) * texel;
    draw(this.nearTarget, u.uNearM.value, u.uNearS.value, c, reach, reach * 0.62, -reach * 0.62, 900);
    renderer.setRenderTarget(null);
    renderer.setClearColor(this.clear, 1);
    this.scene.overrideMaterial = null;
    maps.forEach((m, i) => (m.value = kept[i]));
  }
  private clear = new THREE.Color();

  // Fotografiile, când au sosit; fără ele rămân valorile neutre
  dress(materials: Materials | null, gi: THREE.Data3DTexture | null) {
    const neutral = blanks();
    this.u.uMatC.value = materials?.color ?? neutral.materials.color;
    this.u.uMatN.value = materials?.relief ?? neutral.materials.relief;
    this.u.uGi.value = gi ?? neutral.gi;
  }

  private materials = new Set<THREE.Material>();
  // Eliberează modelele, hărțile și umbrele; materialele, separat, cu release()
  dispose() {
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      if (mesh.material) for (const m of [mesh.material].flat()) this.materials.add(m);
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    this.materials.add(this.shadowMat);
    this.shadowTarget.dispose();
    this.nearTarget.dispose();
    for (const t of [this.u.uNoise, this.u.uMap, this.u.uLight, this.u.uShadow, this.u.uNear]) t.value?.dispose();
  }
  release() {
    this.materials.forEach((m) => m.dispose());
    this.materials.clear();
  }
}

// Dealurile din jurul lacului, patru rânduri tot mai pierdute în ceață; spre vest sunt mai joase, ca soarele să apună între ele
function hillStrips() {
  const pos: number[] = [];
  const haze: number[] = [];
  const layers = [
    { r: 980, h: 66, k: 0.5, f: 5 },
    { r: 1300, h: 118, k: 0.66, f: 4 },
    { r: 1800, h: 190, k: 0.8, f: 3 },
    { r: 2450, h: 300, k: 0.9, f: 2.4 },
  ];
  const seg = 220;
  layers.forEach((l, n) => {
    const top = (i: number) => {
      const a = ((i % seg) / seg) * TAU;
      const x = Math.cos(a) * l.f + n * 13;
      const z = Math.sin(a) * l.f + n * 7;
      const deg = ((i % seg) / seg) * 360;
      const west = 1 - 0.72 * (1 - smooth(6, 34, Math.abs(deg - 180)));
      const k = fbm(x + 20, z + 20, 5);
      if (place === "west") return l.h * west * (0.16 + 0.62 * smooth(0.43, 0.49, k) + 0.42 * smooth(0.56, 0.6, k)); // mese de piatră, cu vârful drept
      return l.h * west * (0.25 + 1.1 * k) * (place === "london" ? 0.34 : 1);
    };
    for (let i = 0; i < seg; i++) {
      const p = polar((i / seg) * 360, l.r);
      const q = polar(((i + 1) / seg) * 360, l.r);
      const a = top(i);
      const b = top(i + 1);
      const y0 = WATER_Y - 6;
      pos.push(p.x, y0, p.z, q.x, y0, q.z, q.x, b, q.z, p.x, y0, p.z, q.x, b, q.z, p.x, a, p.z);
      const low = Math.min(1, l.k + 0.22);
      haze.push(low, low, l.k, low, l.k, l.k);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("haze", new THREE.Float32BufferAttribute(haze, 1));
  return g;
}
