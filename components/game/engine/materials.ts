import { place } from "./layout";

// Din ce e făcut fiecare lucru. Culorile rămân cele alese pentru machetă; materialul adaugă ce se vede de aproape: rosturile
// cărămizii, țiglele, nervurile lemnului (fotografii CC0, adunate de unelte/materiale.py) și relieful lor.

export const PLASTER = 0;
export const BRICK = 1;
export const TILES = 2;
export const SLATE = 3;
export const CONCRETE = 4;
export const ASPHALT = 5;
export const PAVING = 6;
export const GRASS = 7;
export const FOLIAGE = 8;
export const ROCK = 9;
export const STRATA = 10;
export const SAND = 11;
export const PLANKS = 12;
export const BLOCKS = 13;
export const LAYERS = 14;

// Câți metri acoperă un pătrat de material (mai mare decât în realitate: orașul e o machetă, se vede de sus)
export const TILE_SIZE = [5, 4.2, 4.4, 3, 6, 6.5, 4.4, 5.5, 2.4, 10, 15, 16, 3, 5];
// Cât de tare se simte relieful și cât de lucios e (0 = mat)
export const RELIEF = [0.7, 1.1, 1.25, 1, 0.8, 0.7, 0.9, 0.8, 1.1, 1.2, 1, 0.55, 1, 1.1];
export const GLOSS = [0.05, 0.08, 0.3, 0.5, 0.12, 0.28, 0.16, 0.05, 0.22, 0.12, 0.08, 0.05, 0.26, 0.12];

const table: Array<[layer: number, colors: string]> = [
  [TILES, "a85a3f 96503a b56a4a 874d3d ab6145 7a564a 7b3f2e"],
  [SLATE, "565c63 4b5158 62676c 5c6468 59666c 4e5a5c 42564e 6b7076"],
  [BRICK, "9a5f47 87503d a86b4f b59a72 c2a67c 7d4a3a a86f52 9a6650 b57d5c 8f6a57 8d5c48 8c5340 7d4d3a 8d5a44 9a6248 7c5a45"],
  [PLASTER, "e6dbc9 dccfb8 efe6d6 d3c3aa e2c6a2 cabca8 e8d8bc efe4d0 e6cda4 dadccb dcc9b4 e3b592 c7d2d0 f0e8d8 dfc297 e9cfa9 dfb48c f0dfc4 d99f7e cfc0a4 e6b9a4 cfc6b6 c8bda9 b9c0c0 ece6d8 ece5d6 e6d8c0 f0e2c8 cdc1ad cfc6b8 e6ddd0 d6cbb8 ece6d8"],
  [PAVING, "d9cfba cfc3ab e2d8c5 c8bda6 d8ccb8 c9bda9 cfb98c e3d1a8 d3bd90 bdb092"],
  [CONCRETE, "6a645e 5b5650 77716a 4f4b48 8d877e 8d877d b9a58c 8c8479 a39c92 8f887c c9c0b0 8d8a84 b5b2ab b7a995 cdbfa9 c4c6c6 cdc4b6 6d7a80 3a4a52"],
  [ASPHALT, "5a585d 55545a 56535a"],
  [PLANKS, "d9cdb8 8a7a66 4e463d a9714b 8f5e40 c08a5c d8c4a2 7fa09a c96f4e b98d63 6d5644 7a4a38 5e4a40 4a3a2c 54432f 9a7a55 8a6b49"],
  [ROCK, "7d6f60 6b5f52 8a7a68 746656 59616a 5d6167 8f8171"],
  [GRASS, "68763f 6f7d44 66723f 75853f"],
  [STRATA, "c26a42 d98d5c a9573a e3a56f b8603c 8f4c34 cf7d50 d9a06f"],
  [SAND, "dba274"],
  [BLOCKS, "a89c8a c3b8a5 6f675c cfc4b1 8f8474 b5a893 cfc4b0 a3967f b8ac98 b9ab95 cbbda6 a59883 8f8772 a99c7f b5ab93"],
];
const byColor = new Map<string, number>();
for (const [layer, colors] of table) for (const c of colors.split(" ")) byColor.set(`#${c}`, layer);

// Materialul unei fețe, după culoarea ei; `up` = cât de mult privește în sus. -1 = neted (metal, haine, vopsea)
export function materialOf(color: string, up: number): number {
  const layer = byColor.get(color) ?? -1;
  if (up > 0.8) {
    if (layer === BLOCKS || layer === PLASTER || layer === PAVING) return PAVING;
    if (layer === TILES || layer === BRICK) return CONCRETE;
  }
  // casele de pe Strip și fermele: acolo ardezia ar fi tablă
  if (layer === SLATE && place === "west") return CONCRETE;
  return layer;
}
