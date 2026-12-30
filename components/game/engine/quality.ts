// Cât își permite dispozitivul. Telefonul are aceleași efecte, dar mai mici: o placă video de telefon face cam a treia parte
// din ce face un laptop bun. `effects` scade singur în joc dacă imaginea nu mai curge (vezi Game.adapt).

export interface Quality {
  mobile: boolean;
  map: number; // pixelii hărții de pe pământ
  shadow: number; // pixelii hărților de umbre
  fine: boolean; // umbre cu margine variabilă
  manual: boolean; // placa video nu știe să compare adâncimi, o face shaderul
  env: number; // harta mică a cerului
  samples: number; // netezirea marginilor
  mirror: number; // oglinda apei, față de imagine
  shafts: number; // pași prin aer pentru razele de lumină
  budget: number; // pixeli pe cadru
  drops: number; // picăturile cascadei
  motes: number; // firele de praf din lumină
}
export const qualityFor = (mobile: boolean, manual: boolean): Quality =>
  mobile
    ? { mobile, manual, map: 2048, shadow: 1536, fine: false, env: 256, samples: 2, mirror: 0.42, shafts: 12, budget: 1.3e6, drops: 2400, motes: 160 }
    : { mobile, manual, map: 4096, shadow: 2048, fine: true, env: 512, samples: 4, mirror: 0.6, shafts: 26, budget: 3.1e6, drops: 7000, motes: 420 };

// Treptele pe care coboară jocul când dispozitivul nu ține pasul: efecte și cât din rezoluție.
// Efecte: 3 = toate, 2 = fără umbra din colțuri, 1 = și fără oglindă, 0 = nici raze, nici strălucire.
export const LADDER: ReadonlyArray<readonly [effects: number, scale: number]> = [[3, 1], [2, 0.86], [1, 0.74], [0, 0.64], [0, 0.52]];
