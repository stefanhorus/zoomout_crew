import * as THREE from "three";
import { clamp, lerp, smooth } from "./math";
import { sunDirection } from "./layout";
import type { Uniforms } from "./shaders";

// Lumina de la ora de aur până la ora albastră. `t` = cât s-a consumat din baterie: 0 = decolare, ~0.6 = apusul, 1 = gata.

interface Key {
  t: number;
  sun: number; // înălțimea soarelui, în grade
  sunCol: string;
  sunPower: number;
  sky: string;
  skyPower: number;
  ground: string;
  zenith: string;
  mid: string;
  horizon: string;
  east: string;
  glow: string;
  glowPower: number;
  cloud: string;
  water: string;
  night: number;
  windows: number;
  exposure: number;
}

const KEYS: Key[] = [
  { t: 0, sun: 13.5, sunCol: "#ffbd7c", sunPower: 3.3, sky: "#7d9be6", skyPower: 1.05, ground: "#a07a62", zenith: "#2f64ae", mid: "#e9b98a", horizon: "#ffd08a", east: "#a9bbdc", glow: "#ffc677", glowPower: 0.95, cloud: "#ffe9cf", water: "#1f525e", night: 0, windows: 0.04, exposure: 0.98 },
  { t: 0.34, sun: 7.2, sunCol: "#ffa25a", sunPower: 3.0, sky: "#7389dc", skyPower: 1.0, ground: "#94614f", zenith: "#2b539c", mid: "#e39a72", horizon: "#ffae58", east: "#b09fc4", glow: "#ffa351", glowPower: 1.1, cloud: "#ffc08a", water: "#1b4552", night: 0.06, windows: 0.18, exposure: 1.02 },
  { t: 0.56, sun: 1.8, sunCol: "#ff7a40", sunPower: 2.2, sky: "#6674cc", skyPower: 0.95, ground: "#744a50", zenith: "#243f86", mid: "#d9736a", horizon: "#ff8440", east: "#8a78ac", glow: "#ff7636", glowPower: 1.15, cloud: "#ff8a5c", water: "#173445", night: 0.45, windows: 0.45, exposure: 1.1 },
  { t: 0.68, sun: -1.6, sunCol: "#ff5a2b", sunPower: 0, sky: "#5767bc", skyPower: 0.9, ground: "#4a3a58", zenith: "#1b3172", mid: "#7f5088", horizon: "#f2694a", east: "#4f5a9c", glow: "#ff6034", glowPower: 0.75, cloud: "#d2587a", water: "#12263c", night: 0.88, windows: 0.75, exposure: 1.22 },
  { t: 1, sun: -7, sunCol: "#ff5a2b", sunPower: 0, sky: "#4055ae", skyPower: 0.78, ground: "#272748", zenith: "#0a173c", mid: "#25306a", horizon: "#74426a", east: "#22306a", glow: "#e8553a", glowPower: 0.42, cloud: "#574070", water: "#0c1a2c", night: 1, windows: 1, exposure: 1.36 },
];

const a = new THREE.Color();
const b = new THREE.Color();
const mixInto = (out: THREE.Color, x: string, y: string, k: number, power = 1) => out.copy(a.set(x)).lerp(b.set(y), k).multiplyScalar(power);

export interface Daylight {
  elevation: number;
  exposure: number;
}

export function applyDaylight(u: Uniforms, t: number): Daylight {
  t = clamp(t);
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const p = KEYS[i];
  const q = KEYS[i + 1];
  const k = clamp((t - p.t) / (q.t - p.t));
  const elevation = lerp(p.sun, q.sun, k);
  const d = sunDirection(elevation);
  u.uSunDir.value.set(d.x, d.y, d.z);
  // Soarele se stinge pe măsură ce intră sub dealuri
  mixInto(u.uSunCol.value, p.sunCol, q.sunCol, k, lerp(p.sunPower, q.sunPower, k));
  u.uShadowOn.value = smooth(-1.2, 0.8, elevation);
  mixInto(u.uSkyAmb.value, p.sky, q.sky, k, lerp(p.skyPower, q.skyPower, k));
  mixInto(u.uGndAmb.value, p.ground, q.ground, k, lerp(p.skyPower, q.skyPower, k) * 0.8);
  mixInto(u.uZenith.value, p.zenith, q.zenith, k);
  mixInto(u.uMid.value, p.mid, q.mid, k);
  mixInto(u.uHorizon.value, p.horizon, q.horizon, k);
  mixInto(u.uEast.value, p.east, q.east, k);
  mixInto(u.uGlow.value, p.glow, q.glow, k, lerp(p.glowPower, q.glowPower, k));
  mixInto(u.uCloud.value, p.cloud, q.cloud, k);
  mixInto(u.uWater.value, p.water, q.water, k);
  u.uNight.value = lerp(p.night, q.night, k);
  u.uWindows.value = lerp(p.windows, q.windows, k);
  return { elevation, exposure: lerp(p.exposure, q.exposure, k) };
}
