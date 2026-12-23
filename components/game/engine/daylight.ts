import * as THREE from "three";
import { clamp, lerp, smooth } from "./math";
import { place, sunDirection, type PlaceId } from "./layout";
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

const KEYS: Record<PlaceId, Key[]> = {
  cluj: [
    { t: 0, sun: 13.5, sunCol: "#ffbd7c", sunPower: 3.3, sky: "#7d9be6", skyPower: 1.05, ground: "#a07a62", zenith: "#2f64ae", mid: "#e9b98a", horizon: "#ffd08a", east: "#a9bbdc", glow: "#ffc677", glowPower: 0.95, cloud: "#ffe9cf", water: "#1f525e", night: 0, windows: 0.04, exposure: 0.98 },
    { t: 0.34, sun: 7.2, sunCol: "#ffa25a", sunPower: 3.0, sky: "#7389dc", skyPower: 1.0, ground: "#94614f", zenith: "#2b539c", mid: "#e39a72", horizon: "#ffae58", east: "#b09fc4", glow: "#ffa351", glowPower: 1.1, cloud: "#ffc08a", water: "#1b4552", night: 0.06, windows: 0.18, exposure: 1.02 },
    { t: 0.56, sun: 1.8, sunCol: "#ff7a40", sunPower: 2.2, sky: "#6674cc", skyPower: 0.95, ground: "#744a50", zenith: "#243f86", mid: "#d9736a", horizon: "#ff8440", east: "#8a78ac", glow: "#ff7636", glowPower: 1.15, cloud: "#ff8a5c", water: "#173445", night: 0.45, windows: 0.45, exposure: 1.1 },
    { t: 0.68, sun: -1.6, sunCol: "#ff5a2b", sunPower: 0, sky: "#5767bc", skyPower: 0.9, ground: "#4a3a58", zenith: "#1b3172", mid: "#7f5088", horizon: "#f2694a", east: "#4f5a9c", glow: "#ff6034", glowPower: 0.75, cloud: "#d2587a", water: "#12263c", night: 0.88, windows: 0.75, exposure: 1.22 },
    { t: 1, sun: -7, sunCol: "#ff5a2b", sunPower: 0, sky: "#4055ae", skyPower: 0.78, ground: "#272748", zenith: "#0a173c", mid: "#25306a", horizon: "#74426a", east: "#22306a", glow: "#e8553a", glowPower: 0.42, cloud: "#574070", water: "#0c1a2c", night: 1, windows: 1, exposure: 1.36 },
  ],
  // după ploaie: soare palid, umbre reci
  london: [
    { t: 0, sun: 12, sunCol: "#ffcf9e", sunPower: 2.7, sky: "#93a9d2", skyPower: 1.12, ground: "#88827a", zenith: "#567aa8", mid: "#dac2aa", horizon: "#f6d5aa", east: "#abb6ca", glow: "#ffdcae", glowPower: 0.85, cloud: "#f6eee4", water: "#2a4c52", night: 0.02, windows: 0.12, exposure: 1.02 },
    { t: 0.34, sun: 6.6, sunCol: "#ffb27c", sunPower: 2.6, sky: "#8693cc", skyPower: 1.05, ground: "#806f68", zenith: "#44639c", mid: "#dba78f", horizon: "#ffbd82", east: "#a9a4c2", glow: "#ffb274", glowPower: 0.98, cloud: "#ffd2ae", water: "#234249", night: 0.12, windows: 0.3, exposure: 1.06 },
    { t: 0.56, sun: 1.7, sunCol: "#ff8a5c", sunPower: 1.9, sky: "#727bc0", skyPower: 0.98, ground: "#66545e", zenith: "#32498c", mid: "#c4838a", horizon: "#ff9762", east: "#8681ac", glow: "#ff8c52", glowPower: 1, cloud: "#ff9d78", water: "#1b3340", night: 0.52, windows: 0.56, exposure: 1.13 },
    { t: 0.68, sun: -1.6, sunCol: "#ff6a40", sunPower: 0, sky: "#5c6bb8", skyPower: 0.92, ground: "#47405a", zenith: "#1f3072", mid: "#775890", horizon: "#ea715a", east: "#4c5792", glow: "#ff6c46", glowPower: 0.66, cloud: "#c0607c", water: "#142639", night: 0.9, windows: 0.84, exposure: 1.24 },
    { t: 1, sun: -7, sunCol: "#ff6a40", sunPower: 0, sky: "#4358a8", skyPower: 0.8, ground: "#282a46", zenith: "#0b1539", mid: "#263060", horizon: "#624468", east: "#212d5e", glow: "#e86c4e", glowPower: 0.34, cloud: "#4e4068", water: "#0d1928", night: 1, windows: 1, exposure: 1.38 },
  ],
  // deșert: cer adânc, apus aprins
  west: [
    { t: 0, sun: 14, sunCol: "#ffb670", sunPower: 2.75, sky: "#86a4ec", skyPower: 1.02, ground: "#c08a5e", zenith: "#2a6ec2", mid: "#f3c493", horizon: "#ffd99e", east: "#b4c8e2", glow: "#ffcd84", glowPower: 0.95, cloud: "#fff2e0", water: "#1c6872", night: 0, windows: 0.05, exposure: 0.95 },
    { t: 0.34, sun: 7.4, sunCol: "#ff9850", sunPower: 2.65, sky: "#7b8ce2", skyPower: 0.98, ground: "#ae704c", zenith: "#2c59b0", mid: "#f09e6c", horizon: "#ffaf58", east: "#c09ec2", glow: "#ff9e4c", glowPower: 1.15, cloud: "#ffc18c", water: "#195260", night: 0.1, windows: 0.24, exposure: 1 },
    { t: 0.56, sun: 1.8, sunCol: "#ff6e38", sunPower: 2.1, sky: "#6d72d0", skyPower: 0.94, ground: "#804c4a", zenith: "#274090", mid: "#e86b60", horizon: "#ff7c3a", east: "#9a76ad", glow: "#ff6c2e", glowPower: 1.2, cloud: "#ff8458", water: "#153c4e", night: 0.52, windows: 0.55, exposure: 1.1 },
    { t: 0.68, sun: -1.6, sunCol: "#ff5a2b", sunPower: 0, sky: "#5b66c0", skyPower: 0.9, ground: "#523a58", zenith: "#1c2d72", mid: "#ac4e7a", horizon: "#ff5c36", east: "#565096", glow: "#ff542a", glowPower: 0.86, cloud: "#dc5476", water: "#112a40", night: 0.9, windows: 0.8, exposure: 1.22 },
    { t: 1, sun: -7, sunCol: "#ff5a2b", sunPower: 0, sky: "#4552ac", skyPower: 0.78, ground: "#2c2646", zenith: "#0c153e", mid: "#372e6e", horizon: "#8c3e5e", east: "#2a2e68", glow: "#ee522e", glowPower: 0.44, cloud: "#5a3a6c", water: "#0d1b2d", night: 1, windows: 1, exposure: 1.36 },
  ],
};

const a = new THREE.Color();
const b = new THREE.Color();
const mixInto = (out: THREE.Color, x: string, y: string, k: number, power = 1) => out.copy(a.set(x)).lerp(b.set(y), k).multiplyScalar(power);

export interface Daylight {
  elevation: number;
  exposure: number;
}

export function applyDaylight(u: Uniforms, t: number): Daylight {
  t = clamp(t);
  const keys = KEYS[place];
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const p = keys[i];
  const q = keys[i + 1];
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
