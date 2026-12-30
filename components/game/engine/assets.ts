import * as THREE from "three";
import { filesFor, grab, lightFile, materialFile, skyFile } from "./files";
import { LAYERS } from "./materials";
import type { PlaceId } from "./layout";

// Fotografiile jocului: cerul (câte două pentru fiecare loc, plus ora albastră), materialele și lumina calculată dinainte.
// Vin pe rând, după ce orașul e deja construit: până atunci stau în loc valori neutre, așa că jocul merge și fără ele.

export const GI = { w: 160, layers: 16, grid: 4 }; // probele de lumină: 160 x 160 pe orizontală, 16 etaje, într-o planșă 4 x 4

export interface Sky {
  map: THREE.Texture;
  coarse: Float32Array; // 32 x 32 x 3, culorile mari, pentru lumina ambientală
}
export interface PlaceAssets {
  day: Sky;
  sunset: Sky;
  dusk: Sky;
  gi: THREE.Data3DTexture | null;
}
export interface Materials {
  color: THREE.DataArrayTexture;
  relief: THREE.DataArrayTexture;
}

const decode = (v: number) => {
  const x = (v / 255) ** 2.2;
  return x / (1.001 - x);
};
export const COARSE = 32;

async function image(url: string): Promise<ImageBitmap | HTMLImageElement> {
  const blob = await grab(url);
  try {
    return await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  } catch {
    // Safari mai vechi nu știe opțiunile
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    await img.decode();
    URL.revokeObjectURL(img.src);
    return img;
  }
}
function pixels(source: ImageBitmap | HTMLImageElement, w = source.width, h = source.height) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

function solid(rgba: [number, number, number, number]) {
  const t = new THREE.DataTexture(new Uint8Array(rgba), 1, 1);
  t.needsUpdate = true;
  return t;
}
function layered(data: Uint8ClampedArray | Uint8Array, size: number, layers: number, anisotropy: number) {
  const t = new THREE.DataArrayTexture(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), size, size, layers);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}
function volume(data: Uint8Array, w: number, h: number, d: number) {
  const t = new THREE.Data3DTexture(data, w, h, d);
  t.format = THREE.RGBAFormat;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
const plain = (rgba: number[]) => layered(new Uint8Array(Array.from({ length: LAYERS }, () => rgba).flat()), 1, LAYERS, 1);

// Valorile neutre, până vin fotografiile; aceleași pentru toate orașele
let neutral: ReturnType<typeof makeBlanks> | null = null;
export const blanks = () => (neutral ??= makeBlanks());
function makeBlanks() {
  const map = solid([176, 176, 176, 255]);
  const coarse = new Float32Array(COARSE * COARSE * 3).fill(decode(176));
  const sky: Sky = { map, coarse };
  return {
    sky,
    materials: { color: plain([165, 165, 165, 255]), relief: plain([128, 128, 128, 255]) } as Materials, // sqrt(1/2,4) = neutru
    gi: volume(new Uint8Array([0, 0, 0, 255]), 1, 1, 1),
  };
}

export class Assets {
  private skies = new Map<string, Promise<Sky>>();
  private lights = new Map<PlaceId, Promise<THREE.Data3DTexture | null>>();
  private mats: Promise<Materials> | null = null;
  constructor(private base: string, private mobile: boolean, private anisotropy: number) {}

  private sky(name: string) {
    let sky = this.skies.get(name);
    if (!sky) {
      sky = image(this.base + skyFile(name, this.mobile)).then((source) => {
        const map = new THREE.Texture(source as HTMLImageElement);
        map.flipY = false;
        map.colorSpace = THREE.NoColorSpace;
        map.generateMipmaps = true;
        map.minFilter = THREE.LinearMipmapLinearFilter;
        map.needsUpdate = true;
        const small = pixels(source, COARSE, COARSE);
        const coarse = new Float32Array(COARSE * COARSE * 3);
        for (let i = 0; i < COARSE * COARSE; i++) for (let k = 0; k < 3; k++) coarse[i * 3 + k] = decode(small[i * 4 + k]);
        return { map, coarse };
      });
      sky.catch(() => this.skies.delete(name));
      this.skies.set(name, sky);
    }
    return sky;
  }
  materials() {
    this.mats ??= Promise.all((["c", "n"] as const).map((k) => image(this.base + materialFile(k, this.mobile)))).then(([c, n]) => {
      const make = (source: ImageBitmap | HTMLImageElement) => layered(pixels(source), source.width, LAYERS, this.anisotropy);
      return { color: make(c), relief: make(n) };
    });
    return this.mats;
  }
  private light(place: PlaceId) {
    let light = this.lights.get(place);
    if (!light) {
      // două planșe: lumina care sare de pe pereți și de pe jos (culoare) și cât cer se vede din fiecare loc (gri)
      light = Promise.all([image(this.base + lightFile(place, "bounce")), image(this.base + lightFile(place, "open"))])
        .then(([a, b]) => {
          const [bounce, open] = [pixels(a), pixels(b)];
          const { w, layers, grid } = GI;
          const row = w * grid;
          const data = new Uint8Array(w * w * layers * 4);
          for (let k = 0; k < layers; k++) {
            const [cx, cy] = [(k % grid) * w, Math.floor(k / grid) * w];
            for (let z = 0; z < w; z++) {
              for (let x = 0; x < w; x++) {
                const from = ((cy + z) * row + cx + x) * 4;
                const to = (k * w * w + z * w + x) * 4;
                data[to] = bounce[from];
                data[to + 1] = bounce[from + 1];
                data[to + 2] = bounce[from + 2];
                data[to + 3] = open[from];
              }
            }
          }
          return volume(data, w, w, layers);
        })
        .catch(() => null);
      this.lights.set(place, light);
    }
    return light;
  }
  async place(place: PlaceId): Promise<PlaceAssets> {
    const [day, sunset, dusk, gi] = await Promise.all([this.sky(`${place}-a`), this.sky(`${place}-b`), this.sky("dusk"), this.light(place)]);
    return { day, sunset, dusk, gi };
  }
  // Celelalte orașe, aduse pe îndelete, ca schimbarea să fie rapidă și jocul să meargă întreg fără internet
  async warm(places: PlaceId[]) {
    for (const p of places) for (const file of filesFor(p, this.mobile)) await grab(this.base + file).catch(() => null);
  }
  // Eliberează memoria plăcii video ținută de un oraș din care s-a plecat (sau de toate)
  release(place?: PlaceId) {
    const free = (t?: THREE.Texture | null) => {
      (t?.image as ImageBitmap | undefined)?.close?.();
      t?.dispose();
    };
    for (const [name, sky] of this.skies) {
      if (place && !name.startsWith(place)) continue;
      this.skies.delete(name);
      sky.then((s) => free(s.map), () => {});
    }
    for (const [id, light] of this.lights) {
      if (place && id !== place) continue;
      this.lights.delete(id);
      light.then((t) => t?.dispose(), () => {});
    }
    if (place) return;
    this.mats?.then(({ color, relief }) => [color, relief].forEach((t) => t.dispose()), () => {});
    this.mats = null;
  }
}
