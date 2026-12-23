import * as THREE from "three";
import { Builder, LEAVES } from "./builder";
import { Scenes } from "./scenes";
import { buildCity, type City, type Tree } from "./city";
import { applyDaylight, type Daylight } from "./daylight";
import { groundMesh, lensLines, noiseTexture, paintLight, paintMap } from "./ground";
import { SHORE, WATER_Y, angleOf, polar } from "./layout";
import { TAU, clamp, fbm, smooth } from "./math";
import {
  GROUND_FRAGMENT, GROUND_VERTEX, HILL_FRAGMENT, HILL_VERTEX, LAMP_FRAGMENT, LAMP_VERTEX, SKY_FRAGMENT, WATER_FRAGMENT, WATER_VERTEX,
  createUniforms, litMaterial,
} from "./shaders";

// Lumea: cerul, dealurile, lacul, insula și orașul, plus umbra soarelui (o singură hartă de umbre pentru toată insula)

export const CASTS = 1; // stratul obiectelor care fac umbră

export interface WorldQuality {
  map: number; // pixelii hărții de pe pământ
  shadow: number; // pixelii hărții de umbre
}

export class World {
  readonly scene = new THREE.Scene();
  readonly u = createUniforms();
  readonly city: City;
  readonly lit = litMaterial(this.u);
  readonly scenes: Scenes;
  daylight: Daylight = { elevation: 14, exposure: 1 };
  private shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 60, 1500);
  private shadowTarget: THREE.WebGLRenderTarget;
  private nearTarget: THREE.WebGLRenderTarget;
  private shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2.5, polygonOffsetUnits: 6 });
  private lens: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private sky: THREE.Mesh;
  private hills: THREE.Mesh;

  constructor(quality: WorldQuality) {
    const { scene, u } = this;
    this.city = buildCity();
    this.scenes = new Scenes(this.city, u, this.lit); // pune decorurile lui în același model cu orașul
    u.uNoise.value = noiseTexture();
    u.uMap.value = paintMap(quality.map, this.city);
    u.uLight.value = paintLight(640, this.city);

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(3600, 40, 20), new THREE.ShaderMaterial({ uniforms: u, vertexShader: WATER_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false }));
    this.sky.renderOrder = -10;
    const hills = this.hills = new THREE.Mesh(hillStrips(), new THREE.ShaderMaterial({ uniforms: u, vertexShader: HILL_VERTEX, fragmentShader: HILL_FRAGMENT, side: THREE.DoubleSide }));
    const water = new THREE.Mesh(new THREE.CircleGeometry(2600, 72).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT }));
    water.position.y = WATER_Y;
    const ground = new THREE.Mesh(groundMesh(), new THREE.ShaderMaterial({ uniforms: u, vertexShader: GROUND_VERTEX, fragmentShader: GROUND_FRAGMENT }));
    ground.layers.enable(CASTS);
    const city = new THREE.Mesh(this.city.builder.build(), this.lit);
    city.layers.enable(CASTS);
    this.lens = new THREE.Mesh(lensLines(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, opacity: 0, side: THREE.DoubleSide }));
    this.lens.renderOrder = 20;
    this.lens.visible = false;
    for (const mesh of [this.sky, hills, water, ground, this.lens]) mesh.frustumCulled = false;
    scene.add(this.sky, hills, water, ground, city, this.lens);
    this.plantTrees(this.city.trees);
    scene.add(this.points(this.city.lamps.build()), this.scenes.group);
    for (const o of this.scenes.casts) o.traverse((c) => c.layers.enable(CASTS));

    const target = () => {
      const depth = new THREE.DepthTexture(quality.shadow, quality.shadow, THREE.UnsignedIntType);
      depth.compareFunction = THREE.LessEqualCompare;
      depth.magFilter = depth.minFilter = THREE.LinearFilter;
      return new THREE.WebGLRenderTarget(quality.shadow, quality.shadow, { depthTexture: depth, generateMipmaps: false });
    };
    this.shadowTarget = target();
    this.nearTarget = target();
    this.shadowCam.layers.set(CASTS);
    u.uShadow.value = this.shadowTarget.depthTexture;
    u.uNear.value = this.nearTarget.depthTexture;
    u.uShadowPx.value = 1 / quality.shadow;
    this.setTime(0);
  }

  points(geometry: THREE.BufferGeometry) {
    const mesh = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: LAMP_VERTEX, fragmentShader: LAMP_FRAGMENT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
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
    const shapes = { fir: fir.build(), leaf: leaf.build() };
    const firs = ["#35503c", "#3f5a3a", "#2f4b39", "#4a6140"];
    const leaves = ["#6c7a3e", "#7d8443", "#5f7239", "#8b8742", "#6f7d45", "#77843f", "#a8853a", "#b87838"];
    const material = litMaterial(this.u, { SWAY: "" });
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    // pe sectoare, ca ce nu se vede să nu fie desenat
    for (const kind of ["fir", "leaf"] as const) {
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
          const palette = kind === "fir" ? firs : leaves;
          mesh.setColorAt(i, new THREE.Color(palette[Math.floor(((t.tint * 13) % 1) * palette.length)]));
        });
        mesh.computeBoundingSphere();
        mesh.layers.enable(CASTS);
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
    const maps = [u.uShadow.value, u.uNear.value];
    // hărțile nu pot fi citite cât se desenează în ele
    u.uShadow.value = u.uNear.value = null;
    this.scene.overrideMaterial = this.shadowMat;
    const draw = (target: THREE.WebGLRenderTarget, matrix: THREE.Matrix4, center: THREE.Vector3, half: number, top: number, bottom: number, depth: number) => {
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
      draw(this.shadowTarget, u.uShadowM.value, new THREE.Vector3(), half, half * Math.sin(e) + 92 * Math.cos(e), -half * Math.sin(e) - 5 * Math.cos(e), 1400);
    }
    const texel = (reach * 2) / this.nearTarget.width;
    const c = focus.clone();
    c.x = Math.round(c.x / texel) * texel;
    c.z = Math.round(c.z / texel) * texel;
    draw(this.nearTarget, u.uNearM.value, c, reach, reach * 0.62, -reach * 0.62, 900);
    renderer.setRenderTarget(null);
    this.scene.overrideMaterial = null;
    [u.uShadow.value, u.uNear.value] = maps;
  }

  dispose() {
    const materials = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      if (mesh.material) for (const m of [mesh.material].flat()) materials.add(m);
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    materials.forEach((m) => m.dispose());
    this.shadowMat.dispose();
    this.shadowTarget.dispose();
    this.nearTarget.dispose();
    for (const t of [this.u.uNoise, this.u.uMap, this.u.uLight, this.u.uShadow]) t.value?.dispose();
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
      return l.h * west * (0.25 + 1.1 * fbm(x + 20, z + 20, 5));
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
